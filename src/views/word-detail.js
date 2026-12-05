// 「단어」 화면의 낱말 상세: 낱말·뜻·예문, 정보 줄, 진도, 단어장 소속, 오답 기록, 고치기, 삭제.
// 열고 닫는 것은 방문 기록에 남도록 main.js 가 router 로 처리하고, 이 파일은 상태 ({ kind: 'word', id }) 대로 그리기만 한다.
import { $, h, formatDate } from '../dom.js';
import { get } from '../store.js';
import { tapConfirm } from '../tap-confirm.js';
import { wordFront, wordBack } from '../word-cards.js';
import { LANGS } from '../word-langs.js';
import { progressOf } from '../word-progress.js';
import { mistakesOf } from '../word-mistakes.js';
import { deleteWord } from '../words.js';
import { listDecks, decksOfWord, addToDeck, removeFromDeck } from '../word-decks.js';
import { matchesRule } from '../word-rule-decks.js';
import { createWordEditForm } from './word-edit-form.js';
import { createMistakeNote } from './word-mistake-note.js';
import { renderReviewResults, startStoredReview } from './word-review-row.js';
import { contrastSection, resetContrast } from './word-contrast-panel.js';
import { mnemonicSection, resetMnemonic } from './word-mnemonic.js';
import { kanjiSection } from './word-kanji-view.js';
import { createSentenceBox } from './word-sentences.js';
import { createCorrectionBox } from './word-correction.js';
import { createExpandBox } from './word-expand.js';
import { studyRowNode } from './words-studies-pane.js';
import { studiesOf } from '../word-studies.js';

const KIND_LABEL = { meaning: '뜻 고르기', word: '낱말 고르기', listen: '듣고 고르기', reading: '읽는 법 고르기', cloze: '빈칸 채우기', 'hear-meaning': '문장 듣고 뜻', dictation: '받아쓰기', 'listen-cloze': '듣고 빈칸' };
const day = (ms) => formatDate(ms).split(' ')[0];

let onBackToList = () => {};
// 열려 있는 낱말의 id. 목록을 보고 있으면 null.
let openedId = null;
let editing = false;
// 「검수」 결과 (word-review-row.js 의 state). 다시 그려도 남도록 여기 둔다. 다른 낱말을 열면 지운다.
let review = null;
// 메모 칸을 열어 둔 오답 기록 id. 다시 그려도 남고, 다른 낱말을 열거나 닫으면 지운다.
const noting = new Set();
// 방금 메모를 남긴 오답 기록 id (「메모를 남겼어요.」 를 보인다).
const noteSaved = new Set();
// 「문장 만들기」 와 「내 문장 첨삭」 칸. 노드를 계속 쓰므로 다시 그려도 쓰던 글과 결과가 남는다. 다른 낱말을 열거나 닫으면 비운다.
const sentenceBox = createSentenceBox();
const correctionBox = createCorrectionBox();
const expandBox = createExpandBox();

function resetStudyBoxes() {
  sentenceBox.reset();
  correctionBox.reset();
  expandBox.reset();
}

export function initWordDetail({ onBack }) {
  onBackToList = onBack;
  $('#w-back').addEventListener('click', onBack);
}

function progressLine(word) {
  const p = progressOf(word);
  const next = p.due <= Date.now() ? '오늘 외울 차례' : `다음 복습 ${day(p.due)}`;
  return `${p.step}단계 · ${next} · 틀린 횟수 ${p.lapses}번 · 마지막으로 본 날 ${p.seenAt === null ? '없음' : day(p.seenAt)}`;
}

function deckSection(word) {
  const now = Date.now();
  const inIds = decksOfWord(word.id);
  const decks = listDecks();
  const items = decks
    .filter((d) => inIds.includes(d.id))
    .map((d) => {
      const li = h('li', { 'data-deck': d.id }, h('span', {}, d.name));
      if (d.kind === 'rule') {
        li.append(h('span', { class: 'muted small' }, ' · 조건 단어장'));
        if (!matchesRule(d, word.id, now)) li.append(h('span', { class: 'word-out' }, ' 조건 벗어남'));
      } else {
        const take = h('button', { type: 'button', class: 'link detail-take' }, '빼기');
        take.addEventListener('click', () => removeFromDeck(d.id, [word.id]));
        li.append(' ', take);
      }
      return li;
    });
  const free = decks.filter((d) => d.kind === 'manual' && !inIds.includes(d.id));
  const nodes = [h('h4', {}, '단어장'), items.length ? h('ul', { class: 'list detail-decks' }, ...items) : h('p', { class: 'muted small' }, '든 단어장이 없어요.')];
  if (free.length) {
    const select = h('select', { name: 'detail-add-deck', 'aria-label': '넣을 단어장' }, ...free.map((d) => h('option', { value: d.id }, d.name)));
    const add = h('button', { type: 'button', class: 'detail-add' }, '넣기');
    add.addEventListener('click', () => addToDeck(select.value, [word.id]));
    nodes.push(h('div', { class: 'actions compact' }, select, add));
  }
  return nodes;
}

function mistakeSection(word) {
  const items = mistakesOf(word.id);
  const nodes = [h('h4', {}, '오답 기록')];
  if (!items.length) return [...nodes, h('p', { class: 'muted small detail-no-mistakes' }, '틀린 기록이 없어요.')];
  const li = (m) => {
    const chosen = m.chosenWordId ? get('words', m.chosenWordId) : null;
    const answer = m.chosenWordId ? `고른 답: ${chosen ? chosen.word : '(지운 낱말)'}` : '';
    const toggle = h('button', { type: 'button', class: 'link detail-note-open' }, m.comment ? '메모 고치기' : '메모 쓰기');
    toggle.addEventListener('click', () => {
      noting.add(m.id);
      noteSaved.delete(m.id);
      render();
    });
    return h(
      'li',
      { class: 'detail-mistake', 'data-mistake': m.id },
      h('div', {}, [day(m.at), KIND_LABEL[m.kind] ?? m.kind, answer].filter(Boolean).join(' · ')),
      noteSaved.has(m.id) ? h('div', { class: 'muted small detail-note-done' }, '메모를 남겼어요.') : '',
      m.comment ? h('div', { class: 'muted small detail-comment' }, m.comment) : '',
      noting.has(m.id)
        ? createMistakeNote(m.id, {
            onSave: () => {
              noting.delete(m.id);
              noteSaved.add(m.id);
            },
          })
        : toggle,
    );
  };
  return [...nodes, h('ul', { class: 'list detail-mistakes' }, ...items.map(li))];
}

// 「문장 만들기」: 이 낱말 하나로 만든다. 버튼을 누르면 모양 고르기 칸이 열린다.
function sentenceSection(word) {
  const open = h('button', { type: 'button', class: 'detail-sentence' }, '이 낱말로 문장 만들기');
  open.addEventListener('click', () => sentenceBox.open([word]));
  return [h('h4', {}, '문장 만들기'), h('div', { class: 'actions compact' }, open), sentenceBox.node];
}

// 「내 문장 첨삭」: 글 칸은 늘 열려 있다.
function correctionSection(word) {
  correctionBox.open([word]);
  return [h('h4', {}, '내 문장 첨삭'), correctionBox.node];
}

// 「낱말 넓히기」: 버튼을 누르면 무리별 낱말이 나오고, 고른 낱말을 단어장에 넣을 수 있다.
function expandSection(word) {
  expandBox.open(word);
  return [h('h4', {}, '낱말 넓히기'), expandBox.node];
}

// 「이 낱말이 나온 기록」: 이 낱말이 든 AI 결과 기록. 줄을 누르면 그 자리에서 펼친다.
function studySection(word) {
  const items = studiesOf(word.id);
  const nodes = [h('h4', {}, '이 낱말이 나온 기록')];
  if (!items.length) return [...nodes, h('p', { class: 'muted small detail-no-studies' }, '아직 기록이 없어요.')];
  return [...nodes, h('ul', { class: 'list detail-studies' }, ...items.map((s) => studyRowNode(s, render, 'detail')))];
}

function actions(word) {
  const edit = h('button', { type: 'button', class: 'detail-edit' }, '고치기');
  edit.addEventListener('click', () => {
    editing = true;
    render();
  });
  const del = h('button', { type: 'button', class: 'detail-del' }, '삭제');
  tapConfirm(del, {
    confirmLabel: '한 번 더 누르면 삭제',
    onConfirm: () => {
      deleteWord(word.id);
      onBackToList();
    },
  });
  const check = h('button', { type: 'button', class: 'detail-review' }, '검수');
  check.disabled = review?.status === 'loading';
  check.addEventListener('click', () => {
    review = startStoredReview([word], { onChange: render, isCurrent: (s) => s === review });
    render();
  });
  return h('div', { class: 'actions' }, edit, check, del);
}

function reviewSection() {
  if (!review) return '';
  const box = h('div', { class: 'detail-review-box' });
  renderReviewResults(box, review, { onChange: render });
  return box;
}

function render() {
  const word = openedId ? get('words', openedId) : null;
  if (!word) {
    closeDetail();
    return;
  }
  const lang = LANGS.find((l) => l.value === word.lang)?.label ?? word.lang;
  const body = $('#w-detail-body');
  if (editing) {
    body.replaceChildren(
      h('h2', { class: 'detail-title' }, '낱말 고치기'),
      createWordEditForm(word, {
        onDone: () => {
          editing = false;
          render();
        },
      }),
    );
    return;
  }
  body.replaceChildren(
    wordFront(word),
    wordBack(word, { mnemonic: false, kanji: false }),
    h('p', { class: 'muted small detail-info' }, `주제: ${word.topic || '없음'} · 출처: ${word.source || '없음'} · 넣은 날: ${day(word.at)} · 언어: ${lang} · 검수: ${word.checkedAt ? day(word.checkedAt) : '안 함'}`),
    h('p', { class: 'detail-progress' }, progressLine(word)),
    reviewSection(),
    ...deckSection(word),
    ...mistakeSection(word),
    ...contrastSection(word, render),
    ...kanjiSection(word, render),
    ...mnemonicSection(word, render),
    ...sentenceSection(word),
    ...correctionSection(word),
    ...expandSection(word),
    ...studySection(word),
    actions(word),
  );
}

function closeDetail() {
  openedId = null;
  editing = false;
  review = null;
  resetContrast();
  resetMnemonic();
  resetStudyBoxes();
  noting.clear();
  noteSaved.clear();
  $('#w-detail').hidden = true;
  $('#w-detail-body').replaceChildren();
  $('#w-main').hidden = false;
}

// 방문 기록의 상태대로 상세 화면을 열거나 닫는다. target 이 null 이면 목록 쪽 화면을 보여 준다.
export function showWordDetail(target) {
  if (!target || target.kind !== 'word') {
    closeDetail();
    return;
  }
  if (openedId !== target.id) {
    editing = false;
    review = null;
    resetContrast();
    resetMnemonic();
    resetStudyBoxes();
    noting.clear();
    noteSaved.clear();
  }
  openedId = target.id;
  render();
  if (!openedId) return; // 지워진 낱말이면 render 가 목록으로 돌려놓았다.
  $('#w-main').hidden = true;
  $('#w-detail').hidden = false;
}

// 저장소가 바뀌면 열려 있는 상세를 다시 그린다. 고치는 중에는 입력한 글자를 지키려고 건드리지 않는다.
export function renderWordDetail() {
  if (openedId && !editing) render();
  else if (openedId && !get('words', openedId)) closeDetail();
}

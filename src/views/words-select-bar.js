// 「목록」 탭의 고르기 모드: 고른 낱말 id 를 들고 있고, 한꺼번에 단어장에 넣기·빼기·삭제를 한다.
import { h } from '../dom.js';
import { tapConfirm } from '../tap-confirm.js';
import { deleteWord } from '../words.js';
import { get } from '../store.js';
import { renderReviewResults, startStoredReview } from './word-review-row.js';
import { listDecks, createDeck, addToDeck, removeFromDeck, excludeFromDeck, wordIdsInDeck } from '../word-decks.js';
import { pickStudyWords } from '../word-pick-limit.js';
import { createSentenceBox } from './word-sentences.js';
import { createCorrectionBox } from './word-correction.js';

const NEW_DECK = '__new__';

// toggleBtn 은 개수 줄의 「고르기」 버튼, root 는 고르기 모드에서 보이는 버튼 줄 칸이다.
// getRows() 는 필터를 건 결과 전부 (「더 보기」 로 안 보인 것 포함) 를 돌려준다. onChange() 는 고른 것이나 모드가 바뀌면 부른다.
// 돌려주는 것: isOn(), has(id), toggle(id), render(rows) (고른 것 중 결과에서 빠진 것을 빼고 버튼 줄을 맞춘다)
export function createSelectBar(toggleBtn, root, { getRows, onChange }) {
  let on = false;
  const selected = new Set();

  const count = h('span', { class: 'select-count' }, '0개 고름');
  const allBtn = h('button', { type: 'button', class: 'select-all' }, '모두 고르기');
  const clearBtn = h('button', { type: 'button', class: 'select-clear' }, '고른 것 비우기');
  const addBtn = h('button', { type: 'button', class: 'select-add' }, '단어장에 넣기');
  const takeBtn = h('button', { type: 'button', class: 'select-take' }, '단어장에서 빼기');
  const delBtn = h('button', { type: 'button', class: 'select-del' }, '삭제');
  const reviewBtn = h('button', { type: 'button', class: 'select-review' }, '검수');
  const sentenceBtn = h('button', { type: 'button', class: 'select-sentence' }, '문장 만들기');
  const correctBtn = h('button', { type: 'button', class: 'select-correct' }, '내 문장 첨삭');
  const sentenceBox = createSentenceBox();
  const correctionBox = createCorrectionBox();
  const reviewBox = h('div', { class: 'select-review-box', hidden: true });
  let review = null; // 검수 결과 칸의 state (word-review-row.js)
  const showReview = () => renderReviewResults(reviewBox, review, { onChange: showReview });
  const result = h('p', { class: 'status small select-result', hidden: true });

  // 단어장에 넣기 칸
  const addSelect = h('select', { name: 'select-add-deck', 'aria-label': '넣을 단어장' });
  const newName = h('input', { type: 'text', name: 'select-new-deck', placeholder: '새 단어장 이름', autocomplete: 'off', 'aria-label': '새 단어장 이름', hidden: true });
  const addGo = h('button', { type: 'button', class: 'primary select-add-go' }, '넣기');
  const addPanel = h('div', { class: 'select-panel select-add-panel actions compact', hidden: true }, addSelect, newName, addGo);

  // 단어장에서 빼기 칸
  const takeSelect = h('select', { name: 'select-take-deck', 'aria-label': '뺄 단어장' });
  const takeGo = h('button', { type: 'button', class: 'primary select-take-go' }, '빼기');
  const takePanel = h('div', { class: 'select-panel select-take-panel actions compact', hidden: true }, takeSelect, takeGo);

  root.replaceChildren(
    h('div', { class: 'actions compact select-line' }, count, allBtn, clearBtn),
    h('div', { class: 'actions compact select-line' }, addBtn, takeBtn, reviewBtn, sentenceBtn, correctBtn, delBtn),
    addPanel,
    takePanel,
    result,
    sentenceBox.node,
    correctionBox.node,
    reviewBox,
  );

  const say = (text) => {
    result.textContent = text;
    result.hidden = !text;
  };
  const fillOptions = (select, options) => {
    const keep = select.value;
    select.replaceChildren(...options.map((o) => h('option', { value: o.value }, o.label)));
    if (options.some((o) => o.value === keep)) select.value = keep;
  };

  function sync(rows) {
    const ids = new Set(rows.map((w) => w.id));
    for (const id of [...selected]) if (!ids.has(id)) selected.delete(id);
    toggleBtn.textContent = on ? '고르기 끝' : '고르기';
    root.hidden = !on;
    if (!on) return;
    count.textContent = `${selected.size}개 고름`;
    allBtn.disabled = rows.length === 0;
    for (const b of [clearBtn, addBtn, takeBtn, delBtn, sentenceBtn, correctBtn]) b.disabled = selected.size === 0;
    reviewBtn.disabled = selected.size === 0 || review?.status === 'loading';
    fillOptions(addSelect, [
      ...listDecks().filter((d) => d.kind === 'manual').map((d) => ({ value: d.id, label: d.name })),
      { value: NEW_DECK, label: '새 단어장…' },
    ]);
    newName.hidden = addSelect.value !== NEW_DECK;
    // 고른 낱말이 하나라도 든 단어장만 뺄 수 있다.
    const holding = listDecks().filter((d) => wordIdsInDeck(d.id).some((id) => selected.has(id)));
    fillOptions(takeSelect, holding.map((d) => ({ value: d.id, label: d.kind === 'rule' ? `${d.name} (조건)` : d.name })));
    takeGo.disabled = holding.length === 0;
    if (selected.size === 0) {
      addPanel.hidden = true;
      takePanel.hidden = true;
    }
  }

  toggleBtn.addEventListener('click', () => {
    on = !on;
    if (!on) {
      selected.clear();
      addPanel.hidden = true;
      takePanel.hidden = true;
      say('');
      review = null;
      showReview();
      sentenceBox.reset();
      correctionBox.reset();
    }
    onChange();
  });
  // 고른 낱말로 문장 만들기·첨삭 칸을 연다. 한 언어만, 최대 10개 (word-pick-limit.js).
  function openStudyBox(box, other, trimmedNotice) {
    const words = [...selected].map((id) => get('words', id)).filter(Boolean);
    if (!words.length) return;
    addPanel.hidden = true;
    takePanel.hidden = true;
    say('');
    other.close();
    const pick = pickStudyWords(words);
    if (pick.error) {
      box.close();
      say(pick.error);
      return;
    }
    box.open(pick.words, pick.trimmed ? trimmedNotice : '');
  }
  sentenceBtn.addEventListener('click', () => openStudyBox(sentenceBox, correctionBox, '앞의 10개로 만들어요.'));
  correctBtn.addEventListener('click', () => openStudyBox(correctionBox, sentenceBox, '앞의 10개로 첨삭해요.'));
  reviewBtn.addEventListener('click', () => {
    const words = [...selected].map((id) => get('words', id)).filter(Boolean);
    if (!words.length) return;
    addPanel.hidden = true;
    takePanel.hidden = true;
    say('');
    review = startStoredReview(words, { onChange: () => { showReview(); onChange(); }, isCurrent: (s) => s === review });
    showReview();
    onChange();
  });
  allBtn.addEventListener('click', () => {
    for (const w of getRows()) selected.add(w.id);
    onChange();
  });
  clearBtn.addEventListener('click', () => {
    selected.clear();
    onChange();
  });
  addBtn.addEventListener('click', () => {
    addPanel.hidden = !addPanel.hidden;
    takePanel.hidden = true;
    say('');
  });
  takeBtn.addEventListener('click', () => {
    takePanel.hidden = !takePanel.hidden;
    addPanel.hidden = true;
    say('');
  });
  addSelect.addEventListener('change', () => {
    newName.hidden = addSelect.value !== NEW_DECK;
  });
  addGo.addEventListener('click', () => {
    let deckId = addSelect.value;
    let name;
    if (deckId === NEW_DECK) {
      name = newName.value.trim();
      if (!name) {
        say('새 단어장 이름을 입력하세요.');
        return;
      }
      deckId = createDeck(name).id;
      newName.value = '';
    } else {
      name = listDecks().find((d) => d.id === deckId)?.name;
      if (!name) return;
    }
    const added = addToDeck(deckId, [...selected]);
    say(`${name}에 ${added}개 넣었어요`);
    onChange();
  });
  takeGo.addEventListener('click', () => {
    const deck = listDecks().find((d) => d.id === takeSelect.value);
    if (!deck) return;
    const ids = wordIdsInDeck(deck.id).filter((id) => selected.has(id));
    if (deck.kind === 'rule') excludeFromDeck(deck.id, ids);
    else removeFromDeck(deck.id, ids);
    say(`${deck.name}에서 ${ids.length}개 뺐어요`);
    onChange();
  });
  tapConfirm(delBtn, {
    confirmLabel: '한 번 더 누르면 삭제',
    onConfirm: () => {
      const ids = [...selected];
      selected.clear();
      for (const id of ids) deleteWord(id);
      say(`${ids.length}개 삭제했어요`);
      onChange();
    },
  });

  return {
    isOn: () => on,
    has: (id) => selected.has(id),
    toggle(id) {
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      onChange();
    },
    render: sync,
  };
}

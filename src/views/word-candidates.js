// 후보 고르기 칸: 주제별 받기, 직접 넣기, 답에서 뽑기가 같이 쓴다. 모델이 준 낱말을 바로 넣지 않고 여기서 고른 것만 단어장에 넣는다.
// 후보는 저장하지 않는다 (칸을 닫거나 화면을 떠나면 사라진다). 후보가 나오면 바로 AI 검수를 요청한다 (word-review-prompts.js).
import { h } from '../dom.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { addWords, wordsOf, norm } from '../words.js';
import { listDecks, createDeck, addToDeck } from '../word-decks.js';
import { reviewWords } from '../word-review-prompts.js';
import { toCard, fixFields } from '../word-review.js';
import { reviewLine } from './word-review-row.js';

const NEW_DECK = '__new__';
const NO_DECK = '';
const FIELDS = [
  { key: 'word', label: '낱말' },
  { key: 'reading', label: '읽는 법' },
  { key: 'meaning', label: '뜻' },
  { key: 'example', label: '예문' },
  { key: 'exampleMeaning', label: '예문 뜻' },
  { key: 'confusable', label: '헷갈리는 말' },
  { key: 'topic', label: '주제' },
];

// host 에 후보 칸을 그린다. items 는 모델이 준 카드 ({ word, reading, meaning, example, example_meaning, topic }) 들이다.
// source 는 넣은 낱말의 출처 글이다. 넣거나 버리면 칸을 닫고 onClose(결과 글) 을 부른다 (버리면 빈 글).
// 돌려주는 것: close() — 칸을 조용히 닫는다 (onClose 를 부르지 않는다).
export function createCandidates(host, { lang, items, source, onClose }) {
  const known = new Map();
  for (const w of wordsOf(lang)) known.set(norm(w.word), [...(known.get(norm(w.word)) ?? []), w.meaning]);
  const existingOf = (item) => known.get(norm(item.word)) ?? [];
  const rows = items.map((it) => {
    const item = { word: it.word ?? '', reading: it.reading ?? '', meaning: it.meaning ?? '', example: it.example ?? '', exampleMeaning: it.example_meaning ?? '', topic: it.topic ?? '', confusable: it.confusable ?? '' };
    return { item, checked: existingOf(item).length === 0, editing: false, review: null, fixed: false };
  });
  let closed = false;
  let token = 0;
  let reviewStatus = 'loading';
  let reviewError = '';

  const list = h('ul', { class: 'list cand-list' });
  const status = h('p', { class: 'status small cand-review-status' });
  const allBtn = h('button', { type: 'button', class: 'cand-all' }, '모두 고르기');
  const noneBtn = h('button', { type: 'button', class: 'cand-none' }, '모두 풀기');
  const deckSelect = h('select', { name: 'cand-deck', 'aria-label': '넣을 단어장' });
  const newName = h('input', { type: 'text', name: 'cand-new-deck', placeholder: '새 단어장 이름', autocomplete: 'off', 'aria-label': '새 단어장 이름', hidden: true });
  const insertBtn = h('button', { type: 'button', class: 'primary cand-insert' });
  const discardBtn = h('button', { type: 'button', class: 'cand-discard' }, '버리기');
  const message = h('p', { class: 'status error small cand-message', hidden: true });

  deckSelect.replaceChildren(
    h('option', { value: NO_DECK }, '단어장에 넣지 않음'),
    ...listDecks().filter((d) => d.kind === 'manual').map((d) => h('option', { value: d.id }, d.name)),
    h('option', { value: NEW_DECK }, '새 단어장…'),
  );

  host.replaceChildren(
    h('h3', {}, '넣을 단어 고르기'),
    status,
    h('div', { class: 'actions compact' }, allBtn, noneBtn),
    list,
    h('div', { class: 'actions compact' }, deckSelect, newName),
    h('div', { class: 'actions compact' }, insertBtn, discardBtn),
    message,
  );
  host.hidden = false;

  const chosen = () => rows.filter((r) => r.checked && r.item.word.trim());

  function renderStatus() {
    status.classList.toggle('error', reviewStatus === 'error');
    status.replaceChildren();
    if (reviewStatus === 'loading') status.textContent = '검수하는 중…';
    else if (reviewStatus === 'done') status.textContent = '검수를 마쳤어요.';
    else {
      const retry = h('button', { type: 'button', class: 'link cand-retry' }, '다시 검수');
      retry.addEventListener('click', review);
      status.append(`검수 실패: ${reviewError} `, retry);
    }
  }

  function renderRow(row) {
    const { item } = row;
    const old = existingOf(item);
    const check = h('input', { type: 'checkbox', class: 'cand-pick', checked: row.checked, 'aria-label': `${item.word} 고르기` });
    check.addEventListener('change', () => {
      row.checked = check.checked;
      syncButtons();
    });
    const edit = h('button', { type: 'button', class: 'link cand-edit' }, row.editing ? '접기' : '고치기');
    edit.addEventListener('click', () => {
      row.editing = !row.editing;
      render();
    });
    const nodes = [
      h('div', { class: 'cand-main' }, check, h('strong', { lang }, item.word), item.reading ? h('span', { class: 'muted small' }, ` ${item.reading}`) : '', ' ', edit),
      h('div', {}, item.meaning),
      item.confusable ? h('div', { class: 'muted small' }, `헷갈리는 말: ${item.confusable}`) : '',
      item.topic ? h('div', { class: 'muted small' }, `주제: ${item.topic}`) : '',
      old.length ? h('div', { class: 'cand-exists small' }, `이미 있음: ${old.join(' / ')}`) : '',
    ];
    if (row.editing) {
      const inputs = FIELDS.map((f) => {
        const input = h('input', { type: 'text', name: `cand-${f.key}`, value: item[f.key], autocomplete: 'off' });
        input.addEventListener('input', () => (item[f.key] = input.value));
        return h('label', {}, f.label, input);
      });
      nodes.push(h('div', { class: 'word-edit-form cand-edit-form' }, ...inputs));
    }
    if (row.review) {
      nodes.push(
        row.fixed
          ? h('div', { class: 'review-line muted small' }, '고친 값을 썼어요.')
          : reviewLine({
              original: item,
              result: row.review,
              actions: [
                {
                  label: '고친 값 쓰기',
                  cls: 'cand-fix',
                  onClick: () => {
                    Object.assign(item, fixFields(item, row.review.fix));
                    row.fixed = true;
                    render();
                  },
                },
              ],
            }),
      );
    }
    return h('li', { class: 'cand-row', 'data-index': rows.indexOf(row) }, ...nodes);
  }

  function syncButtons() {
    insertBtn.textContent = `고른 ${chosen().length}개 넣기`;
    insertBtn.disabled = chosen().length === 0;
  }

  function render() {
    list.replaceChildren(...rows.map(renderRow));
    renderStatus();
    syncButtons();
  }

  async function review() {
    const mine = ++token;
    const targets = [...rows];
    for (const r of targets) {
      r.review = null;
      r.fixed = false;
    }
    reviewStatus = 'loading';
    render();
    try {
      const results = await reviewWords({ lang, items: targets.map((r) => toCard(r.item)), choice: defaultChoice() });
      if (closed || mine !== token) return;
      targets.forEach((r, i) => (r.review = results[i]));
      reviewStatus = 'done';
    } catch (err) {
      if (closed || mine !== token) return;
      reviewStatus = 'error';
      reviewError = describeError(err);
    }
    render();
  }

  const finish = (text) => {
    close();
    onClose(text);
  };
  function close() {
    closed = true;
    host.hidden = true;
    host.replaceChildren();
  }

  allBtn.addEventListener('click', () => {
    for (const r of rows) r.checked = true;
    render();
  });
  noneBtn.addEventListener('click', () => {
    for (const r of rows) r.checked = false;
    render();
  });
  deckSelect.addEventListener('change', () => {
    newName.hidden = deckSelect.value !== NEW_DECK;
    message.hidden = true;
  });
  discardBtn.addEventListener('click', () => finish(''));
  insertBtn.addEventListener('click', () => {
    const picked = chosen();
    if (!picked.length) return;
    let deckId = deckSelect.value;
    let deckName = '';
    if (deckId === NEW_DECK) {
      deckName = newName.value.trim();
      if (!deckName) {
        message.textContent = '새 단어장 이름을 입력하세요.';
        message.hidden = false;
        return;
      }
    } else if (deckId !== NO_DECK) {
      deckName = listDecks().find((d) => d.id === deckId)?.name ?? '';
      if (!deckName) deckId = NO_DECK;
    }
    const now = Date.now();
    // 검수가 끝난 후보만 checkedAt 을 받는다. 사용자가 고른 것이므로 이미 있는 낱말도 넣는다 (force).
    const cards = picked.map((r) => ({ ...r.item, checkedAt: r.review ? now : undefined }));
    const { added } = addWords(lang, cards, { source, force: true }, now);
    let text = `${added.length}개 넣었어요.`;
    if (deckId !== NO_DECK) {
      if (deckId === NEW_DECK) deckId = createDeck(deckName).id;
      addToDeck(deckId, added.map((w) => w.id), now);
      text += ` ${deckName}에도 넣었어요.`;
    }
    finish(text);
  });

  render();
  review();
  return { close };
}

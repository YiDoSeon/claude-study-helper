// 헷갈림 구별 결과 보기: 구별법, 설명, 빈칸 문제 3개. 문제를 풀 때는 API 를 부르지 않는다.
// 모델이 쓴 글은 renderMarkdown 으로만 넣는다. 고른 답은 다시 그려도 남도록 모듈에 둔다.
import { h } from '../dom.js';
import { get } from '../store.js';
import { renderMarkdown } from '../markdown.js';
import { markBlanks } from '../cloze-blank.js';

// `${기록 id}:${문제 번호}` → 고른 쪽 ('a' | 'b')
const picked = new Map();

function mdBox(cls, text) {
  const el = h('div', { class: `md ${cls}` });
  renderMarkdown(el, text);
  return el;
}

const wordText = (id) => get('words', id)?.word ?? '(지운 낱말)';

function questionNode(study, q, i) {
  const key = `${study.id}:${i}`;
  const [aId, bId] = study.wordIds;
  const li = h('li', { class: 'contrast-q', 'data-q': i });
  const buttons = [
    ['a', aId],
    ['b', bId],
  ].map(([side, id]) => h('button', { type: 'button', class: 'contrast-choice', 'data-side': side, lang: study.lang, onclick: () => answer(side) }, wordText(id)));
  const result = h('div', { class: 'contrast-result' });
  function answer(side) {
    picked.set(key, side);
    show();
  }
  function show() {
    const side = picked.get(key);
    for (const b of buttons) {
      b.disabled = side !== undefined;
      b.classList.toggle('right', side !== undefined && b.dataset.side === q.answer);
      b.classList.toggle('wrong', side !== undefined && b.dataset.side === side && side !== q.answer);
    }
    if (side === undefined) {
      result.replaceChildren();
      return;
    }
    const ok = side === q.answer;
    result.replaceChildren(h('p', { class: ok ? 'verdict correct' : 'verdict wrong' }, ok ? '정답' : '오답'), mdBox('contrast-why', q.why));
  }
  li.append(markBlanks(mdBox('contrast-sentence', q.sentence)), h('div', { class: 'actions compact' }, ...buttons), result);
  show();
  return li;
}

// study 는 contrast 기록 ({ wordIds: [a, b], lang, result: { kind, tip, explanation, quiz } }).
export function renderContrastResult(study) {
  const { tip, explanation, quiz } = study.result;
  return h(
    'div',
    { class: 'contrast-view', 'data-study': study.id },
    mdBox('contrast-tip', `구별법: ${tip}`),
    mdBox('contrast-explanation', explanation),
    h('ol', { class: 'list contrast-quiz' }, ...(quiz ?? []).map((q, i) => questionNode(study, q, i))),
  );
}

// 낱말 상세의 「헷갈림 구별」 칸: 헷갈린 짝 후보 줄, 다른 낱말과 구별하기, 구별 결과 보기.
// 요청 상태는 상세를 다시 그려도 남도록 모듈에 둔다 (resetContrast 는 다른 낱말을 열거나 닫을 때 부른다).
import { h } from '../dom.js';
import { get, list } from '../store.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { wordsOf } from '../words.js';
import { contrastWords } from '../word-contrast-prompts.js';
import { addConfusion, confusionBetween, partnersOf } from '../word-confusions.js';
import { addStudy, studiesOf } from '../word-studies.js';
import { renderContrastResult } from './word-contrast-view.js';

// { wordId, otherId, status: 'loading' | 'error' | 'done', error, studyId }
let state = null;

export function resetContrast() {
  state = null;
}

// 헷갈린 짝 후보 낱말 id: 이 낱말 오답 기록에서 고른 답, 다른 낱말 오답 기록에서 이 낱말을 고른 그 낱말, 등록된 짝. 지워진 낱말은 뺀다.
export function contrastCandidates(wordId) {
  const ids = new Set();
  for (const m of list('wordMistakes')) {
    if (m.wordId === wordId && m.chosenWordId) ids.add(m.chosenWordId);
    else if (m.chosenWordId === wordId) ids.add(m.wordId);
  }
  for (const id of partnersOf(wordId)) ids.add(id);
  ids.delete(wordId);
  return [...ids].filter((id) => get('words', id));
}

// 그 짝의 오답 기록 코멘트 (양쪽 방향).
function pairNotes(a, b) {
  return list('wordMistakes')
    .filter((m) => ((m.wordId === a && m.chosenWordId === b) || (m.wordId === b && m.chosenWordId === a)) && typeof m.comment === 'string' && m.comment.trim() !== '')
    .sort((x, y) => x.at - y.at)
    .map((m) => m.comment.trim());
}

// 그 짝의 가장 최근 contrast 기록.
const latestContrast = (a, b) => studiesOf(a).find((s) => s.kind === 'contrast' && s.wordIds.includes(b));

async function run(word, other, rerender) {
  const mine = { wordId: word.id, otherId: other.id, status: 'loading', error: '', studyId: null };
  state = mine;
  rerender();
  try {
    const notes = pairNotes(word.id, other.id);
    const result = await contrastWords({ lang: word.lang, a: word, b: other, notes, choice: defaultChoice() });
    // 요청 중에 상세를 닫았어도 결과는 저장한다 (비용이 이미 들었다).
    addConfusion({ wordIds: [word.id, other.id], kind: result.kind, tip: result.tip });
    const study = addStudy({ kind: 'contrast', wordIds: [word.id, other.id], lang: word.lang, input: { notes }, result });
    if (state === mine) {
      mine.status = 'done';
      mine.studyId = study.id;
    }
  } catch (err) {
    if (state === mine) {
      mine.status = 'error';
      mine.error = describeError(err);
    }
  }
  if (state === mine) rerender();
}

function candidateRow(word, id, rerender) {
  const other = get('words', id);
  const conf = confusionBetween(word.id, id);
  const past = conf ? latestContrast(word.id, id) : undefined;
  const busy = state?.status === 'loading';
  const button = past
    ? h('button', { type: 'button', class: 'link contrast-again', disabled: busy, onclick: () => {
        state = { wordId: word.id, otherId: id, status: 'done', error: '', studyId: past.id };
        rerender();
      } }, '다시 보기')
    : h('button', { type: 'button', class: 'link contrast-start', disabled: busy, onclick: () => run(word, other, rerender) }, '구별하기');
  return h(
    'li',
    { class: 'contrast-cand', 'data-other': id },
    h('span', { class: 'contrast-word', lang: other.lang }, other.word),
    conf ? h('span', { class: 'muted small contrast-tip' }, ` 구별법: ${conf.tip}`) : '',
    ' ',
    button,
  );
}

function pickerRow(word, rerender) {
  const others = wordsOf(word.lang).filter((w) => w.id !== word.id);
  if (!others.length) return '';
  const select = h('select', { name: 'contrast-other', 'aria-label': '구별할 낱말' }, ...others.map((w) => h('option', { value: w.id }, `${w.word} · ${w.meaning}`)));
  const go = h('button', { type: 'button', class: 'contrast-pick-go', disabled: state?.status === 'loading' }, '구별하기');
  go.addEventListener('click', () => {
    const other = get('words', select.value);
    if (other) run(word, other, rerender);
  });
  return h('div', { class: 'contrast-pick' }, h('p', { class: 'muted small' }, '다른 낱말과 구별하기'), h('div', { class: 'actions compact' }, select, go));
}

function statusNode() {
  if (!state) return '';
  if (state.status === 'loading') return h('p', { class: 'status small contrast-status' }, '구별법을 만드는 중…');
  if (state.status === 'error') return h('p', { class: 'status error small contrast-status' }, state.error);
  const study = state.studyId ? get('wordStudies', state.studyId) : null;
  return study ? h('div', { class: 'contrast-box' }, renderContrastResult(study)) : '';
}

// 상세에 넣을 노드들.
export function contrastSection(word, rerender) {
  if (state && state.wordId !== word.id) state = null;
  const cands = contrastCandidates(word.id);
  return [
    h('h4', {}, '헷갈림 구별'),
    cands.length ? h('ul', { class: 'list contrast-cands' }, ...cands.map((id) => candidateRow(word, id, rerender))) : h('p', { class: 'muted small contrast-none' }, '헷갈린 짝이 아직 없어요.'),
    pickerRow(word, rerender),
    statusNode(),
  ];
}

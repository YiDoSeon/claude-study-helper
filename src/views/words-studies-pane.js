// 「단어」 화면의 「학습 기록」 탭: AI 결과 (wordStudies) 를 고른 언어와 종류로 거른 목록. 줄을 누르면 그 자리에서 펼쳐 전체 결과, 메모, 지우기를 보인다.
// 줄 그리기 (studyRowNode) 는 낱말 상세의 「이 낱말이 나온 기록」 도 같이 쓴다.
import { $, h, formatDate, remember } from '../dom.js';
import { get } from '../store.js';
import { tapConfirm } from '../tap-confirm.js';
import { STUDY_KINDS, listStudies, setStudyNote, removeStudy } from '../word-studies.js';
import { studySummary, studyResult } from './study-renderers.js';
import { createAnalysisBox } from './word-analysis.js';

const KIND_IDS = Object.keys(STUDY_KINDS);
const SUMMARY_LENGTH = 40;
const day = (ms) => formatDate(ms).split(' ')[0];

// 펼친 기록 id (탭과 낱말 상세가 따로 갖는다), 쓰다 만 메모 글. 다시 그려도 남는다.
const opens = { pane: new Set(), detail: new Set() };
const drafts = new Map();

const summaryOf = (study) => {
  const s = studySummary(study);
  return s.length > SUMMARY_LENGTH ? `${s.slice(0, SUMMARY_LENGTH)}…` : s;
};

const wordsLabel = (study) => study.wordIds.map((id) => get('words', id)?.word ?? '(지운 낱말)').join(' · ');

// 기록 한 줄. 누르면 펼치고 다시 누르면 접는다. rerender() 는 펼침이 바뀔 때 부른다. scope 는 'pane' (학습 기록 탭) 또는 'detail' (낱말 상세).
export function studyRowNode(study, rerender, scope = 'pane') {
  const open = opens[scope];
  const isOpen = open.has(study.id);
  const head = h(
    'button',
    { type: 'button', class: 'study-head', 'aria-expanded': String(isOpen), onclick: () => {
      if (open.has(study.id)) open.delete(study.id);
      else open.add(study.id);
      rerender();
    } },
    h('span', { class: 'study-kind' }, STUDY_KINDS[study.kind] ?? study.kind),
    h('span', { class: 'study-words' }, ` ${wordsLabel(study)}`),
    h('span', { class: 'muted small study-date' }, ` ${day(study.at)}`),
    h('span', { class: 'muted small study-summary' }, ` ${summaryOf(study)}`),
  );
  const li = h('li', { class: 'study-row', 'data-study': study.id }, head);
  if (!isOpen) return li;

  const memo = h('textarea', { name: 'study-note', rows: '2', placeholder: '메모', autocomplete: 'off', 'aria-label': '메모' });
  memo.value = drafts.get(study.id) ?? study.note ?? '';
  memo.addEventListener('input', () => drafts.set(study.id, memo.value));
  const save = h('button', { type: 'button', class: 'study-note-save' }, '메모 저장');
  save.addEventListener('click', () => {
    drafts.delete(study.id);
    setStudyNote(study.id, memo.value.trim());
  });
  const del = h('button', { type: 'button', class: 'study-del' }, '지우기');
  tapConfirm(del, { confirmLabel: '한 번 더 누르면 지움', onConfirm: () => removeStudy(study.id) });
  li.append(h('div', { class: 'study-body' }, studyResult(study), memo, h('div', { class: 'actions compact' }, save, del)));
  return li;
}

// 6a 까지의 종류. 종류를 기억할 때 아는 종류 목록 (wordsStudyKindsSeen) 을 따로 두지 않던 때의 기본 목록이다.
const LEGACY_KINDS = ['contrast', 'mnemonic'];

// 기억해 둔 종류들. 없거나 모양이 틀리면 모두. 기억한 뒤에 생긴 종류는 켠 채로 둔다 (안 그러면 새 종류 기록이 안 보인다).
function loadKinds() {
  const saved = remember('wordsStudyKinds');
  if (Array.isArray(saved)) {
    const seenRaw = remember('wordsStudyKindsSeen');
    const seen = Array.isArray(seenRaw) ? seenRaw : LEGACY_KINDS;
    if (KIND_IDS.some((k) => saved.includes(k))) return KIND_IDS.filter((k) => saved.includes(k) || !seen.includes(k));
  }
  return [...KIND_IDS];
}

// ctx: { langs() }
export function createStudiesPane(ctx) {
  const root = $('#w-studies');
  let kinds = loadKinds();
  const inputs = KIND_IDS.map((k) => {
    const input = h('input', { type: 'checkbox', value: k, name: 'w-study-kind' });
    return { input, label: h('label', { class: 'lang-chip', 'data-kind': k }, input, STUDY_KINDS[k]), value: k };
  });
  const list = h('ul', { class: 'list study-list' });
  const empty = h('p', { class: 'muted small study-empty' });
  const analysis = createAnalysisBox({ langs: ctx.langs });
  root.replaceChildren(analysis.node, h('div', { class: 'card' }, h('div', { class: 'lang-chips study-kinds', role: 'group', 'aria-label': '종류' }, ...inputs.map((x) => x.label)), empty, list));

  function syncChips() {
    for (const x of inputs) {
      x.input.checked = kinds.includes(x.value);
      x.label.classList.toggle('on', x.input.checked);
    }
  }
  for (const x of inputs) {
    x.input.addEventListener('change', () => {
      const next = inputs.filter((y) => y.input.checked).map((y) => y.value);
      if (!next.length) {
        syncChips(); // 마지막 하나는 끌 수 없다.
        return;
      }
      kinds = next;
      remember('wordsStudyKinds', kinds);
      remember('wordsStudyKindsSeen', KIND_IDS);
      syncChips();
      render();
    });
  }

  function render() {
    syncChips();
    analysis.render();
    const langs = ctx.langs();
    const shown = listStudies().filter((s) => langs.includes(s.lang) && kinds.includes(s.kind));
    empty.textContent = shown.length ? '' : '아직 학습 기록이 없어요.';
    empty.hidden = shown.length > 0;
    list.replaceChildren(...shown.map((s) => studyRowNode(s, render)));
  }

  return { render };
}

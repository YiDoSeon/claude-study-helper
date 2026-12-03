// 기억 고리: 낱말 상세의 「기억 고리」 칸 (만들기·고치기·다시 만들기) 과 외우기 탭의 한꺼번에 만들기.
// 요청 상태는 상세를 다시 그려도 남도록 모듈에 둔다 (resetMnemonic 은 다른 낱말을 열거나 닫을 때 부른다).
import { h } from '../dom.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { renderMarkdown } from '../markdown.js';
import { makeMnemonics } from '../word-mnemonic-prompts.js';
import { addStudy, latestMnemonic, updateStudyResult } from '../word-studies.js';
import { progressOf } from '../word-progress.js';

export const LAPSE_LIMIT = 3; // 이만큼 이상 잊은 낱말에 기억 고리를 권한다

// words (여러 언어여도 된다) 의 기억 고리를 언어마다 20개씩 나눠 요청하고 결과마다 기록한다. 만든 개수를 돌려준다.
export async function makeAndStoreMnemonics(words) {
  const byLang = new Map();
  for (const w of words) byLang.set(w.lang, [...(byLang.get(w.lang) ?? []), w]);
  const choice = defaultChoice();
  const results = await Promise.all([...byLang].map(async ([lang, items]) => ({ lang, items, texts: await makeMnemonics({ lang, words: items, choice }) })));
  let made = 0;
  for (const { lang, items, texts } of results) {
    items.forEach((w, i) => {
      if (!texts[i]) return;
      addStudy({ kind: 'mnemonic', wordIds: [w.id], lang, input: {}, result: { text: texts[i] } });
      made += 1;
    });
  }
  return made;
}

// words 중 자주 잊는데 (lapses 가 LAPSE_LIMIT 이상) 기억 고리가 없는 낱말.
export const forgetfulWithoutMnemonic = (words) => words.filter((w) => progressOf(w).lapses >= LAPSE_LIMIT && !latestMnemonic(w.id));

// { wordId, status: 'loading' | 'error', error, editing, draft }
let state = null;

export function resetMnemonic() {
  state = null;
}

async function make(word, rerender) {
  const mine = { wordId: word.id, status: 'loading', error: '', editing: false, draft: '' };
  state = mine;
  rerender();
  try {
    await makeAndStoreMnemonics([word]);
    if (state === mine) state = null;
  } catch (err) {
    if (state === mine) {
      mine.status = 'error';
      mine.error = describeError(err);
    }
  }
  if (state === null || state === mine) rerender();
}

// 상세에 넣을 노드들.
export function mnemonicSection(word, rerender) {
  if (state && state.wordId !== word.id) state = null;
  const latest = latestMnemonic(word.id);
  const loading = state?.status === 'loading';
  const nodes = [h('h4', {}, '기억 고리')];
  if (loading) nodes.push(h('p', { class: 'status small mnemonic-status' }, '기억 고리를 만드는 중…'));
  if (state?.status === 'error') nodes.push(h('p', { class: 'status error small mnemonic-status' }, state.error));

  if (!latest) {
    nodes.push(h('div', { class: 'actions compact' }, h('button', { type: 'button', class: 'mnemonic-make', disabled: loading, onclick: () => make(word, rerender) }, '기억 고리 만들기')));
    return nodes;
  }
  if (state?.editing) {
    const text = h('textarea', { name: 'mnemonic-text', rows: '3', autocomplete: 'off', 'aria-label': '기억 고리' });
    text.value = state.draft;
    text.addEventListener('input', () => (state.draft = text.value));
    const save = h('button', { type: 'button', class: 'primary mnemonic-save' }, '저장');
    save.addEventListener('click', () => {
      const next = text.value.trim();
      if (!next) return;
      state = null;
      updateStudyResult(latest.id, { ...latest.result, text: next });
      rerender();
    });
    const cancel = h('button', { type: 'button', class: 'mnemonic-cancel' }, '취소');
    cancel.addEventListener('click', () => {
      state = null;
      rerender();
    });
    nodes.push(text, h('div', { class: 'actions compact' }, save, cancel));
    return nodes;
  }
  const body = h('div', { class: 'md mnemonic-text' });
  renderMarkdown(body, latest.result.text);
  const edit = h('button', { type: 'button', class: 'link mnemonic-edit', disabled: loading }, '고치기');
  edit.addEventListener('click', () => {
    state = { wordId: word.id, status: 'edit', error: '', editing: true, draft: latest.result.text };
    rerender();
  });
  const again = h('button', { type: 'button', class: 'link mnemonic-again', disabled: loading, onclick: () => make(word, rerender) }, '다시 만들기');
  nodes.push(body, h('div', { class: 'actions compact' }, edit, again));
  return nodes;
}

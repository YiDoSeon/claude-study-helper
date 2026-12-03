// 낱말 넓히기 화면: 낱말 상세의 칸 (요청 상태, 무리별 줄, 고른 낱말 채우기와 후보 칸), 학습 기록의 요약과 결과 그리기.
// 칸 (createExpandBox) 은 낱말 상세가 하나 만들어 갖는다. 모델이 쓴 설명 (note) 은 renderMarkdown 으로만 넣는다.
import { h } from '../dom.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { renderMarkdown } from '../markdown.js';
import { canSpeak, speakButton } from '../speech.js';
import { expandWord } from '../word-expand-prompts.js';
import { fillWords, myTopics } from '../word-prompts.js';
import { addStudy } from '../word-studies.js';
import { wordsOf, norm } from '../words.js';
import { createCandidates } from './word-candidates.js';

// 학습 기록 줄의 요약: 「활용형 3 · 비슷한 말 2」.
export const expandSummary = (study) => (study.result?.groups ?? []).map((g) => `${g.kind} ${g.items.length}`).join(' · ');

// 줄 하나. pick 이 있으면 체크 상자, exists 면 「이미 있음」 (체크 상자 없음).
function lineNode(item, lang, { pick = null, exists = false } = {}) {
  const note = h('div', { class: 'md expand-note small' });
  if (item.note) renderMarkdown(note, item.note);
  return h(
    'li',
    { class: 'expand-line', 'data-word': item.word },
    h(
      'div',
      { class: 'expand-main' },
      pick ?? '',
      h('strong', { lang }, item.word),
      canSpeak() ? speakButton(item.word, lang) : '',
      item.reading ? h('span', { class: 'muted small' }, ` ${item.reading}`) : '',
      exists ? h('span', { class: 'expand-exists small' }, ' 이미 있음') : '',
    ),
    item.meaning ? h('div', {}, item.meaning) : '',
    item.note ? note : '',
  );
}

// linesOf(group, gi) 는 그 무리의 줄 노드들을 돌려준다.
function groupsNode(groups, linesOf) {
  return h(
    'div',
    { class: 'expand-groups' },
    ...groups.map((g, gi) => h('div', { class: 'expand-group', 'data-kind': g.kind }, h('h5', { class: 'expand-kind' }, g.kind), h('ul', { class: 'list expand-lines' }, ...linesOf(g, gi)))),
  );
}

// study 는 expand 기록 ({ lang, result: { groups } }). 보기만 한다.
export function renderExpandResult(study) {
  const groups = study.result?.groups ?? [];
  return h('div', { class: 'expand-view', 'data-study': study.id }, groupsNode(groups, (g) => g.items.map((it) => lineNode(it, study.lang))));
}

// 낱말 상세의 「낱말 넓히기」 칸. 돌려주는 것: node, open(word) (다른 낱말이면 비운다), reset().
export function createExpandBox() {
  let word = null;
  // { status: 'idle' | 'loading' | 'error' | 'done', error, groups }
  let state = { status: 'idle', error: '', groups: null };
  const picks = new Set(); // `${무리 번호}:${줄 번호}`
  // { status: 'idle' | 'loading' | 'error', text } 고른 낱말 카드 채우기. text 는 마지막 결과 글.
  let fill = { status: 'idle', text: '' };
  let candidates = null;

  const makeBtn = h('button', { type: 'button', class: 'expand-make' }, '낱말 넓히기');
  const statusEl = h('p', { class: 'status small expand-status', hidden: true });
  const result = h('div', { class: 'expand-result' });
  const candHost = h('div', { class: 'card word-candidates', hidden: true });
  const node = h('div', { class: 'expand-box' }, h('div', { class: 'actions compact' }, makeBtn), statusEl, result, candHost);

  function render() {
    const loading = state.status === 'loading';
    makeBtn.disabled = loading || !word;
    statusEl.textContent = loading ? '낱말을 넓히는 중…' : state.status === 'error' ? state.error : '';
    statusEl.classList.toggle('error', state.status === 'error');
    statusEl.hidden = !statusEl.textContent;
    if (state.status !== 'done') {
      result.replaceChildren();
      return;
    }
    const lang = word.lang;
    const known = new Set(wordsOf(lang).map((w) => norm(w.word)));
    const groups = groupsNode(state.groups, (g, gi) =>
      g.items.map((it, ii) => {
        if (known.has(norm(it.word))) return lineNode(it, lang, { exists: true });
        const key = `${gi}:${ii}`;
        const box = h('input', { type: 'checkbox', class: 'expand-pick', checked: picks.has(key), 'aria-label': `${it.word} 고르기` });
        box.addEventListener('change', () => {
          if (box.checked) picks.add(key);
          else picks.delete(key);
          render();
        });
        return lineNode(it, lang, { pick: box });
      }),
    );
    const filling = fill.status === 'loading';
    const insert = h('button', { type: 'button', class: 'primary expand-insert', disabled: filling || picks.size === 0 }, '고른 낱말 단어장에 넣기');
    insert.addEventListener('click', insertPicked);
    const again = h('button', { type: 'button', class: 'link expand-again', disabled: loading || filling, onclick: make }, '다시 넓히기');
    const fillText = filling ? '카드를 채우는 중…' : fill.text;
    result.replaceChildren(
      h('div', { class: 'actions compact' }, again),
      groups,
      h('div', { class: 'actions compact' }, insert),
      fillText ? h('p', { class: `status small expand-fill${fill.status === 'error' ? ' error' : ''}` }, fillText) : '',
    );
  }

  async function make() {
    if (!word || state.status === 'loading') return;
    const target = word;
    const mine = { status: 'loading', error: '', groups: null };
    state = mine;
    picks.clear();
    fill = { status: 'idle', text: '' };
    render();
    try {
      const groups = await expandWord({ lang: target.lang, word: target, choice: defaultChoice() });
      if (state === mine) state = { status: 'done', error: '', groups };
      addStudy({ kind: 'expand', wordIds: [target.id], lang: target.lang, input: {}, result: { groups } });
    } catch (err) {
      if (state === mine) state = { status: 'error', error: describeError(err), groups: null };
    }
    render();
  }

  // 고른 줄의 낱말 글로 카드를 채우고 후보 칸을 연다.
  async function insertPicked() {
    if (!word || state.status !== 'done' || fill.status === 'loading') return;
    const target = word;
    const texts = [];
    state.groups.forEach((g, gi) => g.items.forEach((it, ii) => picks.has(`${gi}:${ii}`) && texts.push(it.word)));
    if (!texts.length) return;
    const mine = { status: 'loading', text: '' };
    fill = mine;
    render();
    try {
      const items = await fillWords({ lang: target.lang, words: texts, topics: myTopics(target.lang), choice: defaultChoice() });
      if (fill !== mine) return;
      if (!items.length) {
        fill = { status: 'error', text: '채울 낱말이 없었어요.' };
      } else {
        fill = { status: 'idle', text: '' };
        candidates?.close();
        candidates = createCandidates(candHost, {
          lang: target.lang,
          items,
          source: `넓히기: ${target.word}`,
          onClose: (text) => {
            candidates = null;
            picks.clear();
            fill = { status: 'idle', text };
            render();
          },
        });
      }
    } catch (err) {
      if (fill === mine) fill = { status: 'error', text: describeError(err) };
    }
    render();
  }

  makeBtn.addEventListener('click', make);

  function reset() {
    candidates?.close();
    candidates = null;
    word = null;
    state = { status: 'idle', error: '', groups: null };
    fill = { status: 'idle', text: '' };
    picks.clear();
    render();
  }

  return {
    node,
    open(next) {
      if (word?.id !== next.id) reset();
      word = next;
      render();
    },
    reset,
  };
}

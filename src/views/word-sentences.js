// 문장 만들기 화면: 모양 고르기 폼, 요청 상태, 결과 줄 (말하는 사람, 글, 🔊, 한국어 뜻), 학습 기록의 요약과 결과 그리기.
// 폼 칸 (createSentenceBox) 은 외우기 탭, 목록 고르기, 낱말 상세가 하나씩 만들어 갖는다. 모델이 쓴 글은 renderMarkdown 으로만 넣는다.
import { h, remember } from '../dom.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { renderMarkdown } from '../markdown.js';
import { canSpeak, speakButton } from '../speech.js';
import { SENTENCE_FORMS, makeSentences } from '../word-sentence-prompts.js';
import { addStudy } from '../word-studies.js';

const FORM_IDS = Object.keys(SENTENCE_FORMS);
const DEFAULT_FORM = 'sentences';

// ** 강조를 뺀 글 (🔊 가 읽는 글, 요약).
const plain = (text) => String(text ?? '').replace(/\*\*/g, '');

// 학습 기록 줄의 요약: 첫 줄 글.
export const sentenceSummary = (study) => plain(study.result?.lines?.[0]?.text);

function lineNode(line, lang) {
  const text = h('div', { class: 'md sentence-text', lang });
  renderMarkdown(text, line.text);
  const main = h('div', { class: 'sentence-main' }, line.speaker ? h('span', { class: 'sentence-speaker' }, line.speaker) : null, text, canSpeak() ? speakButton(plain(line.text), lang) : null);
  return h('li', { class: 'sentence-line' }, main, line.meaning ? h('p', { class: 'muted small sentence-meaning' }, line.meaning) : null);
}

export function renderSentenceLines(lines, lang) {
  return h('ul', { class: 'list sentence-lines' }, ...(lines ?? []).map((l) => lineNode(l, lang)));
}

// study 는 sentences 기록 ({ lang, input: { form }, result: { lines } }).
export function renderSentenceResult(study) {
  return h('div', { class: 'sentence-view', 'data-study': study.id }, renderSentenceLines(study.result?.lines, study.lang));
}

let boxCount = 0;

// 모양 고르기와 「만들기」 가 든 칸. 돌려주는 것: node, open(words, notice) (같은 언어의 낱말들, 안내 글), close(), reset() (낱말과 결과를 비움).
export function createSentenceBox() {
  const radioName = `sentence-form-${(boxCount += 1)}`;
  let words = [];
  let lang = '';
  let notice = '';
  // { status: 'idle' | 'loading' | 'error' | 'done', error, lines }
  let state = { status: 'idle', error: '', lines: null };

  const savedForm = () => {
    const v = remember('wordsSentenceForm');
    return FORM_IDS.includes(v) ? v : DEFAULT_FORM;
  };
  const inputs = FORM_IDS.map((id) => {
    const input = h('input', { type: 'radio', name: radioName, value: id });
    input.addEventListener('change', () => remember('wordsSentenceForm', id));
    return { id, input, label: h('label', { class: 'lang-chip', 'data-form': id }, input, SENTENCE_FORMS[id]) };
  });
  const currentForm = () => inputs.find((x) => x.input.checked)?.id ?? DEFAULT_FORM;

  const noticeEl = h('p', { class: 'muted small sentence-notice', hidden: true });
  const wordsEl = h('p', { class: 'small sentence-words' });
  const makeBtn = h('button', { type: 'button', class: 'primary sentence-make' }, '만들기');
  const statusEl = h('p', { class: 'status small sentence-status', hidden: true });
  const result = h('div', { class: 'sentence-result' });
  const node = h(
    'div',
    { class: 'sentence-box', hidden: true },
    noticeEl,
    wordsEl,
    h('div', { class: 'lang-chips', role: 'group', 'aria-label': '모양' }, ...inputs.map((x) => x.label)),
    h('div', { class: 'actions compact' }, makeBtn),
    statusEl,
    result,
  );

  function render() {
    noticeEl.textContent = notice;
    noticeEl.hidden = !notice;
    wordsEl.textContent = words.map((w) => w.word).join(' · ');
    const loading = state.status === 'loading';
    makeBtn.disabled = loading || !words.length;
    statusEl.textContent = loading ? '문장을 만드는 중…' : state.status === 'error' ? state.error : '';
    statusEl.classList.toggle('error', state.status === 'error');
    statusEl.hidden = !statusEl.textContent;
    if (state.status === 'done') {
      const again = h('button', { type: 'button', class: 'link sentence-again', onclick: make }, '다시 만들기');
      result.replaceChildren(h('div', { class: 'actions compact' }, again), renderSentenceLines(state.lines, state.lang));
    } else {
      result.replaceChildren();
    }
  }

  async function make() {
    if (!words.length || state.status === 'loading') return;
    const target = { words, lang };
    const form = currentForm();
    const mine = { status: 'loading', error: '', lines: null };
    state = mine;
    render();
    try {
      const lines = await makeSentences({ lang: target.lang, words: target.words, form, choice: defaultChoice() });
      addStudy({ kind: 'sentences', wordIds: target.words.map((w) => w.id), lang: target.lang, input: { form }, result: { lines } });
      if (state === mine) state = { status: 'done', error: '', lines, lang: target.lang };
    } catch (err) {
      if (state === mine) state = { status: 'error', error: describeError(err), lines: null };
    }
    render();
  }
  makeBtn.addEventListener('click', make);

  return {
    node,
    open(nextWords, nextNotice = '') {
      if (nextWords.map((w) => w.id).join() !== words.map((w) => w.id).join()) state = { status: 'idle', error: '', lines: null };
      words = nextWords;
      lang = nextWords[0]?.lang ?? '';
      notice = nextNotice;
      const form = savedForm();
      for (const x of inputs) x.input.checked = x.id === form;
      node.hidden = false;
      render();
    },
    close() {
      node.hidden = true;
    },
    reset() {
      words = [];
      lang = '';
      notice = '';
      state = { status: 'idle', error: '', lines: null };
      node.hidden = true;
      render();
    },
  };
}

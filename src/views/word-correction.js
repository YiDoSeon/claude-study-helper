// 내 문장 첨삭 화면: 문장 글 칸, 요청 상태, 결과 (판정, 내 문장, 고친 문장, 문제, 설명, 다른 표현), 학습 기록의 요약과 결과 그리기.
// 글 칸 (createCorrectionBox) 은 낱말 상세와 목록 고르기가 하나씩 만들어 갖는다. 모델이 쓴 글은 renderMarkdown 으로만 넣는다.
import { h } from '../dom.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { renderMarkdown } from '../markdown.js';
import { canSpeak, speakButton } from '../speech.js';
import { correctSentence } from '../word-correction-prompts.js';
import { addStudy } from '../word-studies.js';

const verdictLabel = (verdict) => (verdict === 'good' ? '잘 썼어요' : '고칠 곳이 있어요');

// 학습 기록 줄의 요약: 판정 + 내 문장.
export const correctionSummary = (study) => `${verdictLabel(study.result?.verdict)} ${study.input?.sentence ?? ''}`;

const md = (cls, text) => {
  const el = h('div', { class: `md ${cls}` });
  renderMarkdown(el, text);
  return el;
};

// 모델이 쓴 글 목록 (문제, 다른 표현) 을 줄마다 renderMarkdown 으로 넣는다.
const mdList = (cls, items) => h('ul', { class: `list ${cls}` }, ...items.map((t) => h('li', {}, md('correction-item', t))));

// study 는 correction 기록 ({ lang, input: { sentence }, result }). 사용자가 쓴 내 문장은 글로 넣는다.
export function renderCorrectionResult(study) {
  const { verdict, corrected, issues, explanation, alternatives } = study.result;
  const speak = (text) => (canSpeak() ? speakButton(text, study.lang) : null);
  const nodes = [
    h('p', { class: `correction-verdict ${verdict === 'good' ? 'good' : 'fix'}` }, verdictLabel(verdict)),
    h('p', { class: 'correction-mine' }, h('span', { class: 'muted small' }, '내 문장 '), h('span', { lang: study.lang }, study.input?.sentence ?? '')),
    h('div', { class: 'correction-fixed' }, h('span', { class: 'muted small' }, '고친 문장 '), md('correction-corrected', corrected), speak(corrected)),
  ];
  if (issues?.length) nodes.push(mdList('correction-issues', issues));
  if (explanation) nodes.push(md('correction-explanation', explanation));
  if (alternatives?.length) nodes.push(h('p', { class: 'muted small' }, '다른 표현'), mdList('correction-alternatives', alternatives));
  return h('div', { class: 'correction-view', 'data-study': study.id }, ...nodes);
}

// 글 칸과 「첨삭 받기」 가 든 칸. 돌려주는 것: node, open(words, notice) (같은 언어의 낱말들, 안내 글), close(), reset() (낱말과 결과를 비우고 글 칸도 비움).
export function createCorrectionBox() {
  let words = [];
  let lang = '';
  let notice = '';
  // { status: 'idle' | 'empty' | 'loading' | 'error' | 'done', error, study }
  let state = { status: 'idle', error: '', study: null };

  const noticeEl = h('p', { class: 'muted small correction-notice', hidden: true });
  const wordsEl = h('p', { class: 'small correction-words' });
  const text = h('textarea', { name: 'correction-sentence', rows: '3', autocomplete: 'off', placeholder: '이 낱말을 넣어 문장을 써 보세요', 'aria-label': '이 낱말을 넣어 문장을 써 보세요' });
  const go = h('button', { type: 'button', class: 'primary correction-go' }, '첨삭 받기');
  const statusEl = h('p', { class: 'status small correction-status', hidden: true });
  const result = h('div', { class: 'correction-result' });
  const node = h('div', { class: 'correction-box', hidden: true }, noticeEl, wordsEl, text, h('div', { class: 'actions compact' }, go), statusEl, result);

  function render() {
    noticeEl.textContent = notice;
    noticeEl.hidden = !notice;
    wordsEl.textContent = words.map((w) => w.word).join(' · ');
    const loading = state.status === 'loading';
    go.disabled = loading || !words.length;
    statusEl.textContent = loading ? '첨삭하는 중…' : state.status === 'empty' ? '문장을 써 주세요.' : state.status === 'error' ? state.error : '';
    statusEl.classList.toggle('error', state.status === 'error' || state.status === 'empty');
    statusEl.hidden = !statusEl.textContent;
    if (state.status === 'done') result.replaceChildren(renderCorrectionResult(state.study));
    else result.replaceChildren();
  }

  async function submit() {
    if (!words.length || state.status === 'loading') return;
    const sentence = text.value.trim();
    if (!sentence) {
      state = { status: 'empty', error: '', study: null };
      render();
      return;
    }
    const target = { words, lang };
    const mine = { status: 'loading', error: '', study: null };
    state = mine;
    render();
    try {
      const corrected = await correctSentence({ lang: target.lang, words: target.words, sentence, choice: defaultChoice() });
      const saved = addStudy({ kind: 'correction', wordIds: target.words.map((w) => w.id), lang: target.lang, input: { sentence }, result: corrected });
      if (state === mine) state = { status: 'done', error: '', study: saved };
    } catch (err) {
      if (state === mine) state = { status: 'error', error: describeError(err), study: null };
    }
    render();
  }
  go.addEventListener('click', submit);

  return {
    node,
    open(nextWords, nextNotice = '') {
      if (nextWords.map((w) => w.id).join() !== words.map((w) => w.id).join()) state = { status: 'idle', error: '', study: null };
      words = nextWords;
      lang = nextWords[0]?.lang ?? '';
      notice = nextNotice;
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
      text.value = '';
      state = { status: 'idle', error: '', study: null };
      node.hidden = true;
      render();
    },
  };
}

// 오답 분석 화면: 학습 기록 탭 맨 위의 「오답 분석」 칸 (기간 고르기, 언어마다 요청 상태와 결과), 학습 기록의 요약과 결과 그리기.
// 결과 그리기 (renderAnalysisResult) 는 방금 받은 결과와 기록 탭에서 펼친 결과가 같이 쓴다. 모델이 쓴 글은 renderMarkdown 으로만 넣는다.
import { h, remember } from '../dom.js';
import { get } from '../store.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { renderMarkdown } from '../markdown.js';
import { LANGUAGE_NAMES } from '../word-prompts.js';
import { analyzeMistakes } from '../word-analysis-prompts.js';
import { buildAnalysisInput, MIN_MISTAKES } from '../word-analysis-input.js';
import { createDeck, addToDeck, listDecks } from '../word-decks.js';
import { addStudy } from '../word-studies.js';

const DAY_CHOICES = [7, 30, 90];
const DEFAULT_DAYS = 30;

// 낱말 상세 열기와 카드·빈칸 퀴즈 열기. words-view.js 가 연결한다.
let actions = { openDetail: () => {}, openCards: () => {}, openCloze: () => {} };
export function setAnalysisActions(next) {
  actions = { ...actions, ...next };
}

// 제안마다 이미 만든 단어장 id 와 마지막 결과 글. 다시 그려도 남는다. 키는 `${기록 id}:${제안 번호}`.
const madeDecks = new Map();
const deckNotes = new Map();

// 학습 기록 줄의 요약: 유형 제목들. 유형이 없으면 총평 첫 줄.
export const analysisSummary = (study) => {
  const titles = (study.result?.patterns ?? []).map((p) => p.title).filter(Boolean);
  return titles.length ? titles.join(' · ') : String(study.result?.summary ?? '').split('\n')[0];
};

const mdBox = (cls, text) => {
  const el = h('div', { class: `md ${cls}` });
  renderMarkdown(el, text);
  return el;
};

// 지워지지 않은 낱말 항목들.
const liveWords = (ids) => (ids ?? []).map((id) => get('words', id)).filter(Boolean);

function chipsNode(ids) {
  return h(
    'div',
    { class: 'analysis-chips' },
    ...liveWords(ids).map((w) => h('button', { type: 'button', class: 'link analysis-chip', 'data-word': w.id, lang: w.lang, onclick: () => actions.openDetail(w.id) }, w.word)),
  );
}

function suggestionNode(study, s, i) {
  const key = `${study.id}:${i}`;
  const words = liveWords(s.wordIds);
  const note = h('p', { class: 'status small analysis-deck-note', 'data-key': key, hidden: !deckNotes.has(key) }, deckNotes.get(key) ?? '');
  const li = h('li', { class: 'analysis-suggestion', 'data-index': String(i) }, h('strong', { class: 'analysis-title' }, s.title), mdBox('analysis-description', s.description), chipsNode(s.wordIds));
  if (!words.length) return li;
  const make = h('button', { type: 'button', class: 'analysis-make-deck' }, '이 낱말로 단어장 만들기');
  make.addEventListener('click', () => {
    // 같은 이름의 일반 단어장이 이미 있으면 거기에 넣는다 (새로 고침 뒤 다시 눌러도 단어장이 늘지 않게).
    const name = s.title.trim() || '오답 연습';
    let deck = madeDecks.has(key) ? get('decks', madeDecks.get(key)) : null;
    if (!deck) deck = listDecks().find((d) => d.kind === 'manual' && d.name === name) ?? null;
    if (!deck) deck = createDeck(name);
    madeDecks.set(key, deck.id);
    const added = addToDeck(deck.id, words.map((w) => w.id));
    const text = `단어장 「${deck.name}」 에 ${added}개 넣었어요.`;
    deckNotes.set(key, text);
    // 단어장을 만들며 저장소가 바뀌면 화면이 다시 그려져 이 노드가 떨어졌을 수 있다. 같은 제안을 그린 노드를 모두 찾아 고친다.
    for (const el of document.querySelectorAll('.analysis-deck-note')) {
      if (el.dataset.key !== key) continue;
      el.textContent = text;
      el.hidden = false;
    }
  });
  const cards = h('button', { type: 'button', class: 'analysis-cards', onclick: () => actions.openCards(words) }, '카드로 외우기');
  const cloze = h('button', { type: 'button', class: 'analysis-cloze', onclick: () => actions.openCloze(words) }, '빈칸 퀴즈');
  li.append(h('div', { class: 'actions compact' }, make, cards, cloze), note);
  return li;
}

// study 는 analysis 기록 ({ id, lang, result: { summary, patterns, suggestions } }).
export function renderAnalysisResult(study) {
  const { summary = '', patterns = [], suggestions = [] } = study.result ?? {};
  const view = h('div', { class: 'analysis-view', 'data-study': study.id }, mdBox('analysis-summary', summary));
  if (patterns.length) {
    view.append(
      h('h5', { class: 'analysis-heading' }, '틀림 유형'),
      h(
        'ul',
        { class: 'list analysis-patterns' },
        ...patterns.map((p, i) => h('li', { class: 'analysis-pattern', 'data-index': String(i) }, h('strong', { class: 'analysis-title' }, p.title), mdBox('analysis-description', p.description), chipsNode(p.wordIds))),
      ),
    );
  }
  if (suggestions.length) {
    view.append(h('h5', { class: 'analysis-heading' }, '연습 제안'), h('ul', { class: 'list analysis-suggestions' }, ...suggestions.map((s, i) => suggestionNode(study, s, i))));
  }
  return view;
}

const savedDays = () => {
  const v = remember('wordsAnalysisDays');
  return DAY_CHOICES.includes(v) ? v : DEFAULT_DAYS;
};

// 「오답 분석」 칸. langs() 는 언어 칩에서 고른 언어들. 돌려주는 것: node, render().
export function createAnalysisBox({ langs }) {
  // 마지막으로 누른 때의 언어별 상태: { lang, status: 'few' | 'loading' | 'error' | 'done', error, study }
  let runs = [];
  const inputs = DAY_CHOICES.map((d) => {
    const input = h('input', { type: 'radio', name: 'w-analysis-days', value: String(d) });
    input.addEventListener('change', () => remember('wordsAnalysisDays', d));
    return { d, input, label: h('label', { class: 'lang-chip', 'data-days': String(d) }, input, `최근 ${d}일`) };
  });
  const current = savedDays();
  for (const x of inputs) {
    x.input.checked = x.d === current;
    x.label.classList.toggle('on', x.input.checked);
    x.input.addEventListener('change', () => inputs.forEach((y) => y.label.classList.toggle('on', y.input.checked)));
  }
  const days = () => inputs.find((x) => x.input.checked)?.d ?? DEFAULT_DAYS;
  const runBtn = h('button', { type: 'button', class: 'primary analysis-run' }, '오답 분석하기');
  const results = h('div', { class: 'analysis-results' });
  const node = h('div', { class: 'card analysis-box' }, h('h3', {}, '오답 분석'), h('div', { class: 'lang-chips', role: 'group', 'aria-label': '기간' }, ...inputs.map((x) => x.label)), h('div', { class: 'actions compact' }, runBtn), results);

  function render() {
    runBtn.disabled = runs.some((r) => r.status === 'loading');
    results.replaceChildren(
      ...runs.map((r) => {
        const name = LANGUAGE_NAMES[r.lang];
        if (r.status === 'few') return h('p', { class: 'muted small analysis-few', 'data-lang': r.lang }, `${name}: 분석하려면 이 기간에 틀린 기록이 ${MIN_MISTAKES}개 이상 있어야 해요.`);
        const body =
          r.status === 'loading'
            ? h('p', { class: 'status small analysis-status' }, '오답을 분석하는 중…')
            : r.status === 'error'
              ? h('p', { class: 'status small error analysis-status' }, r.error)
              : renderAnalysisResult(r.study);
        return h('div', { class: 'analysis-lang', 'data-lang': r.lang }, h('h4', {}, name), body);
      }),
    );
  }

  async function analyzeOne(run, input, period) {
    try {
      const result = await analyzeMistakes({ lang: run.lang, words: input.words, mistakes: input.mistakes, confusions: input.confusions, choice: defaultChoice() });
      const wordIds = [...new Set([...result.patterns, ...result.suggestions].flatMap((g) => g.wordIds))];
      run.study = addStudy({ kind: 'analysis', wordIds, lang: run.lang, input: { days: period, count: input.count }, result });
      run.status = 'done';
    } catch (err) {
      run.status = 'error';
      run.error = describeError(err);
    }
    render();
  }

  runBtn.addEventListener('click', () => {
    if (runs.some((r) => r.status === 'loading')) return;
    const period = days();
    const jobs = [];
    runs = langs().map((lang) => {
      const input = buildAnalysisInput(lang, period);
      const run = { lang, status: input.count ? 'loading' : 'few', error: '', study: null };
      if (input.count) jobs.push([run, input]);
      return run;
    });
    render();
    for (const [run, input] of jobs) analyzeOne(run, input, period);
  });

  return { node, render };
}

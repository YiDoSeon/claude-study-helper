// 「단어」 화면: 언어 고르기, 오늘 외울 단어 수, 카드로 외우기·단어 퀴즈, 주제별 단어 받기, 단어장 목록.
import { $, h, fillSelect, remember, formatDate } from '../dom.js';
import { DIFFICULTIES } from '../topics.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { canSpeak, speakButton } from '../speech.js';
import { tapConfirm } from '../tap-confirm.js';
import { wordsOf, addWords, knownWordTexts, deleteWord } from '../words.js';
import { dueWords, progressOf } from '../word-progress.js';
import { WORD_TOPICS, CUSTOM_WORD_TOPIC } from '../word-topics.js';
import { fetchTopicWords } from '../word-prompts.js';
import { runCards } from '../word-cards.js';
import { runQuiz, buildQuiz, MIN_WORDS } from '../word-quiz.js';

const LANGS = [
  { value: 'en', label: '영어' },
  { value: 'ja', label: '일본어' },
  { value: 'zh', label: '중국어' },
];
const PAGE = 30;
let shown = PAGE;
let sessionOpen = false; // 카드나 퀴즈를 하는 중이면 목록을 다시 그려도 세션은 그대로 둔다.

const lang = () => $('#w-lang').value;

function setNote(text) {
  $('#w-note').textContent = text;
  $('#w-note').hidden = !text;
}

function setFetchStatus(text, isError = false) {
  const el = $('#w-fetch-status');
  el.textContent = text;
  el.classList.toggle('error', isError);
  el.hidden = !text;
}

function wordRow(w) {
  const del = h('button', { type: 'button', class: 'link word-del' }, '삭제');
  tapConfirm(del, { confirmLabel: '한 번 더 누르면 삭제', onConfirm: () => deleteWord(w.id) });
  const p = progressOf(w);
  const next = p.due <= Date.now() ? '오늘 외울 차례' : `다음 ${formatDate(p.due).split(' ')[0]}`;
  return h(
    'li',
    { class: 'word-row', 'data-id': w.id },
    h('div', { class: 'word-row-main' },
      h('strong', { lang: w.lang }, w.word),
      canSpeak() ? speakButton(w.word, w.lang) : '',
      w.reading ? h('span', { class: 'muted small' }, ` ${w.reading}`) : '',
    ),
    h('div', {}, w.meaning),
    h('div', { class: 'muted small' }, `${p.step}단계 · ${next}${w.source ? ` · ${w.source}` : ''} `, del),
  );
}

// 요약과 단어장 목록을 다시 그린다. 카드·퀴즈 칸은 건드리지 않는다.
export function renderWordsView() {
  const all = wordsOf(lang()).sort((a, b) => b.at - a.at);
  const due = dueWords(lang());
  $('#w-summary').textContent = `오늘 외울 단어 ${due.length}개 · 단어장 ${all.length}개`;
  $('#w-cards').disabled = sessionOpen || all.length === 0;
  $('#w-quiz').disabled = sessionOpen || all.length < MIN_WORDS;
  $('#w-list-title').textContent = `단어장 · ${all.length}개`;
  $('#w-empty').hidden = all.length > 0;
  $('#w-list').replaceChildren(...all.slice(0, shown).map(wordRow));
  $('#w-more').hidden = all.length <= shown;
}

function openSession(run) {
  sessionOpen = true;
  setNote('');
  $('#w-session').hidden = false;
  renderWordsView();
  run($('#w-session'), () => {
    sessionOpen = false;
    $('#w-session').hidden = true;
    $('#w-session').replaceChildren();
    renderWordsView();
  });
  $('#w-session').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// 오늘 외울 단어가 없으면 단계가 낮은 것부터 20장을 미리 본다 (미리 본 카드는 단계가 오르지 않는다, word-progress.js).
function startCards() {
  let words = dueWords(lang());
  if (!words.length) {
    words = wordsOf(lang()).sort((a, b) => progressOf(a).step - progressOf(b).step).slice(0, 20);
    if (!words.length) return;
  }
  const ahead = dueWords(lang()).length === 0;
  openSession((box, close) => runCards(box, words, { onDone: close }));
  if (ahead) setNote('오늘 외울 단어는 다 외웠어요. 단계가 낮은 단어를 미리 보여 줘요. 미리 본 카드는 단계가 오르지 않아요.');
}

function startQuiz() {
  const words = wordsOf(lang());
  if (words.length < MIN_WORDS) {
    setNote(`퀴즈는 단어가 ${MIN_WORDS}개 이상 있어야 낼 수 있어요.`);
    return;
  }
  openSession((box, close) => runQuiz(box, buildQuiz(words), { onDone: close }));
}

async function fetchWords(event) {
  event.preventDefault();
  const custom = $('#w-topic').value === CUSTOM_WORD_TOPIC;
  const topic = custom ? $('#w-topic-custom').value.trim() : $('#w-topic').value;
  if (!topic) {
    setFetchStatus('주제를 적어 주세요.', true);
    return;
  }
  const button = $('#w-fetch-btn');
  button.disabled = true;
  setFetchStatus('단어를 받는 중…');
  try {
    const items = await fetchTopicWords({ lang: lang(), topic, level: $('#w-level').value, known: knownWordTexts(lang()), choice: defaultChoice() });
    const { added, skipped } = addWords(lang(), items, { topic, source: `주제: ${topic}` });
    setFetchStatus(added.length ? `${added.length}개 넣었어요.${skipped ? ` ${skipped}개는 이미 있어서 뺐어요.` : ''} 카드로 외워 보세요.` : '새로 넣을 단어가 없었어요. 다른 주제나 수준을 골라 보세요.');
    renderWordsView();
  } catch (err) {
    setFetchStatus(describeError(err), true);
  } finally {
    button.disabled = false;
  }
}

export function initWordsView() {
  const saved = remember('wordsSetup') ?? {};
  fillSelect($('#w-lang'), LANGS, saved.lang ?? 'en');
  fillSelect($('#w-topic'), [...WORD_TOPICS.map((t) => ({ value: t, label: t })), { value: CUSTOM_WORD_TOPIC, label: '직접 쓰기…' }], saved.topic ?? WORD_TOPICS[0]);
  fillSelect($('#w-level'), DIFFICULTIES.map((d) => ({ value: d, label: d })), saved.level ?? '입문');
  const save = () => remember('wordsSetup', { lang: lang(), topic: $('#w-topic').value, level: $('#w-level').value });
  const showCustom = () => ($('#w-topic-custom-field').hidden = $('#w-topic').value !== CUSTOM_WORD_TOPIC);
  showCustom();
  $('#w-lang').addEventListener('change', () => {
    save();
    shown = PAGE;
    setNote('');
    setFetchStatus('');
    renderWordsView();
  });
  $('#w-topic').addEventListener('change', () => {
    save();
    showCustom();
  });
  $('#w-level').addEventListener('change', save);
  $('#w-cards').addEventListener('click', startCards);
  $('#w-quiz').addEventListener('click', startQuiz);
  $('#w-fetch').addEventListener('submit', fetchWords);
  $('#w-more').addEventListener('click', () => {
    shown += PAGE;
    renderWordsView();
  });
  renderWordsView();
}

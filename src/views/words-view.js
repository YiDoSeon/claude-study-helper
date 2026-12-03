// 「단어」 화면 연결: 하위 탭 (외우기·목록·받기), 언어 칸, 카드·퀴즈 칸을 잇는다. 탭마다의 화면은 words-*-pane.js 에 있다.
import { $ } from '../dom.js';
import { initWordTabs, currentWordTab } from '../word-tabs.js';
import { createLangChips } from '../word-langs.js';
import { runCards } from '../word-cards.js';
import { runQuiz, buildQuiz, quizableWords, MIN_WORDS } from '../word-quiz.js';
import { createStudyPane } from './words-study-pane.js';
import { createListPane } from './words-list-pane.js';
import { createFetchPane } from './words-fetch-pane.js';

let sessionOpen = false; // 카드나 퀴즈를 하는 중이면 화면을 다시 그려도 세션은 그대로 둔다.
let chips = null;
let panes = null;

function setNote(text) {
  $('#w-note').textContent = text;
  $('#w-note').hidden = !text;
}

// 지금 보이는 탭의 화면만 다시 그린다. 카드·퀴즈 칸은 건드리지 않는다.
export function renderWordsView() {
  if (!panes) return;
  panes[currentWordTab()].render();
}

function openSession(run, note = '') {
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
  if (note) setNote(note);
  $('#w-session').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function openCards(words, note) {
  if (!words.length) return;
  openSession((box, close) => runCards(box, words, { onDone: close }), note);
}

function openQuiz(words) {
  if (!quizableWords(words).length) {
    setNote(`퀴즈는 한 언어에 단어가 ${MIN_WORDS}개 이상 있어야 낼 수 있어요.`);
    return;
  }
  openSession((box, close) => runQuiz(box, buildQuiz(words), { onDone: close }));
}

export function initWordsView() {
  const ctx = { langs: () => chips.get(), busy: () => sessionOpen, openCards, openQuiz };
  chips = createLangChips($('#w-langs'), {
    onChange: () => {
      setNote('');
      panes.list.resetPage();
      renderWordsView();
    },
  });
  panes = {
    study: createStudyPane(ctx),
    list: createListPane(ctx),
    fetch: createFetchPane({ firstLang: () => chips.get()[0], onAdded: renderWordsView }),
  };
  initWordTabs(renderWordsView);
  renderWordsView();
}

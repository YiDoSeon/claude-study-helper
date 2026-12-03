// 「단어」 화면 연결: 하위 탭 (외우기·목록·단어장·받기·학습 기록), 언어 칸, 카드·퀴즈 칸, 낱말 상세를 잇는다. 탭마다의 화면은 words-*-pane.js 에 있다.
import { $ } from '../dom.js';
import { initWordTabs, currentWordTab, selectWordTab } from '../word-tabs.js';
import { syncRuleDecks } from '../word-rule-decks.js';
import { initWordDetail, renderWordDetail } from './word-detail.js';
import { createDecksPane } from './words-decks-pane.js';
import { createLangChips } from '../word-langs.js';
import { runCards } from '../word-cards.js';
import { runQuiz, buildQuiz, quizableWords, MIN_WORDS } from '../word-quiz.js';
import { createStudyPane } from './words-study-pane.js';
import { createListPane } from './words-list-pane.js';
import { createFetchPane } from './words-fetch-pane.js';
import { createStudiesPane } from './words-studies-pane.js';

let sessionOpen = false; // 카드나 퀴즈를 하는 중이면 화면을 다시 그려도 세션은 그대로 둔다.
let chips = null;
let panes = null;

function setNote(text) {
  $('#w-note').textContent = text;
  $('#w-note').hidden = !text;
}

// 조건 단어장에 새로 맞는 낱말을 넣은 뒤, 지금 보이는 탭의 화면만 다시 그린다. 카드·퀴즈 칸은 건드리지 않는다.
// 열려 있는 낱말 상세도 다시 그린다.
export function renderWordsView() {
  if (!panes) return;
  syncRuleDecks();
  panes[currentWordTab()].render();
  renderWordDetail();
}

export { showWordDetail } from './word-detail.js';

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

// onOpenWord(id) 는 목록에서 낱말을 눌렀을 때, onBack() 은 상세의 「← 목록으로」 를 눌렀을 때 부른다 (방문 기록은 main.js 가 맡는다).
// onLimitChange() 는 하루 새 낱말 한도를 바꿨을 때 (탭 배지를 다시 셀 수 있게) 부른다.
export function initWordsView({ onOpenWord, onBack, onLimitChange = () => {} }) {
  initWordDetail({ onBack });
  const ctx = {
    langs: () => chips.get(),
    busy: () => sessionOpen,
    openCards,
    openQuiz,
    openDetail: onOpenWord,
    onLimitChange: () => {
      onLimitChange();
      renderWordsView();
    },
  };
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
    decks: createDecksPane({
      langs: ctx.langs,
      // 단어장 줄을 누르면 목록 탭에서 그 단어장 하나만 거른다. null 이면 단어장 필터를 비운다.
      openDeck: (id) => {
        panes.list.setDeckFilter(id ? [id] : []);
        selectWordTab('list');
      },
    }),
    fetch: createFetchPane({ firstLang: () => chips.get()[0], onAdded: renderWordsView }),
    studies: createStudiesPane({ langs: ctx.langs }),
  };
  initWordTabs(renderWordsView);
  renderWordsView();
}

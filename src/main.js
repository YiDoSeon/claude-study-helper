// 시작점: 화면 전환 (방문 기록은 router.js), 상단 사용액·동기화 표시, 각 화면 초기화.
import { $, formatDate } from './dom.js';
import { importSetupFromHash, hasAnthropicKey } from './settings.js';
import { usageSummary, startUsageTracking } from './usage.js';
import { onChange, initStore } from './store.js';
import { initSaveNotice } from './save-notice.js';
import { startAutoSync, onStatus } from './sync.js';
import { initQuizView, startReview, startFromChat } from './views/quiz-view.js';
import { initAskView, resumeChat, continueFromRecord, closeChatIfOpen, openForkedChat, startLesson } from './views/ask-view.js';
import { initFork } from './fork-dialog.js';
import { initTalkView, resumeTalk, openForkedTalk, closeTalkIfOpen } from './views/talk-view.js';
import { isTalk } from './talk.js';
import { initMemoryList } from './memory-list.js';
import { initReviewView, renderReviewView } from './views/review-view.js';
import { initWordsView, renderWordsView, showWordDetail } from './views/words-view.js';
import { todayCount } from './word-daily.js';
import { initRecordsView, renderRecordsView, showRecordsDetail } from './views/records-view.js';
import { initRouter, navigate } from './router.js';
import { initSettingsView, renderSettingsView } from './views/settings-view.js';
import { updateModelHint } from './model-hint.js';
import { updateLocalNotice } from './local-notice.js';
import { installWheelGuard } from './wheel-guard.js';
import { watchKeyboard } from './keyboard-state.js';
import { cleanupAttachments } from './attachment-cleanup.js';

const RENDERERS = {
  quiz: () => {},
  ask: () => {},
  talk: () => {},
  words: renderWordsView,
  review: renderReviewView,
  records: renderRecordsView,
  settings: renderSettingsView,
};

let activeView = 'quiz';

function showView(name) {
  activeView = name;
  for (const section of document.querySelectorAll('.view')) section.hidden = section.id !== `view-${name}`;
  for (const tab of document.querySelectorAll('nav [data-view]')) {
    tab.classList.toggle('active', tab.dataset.view === name);
  }
  updateModelHint();
  RENDERERS[name]();
  window.scrollTo(0, 0);
}

function updateReviewBadge() {
  const count = renderReviewView();
  const badge = $('#review-badge');
  badge.textContent = count;
  badge.hidden = count === 0;
}

// 「단어」 탭의 배지: 모든 언어에서 오늘 외울 차례인 단어 수 (하루 새 낱말 한도를 따른다).
function updateWordsBadge() {
  const count = todayCount();
  const badge = $('#words-badge');
  badge.textContent = count;
  badge.hidden = count === 0;
}

// 상단의 사용액 표시. 이번 주기에 이 앱에서 쓴 추정액을 동기화된 기기끼리 합친 값이다.
function updateUsageStatus() {
  const s = usageSummary();
  const el = $('#usage-status');
  el.textContent = `사용 $${s.total.toFixed(2)}`;
  el.title = `${formatDate(s.start.getTime()).split(' ')[0]} 부터 이 앱에서 쓴 추정액`;
  el.hidden = s.total === 0;
}

function updateKeyNotice() {
  $('#key-notice').hidden = hasAnthropicKey();
}

// 방문 기록의 상태대로 화면을 그린다 (router.js 가 부른다).
function applyState(state) {
  showView(state.view);
  if (state.view === 'records') showRecordsDetail(state.detail ?? null);
  if (state.view === 'words') showWordDetail(state.detail ?? null);
}

const goTo = (view) => navigate({ view });

// 기록 상세 화면의 「← 목록으로」. 목록에서 열었으면 그 뒤에 쌓인 기록 (질문 이동) 까지 한 번에 돌아간다.
function backToRecordsList() {
  const s = history.state;
  if (s?.fromList) history.go(-(1 + (s.steps ?? 0)));
  else goTo('records');
}

// 낱말 상세 화면의 「← 목록으로」. 방식은 backToRecordsList 와 같다.
function backToWordsList() {
  const s = history.state;
  if (s?.fromList) history.go(-(1 + (s.steps ?? 0)));
  else goTo('words');
}

async function init() {
  initSaveNotice();
  installWheelGuard();
  watchKeyboard();
  // 기록을 읽는 일은 모두 저장된 기록을 불러온 뒤에 한다.
  await initStore();
  cleanupAttachments();
  const imported = importSetupFromHash();

  // 이어서 쓰는 화면이므로 대화를 그린 뒤 문서 맨 아래로 간다. 이 위치가 이 방문 기록에 저장된다 (router.js).
  const scrollToEnd = () => window.scrollTo(0, document.documentElement.scrollHeight);
  const continueInAsk = (record) => {
    goTo('ask');
    continueFromRecord(record);
    scrollToEnd();
  };
  initQuizView({
    onContinueInAsk: continueInAsk,
    onLesson: (lesson) => {
      goTo('ask');
      startLesson(lesson);
    },
  });
  initWordsView({
    onOpenWord: (id) => navigate({ view: 'words', detail: { kind: 'word', id }, fromList: true }),
    onBack: backToWordsList,
    onLimitChange: updateWordsBadge,
  });
  initReviewView({
    onStart: (item, opts) => {
      goTo('quiz');
      startReview(item, opts);
    },
  });
  // fork 한 대화의 「원래 대화 보기」: 기록 화면에서 그 대화의 상세를 연다.
  const openChatDetail = (id) => navigate({ view: 'records', detail: { kind: 'chat', id } });
  initAskView({
    onQuiz: (chat) => {
      goTo('quiz');
      startFromChat(chat);
    },
    onOpenChat: openChatDetail,
  });
  initTalkView({ onOpenChat: openChatDetail });
  // 범용 대화 (mode: 'general') 는 「대화」 화면, 나머지는 「묻기」 화면에서 연다.
  initFork({
    onCreated: (chat) => {
      goTo(isTalk(chat) ? 'talk' : 'ask');
      if (isTalk(chat)) openForkedTalk(chat);
      else openForkedChat(chat);
      scrollToEnd();
    },
  });
  initRecordsView({
    onResume: (chat) => {
      goTo(isTalk(chat) ? 'talk' : 'ask');
      if (isTalk(chat)) resumeTalk(chat);
      else resumeChat(chat);
      scrollToEnd();
    },
    onContinue: continueInAsk,
    onOpen: (detail) => navigate({ view: 'records', detail, fromList: true }),
    onBack: backToRecordsList,
    onDeleted: (kind, id) => {
      if (kind === 'chat') {
        closeChatIfOpen(id);
        closeTalkIfOpen(id);
      }
    },
    onOpenChatById: openChatDetail,
  });
  initSettingsView({ onKeyChange: updateKeyNotice, onUsageChange: updateUsageStatus });
  initMemoryList();

  for (const tab of document.querySelectorAll('nav [data-view]')) {
    tab.addEventListener('click', () => goTo(tab.dataset.view));
  }
  $('#key-notice-link').addEventListener('click', () => goTo('settings'));
  $('#usage-status').addEventListener('click', () => goTo('settings'));
  startUsageTracking();

  onStatus((s) => {
    const el = $('#sync-status');
    el.textContent = s.state === 'off' ? '' : s.message;
    el.dataset.state = s.state;
  });
  onChange(() => {
    updateReviewBadge();
    updateWordsBadge();
    updateUsageStatus();
    if (activeView === 'review' || activeView === 'records' || activeView === 'words') RENDERERS[activeView]();
  });

  updateKeyNotice();
  updateLocalNotice();
  updateReviewBadge();
  updateWordsBadge();
  // 새로 고침이면 보던 화면과 스크롤 위치로 돌아간다.
  const start = initRouter({ onApply: applyState, initial: { view: hasAnthropicKey() ? 'quiz' : 'settings' } });
  applyState(start);
  window.scrollTo(0, start.scrollY ?? 0);
  if (imported) $('#import-notice').hidden = false;
  startAutoSync();
  updateUsageStatus();
}

init();

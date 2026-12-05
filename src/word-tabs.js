// 단어 화면의 하위 탭: 「외우기」, 「가나」, 「목록」, 「단어장」, 「받기」, 「학습 기록」 중 하나의 칸만 보인다. 고른 탭은 기기마다 기억한다.
import { remember } from './dom.js';

const TABS = ['study', 'kana', 'list', 'decks', 'fetch', 'studies'];

let current = TABS.includes(remember('wordsTab')) ? remember('wordsTab') : 'study';
let onSelect = () => {};

function render() {
  for (const button of document.querySelectorAll('#w-tabs [data-tab]')) {
    button.setAttribute('aria-selected', String(button.dataset.tab === current));
  }
  for (const pane of document.querySelectorAll('#w-panes [data-pane]')) pane.hidden = pane.dataset.pane !== current;
}

// 지금 고른 탭. 'study' | 'kana' | 'list' | 'decks' | 'fetch' | 'studies'.
export const currentWordTab = () => current;

export function selectWordTab(tab) {
  if (!TABS.includes(tab)) return;
  current = tab;
  remember('wordsTab', tab);
  render();
  onSelect(tab);
}

export function initWordTabs(callback) {
  onSelect = callback;
  for (const button of document.querySelectorAll('#w-tabs [data-tab]')) {
    button.addEventListener('click', () => selectWordTab(button.dataset.tab));
  }
  render();
}

// 듣기 문제의 다시 듣기: 「🔊 다시 듣기」·「느리게」 버튼 줄과 그 단축키 (↑ 다시 듣기, ↓ 느리게).
import { h } from './dom.js';
import { speak } from './speech.js';
import { SLOW_REPLAY_RATE } from './speech-rate.js';

export const replayKeys = (text, lang) => ({
  ArrowUp: () => speak(text, lang),
  ArrowDown: () => speak(text, lang, { rate: SLOW_REPLAY_RATE }),
});

export function replayRow(text, lang) {
  return h(
    'div',
    { class: 'actions compact listen-replay' },
    h('button', { type: 'button', class: 'word-listen', onclick: () => speak(text, lang) }, '🔊 다시 듣기'),
    h('button', { type: 'button', class: 'listen-slow', onclick: () => speak(text, lang, { rate: SLOW_REPLAY_RATE }) }, '느리게'),
  );
}

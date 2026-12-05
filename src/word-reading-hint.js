// 일본어 낱말의 읽는 법 도움: 「한자 위에 읽는 법 늘 보이기」 설정 (기기마다 기억), 낱말 글 칸 (설정이 켜져 있으면 후리가나),
// 「읽는 법」 힌트 버튼 (누르면 그 칸들에 후리가나를 붙인다).
import { h, remember } from './dom.js';
import { hasKanji, kanaOf, rubyNodes, rubySegments } from './furigana.js';
import { wordRubyOf } from './word-kanji-store.js';

const KEY = 'furiganaAlways';
export const furiganaAlways = () => remember(KEY) === true;
export const setFuriganaAlways = (on) => remember(KEY, Boolean(on));

// 읽는 법을 붙일 수 있는 낱말: 일본어이고, 한자가 있고, reading 에 가나가 있다.
export const canShowReading = (word) => word?.lang === 'ja' && hasKanji(word.word) && kanaOf(word.reading) !== '';

// 낱말 글을 후리가나 노드로. 한자 풀이 기록에 묶음마다 맞춘 읽기 (wordRuby) 가 있으면 그것을, 없으면 reading 으로 맞춘다.
export function readingNodes(word) {
  return rubyNodes(wordRubyOf(word) ?? rubySegments(word.word, kanaOf(word.reading)));
}

function fill(span, word, ruby) {
  span.replaceChildren(...(ruby ? readingNodes(word) : [word.word]));
}

// 낱말 글 칸 (span). ruby 가 true 이고 붙일 수 있으면 후리가나를 붙인다. 기본값은 설정을 따른다.
export function wordTextEl(word, { cls = 'word-text', ruby = furiganaAlways() } = {}) {
  const span = h('span', { class: cls, lang: word.lang });
  fill(span, word, ruby && canShowReading(word));
  return span;
}

// 힌트 버튼. targets 는 [span, 낱말] 짝들이다. 누르면 붙일 수 있는 칸에 후리가나를 붙이고 버튼을 숨긴 뒤 onUse() 를 부른다.
// 돌려주는 것: { button, use } (use 는 단축키가 부른다). 붙일 칸이 없거나 설정으로 이미 보이고 있으면 null.
export function readingHint(targets, onUse = () => {}) {
  const usable = targets.filter(([, w]) => canShowReading(w));
  if (!usable.length || furiganaAlways()) return null;
  let used = false;
  const button = h('button', { type: 'button', class: 'link reading-hint' }, '읽는 법');
  const use = () => {
    if (used) return;
    used = true;
    for (const [span, w] of usable) fill(span, w, true);
    button.hidden = true;
    onUse();
  };
  button.addEventListener('click', use);
  return { button, use };
}

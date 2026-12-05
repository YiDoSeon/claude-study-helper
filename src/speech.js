// 발음 듣기: 모델 글의 {{언어코드:글}} 표시를 🔊 버튼으로 바꾸고, 브라우저 음성 합성 (speechSynthesis) 으로 읽는다.
// 표시를 쓰는 규칙은 language-prompts.js 의 SPEECH_RULES 에 있다.
import { h } from './dom.js';
import { speechRate } from './speech-rate.js';

const LOCALES = { en: 'en-US', ja: 'ja-JP', zh: 'zh-CN', ko: 'ko-KR' };
const MARK = /\{\{(en|ja|zh|ko):([^{}\n]+?)\}\}/g;

export const canSpeak = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

// 기기에 그 언어 목소리가 있으면 그 목소리로, 없으면 lang 만 정해 브라우저에 맡긴다. 속도는 rate, 없으면 고른 속도 (speech-rate.js).
export function speak(text, lang, { rate } = {}) {
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LOCALES[lang] ?? lang;
  const voices = speechSynthesis.getVoices();
  const voice =
    voices.find((v) => v.lang.replace('_', '-') === utterance.lang) ?? voices.find((v) => v.lang.startsWith(lang));
  if (voice) utterance.voice = voice;
  utterance.rate = rate ?? speechRate();
  speechSynthesis.speak(utterance);
}

// 표시를 벗기고 글만 남긴다. 보기 단추처럼 Markdown 을 거치지 않는 글에 쓴다.
export function stripSpeech(text) {
  return String(text ?? '').replace(MARK, '$2');
}

// 글 하나를 이미 표시로 감쌌는지.
export const hasSpeech = (text) => new RegExp(MARK.source).test(text ?? '');

// 🔊 는 CSS (button.speak::before) 로 그린다. 글자로 넣으면 답 목록 요약 (chat-nav.js 의 textContent) 에 섞인다.
export function speakButton(text, lang) {
  return h(
    'button',
    {
      type: 'button',
      class: 'speak',
      title: '발음 듣기',
      'aria-label': `발음 듣기: ${text}`,
      onclick: (event) => {
        event.preventDefault();
        speak(text, lang);
      },
    },
  );
}

// renderMarkdown 이 넣은 HTML 안의 표시를 바꾼다. 코드 안의 글은 그대로 둔다.
// 음성 합성이 없는 브라우저에서는 버튼 없이 글만 남긴다.
export function decorateSpeech(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeValue.includes('{{') && !node.parentElement?.closest('pre, code')) nodes.push(node);
  }
  for (const node of nodes) {
    const text = node.nodeValue;
    const parts = [];
    let last = 0;
    for (const m of text.matchAll(MARK)) {
      parts.push(text.slice(last, m.index));
      const [, lang, said] = m;
      parts.push(h('span', { class: 'speak-text', lang: LOCALES[lang] }, said, canSpeak() ? speakButton(said, lang) : null));
      last = m.index + m[0].length;
    }
    if (!parts.length) continue;
    parts.push(text.slice(last));
    node.replaceWith(...parts.filter((p) => p !== ''));
  }
}

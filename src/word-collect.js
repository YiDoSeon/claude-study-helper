// 수업·회화 답 아래의 「단어장에 넣기」 버튼: 그 답에 나온 낱말을 모델이 골라 단어장 (words.js) 에 넣는다.
// 묻기 화면 (배우기 수업, 외국어 분야 대화) 과 대화 화면 (외국어 회화 연습·작문 첨삭) 이 쓴다.
import { h } from './dom.js';
import { describeError } from './api.js';
import { defaultChoice } from './chat-choice.js';
import { extractWords } from './word-prompts.js';
import { addWords, knownWordTexts } from './words.js';
import { isForeign } from './language.js';

// body 는 답 말풍선의 본문이다 (chat-ui.js 의 appendBubble). lang 이 외국어가 아니면 아무것도 붙이지 않는다.
// source 는 단어장에 남길 출처 글이다 (예: 「수업: 히라가나 1」).
export function appendWordCollect(body, { lang, text, source }) {
  if (!isForeign(lang) || !text) return;
  const button = h('button', { type: 'button', class: 'word-collect-btn' }, '단어장에 넣기');
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = '낱말을 고르는 중…';
    try {
      const words = await extractWords({ lang, text, known: knownWordTexts(lang), choice: defaultChoice() });
      const { added, skipped } = addWords(lang, words, { source });
      button.textContent = added.length
        ? `단어 ${added.length}개 넣었어요${skipped ? ` (${skipped}개는 이미 있음)` : ''}`
        : '새로 넣을 단어가 없어요';
    } catch (err) {
      button.disabled = false;
      button.textContent = `단어장에 넣기 (실패: ${describeError(err)})`;
    }
  });
  body.parentElement.append(h('div', { class: 'word-collect' }, button));
}

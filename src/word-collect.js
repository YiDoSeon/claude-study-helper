// 수업·회화 답 아래의 「단어장에 넣기」 버튼: 그 답에 나온 낱말을 모델이 고르고, 답 아래 후보 칸 (views/word-candidates.js) 에서 사용자가 고른 것만 단어장에 넣는다.
// 묻기 화면 (배우기 수업, 언어 분야 대화) 과 대화 화면 (회화 연습·작문 첨삭) 이 쓴다.
import { h } from './dom.js';
import { describeError } from './api.js';
import { defaultChoice } from './chat-choice.js';
import { extractWords, myTopics } from './word-prompts.js';
import { knownWordTexts } from './words.js';
import { LANGS } from './word-langs.js';
import { createCandidates } from './views/word-candidates.js';

// body 는 답 말풍선의 본문이다 (chat-ui.js 의 appendBubble). lang 이 단어 언어 (en, ja, zh, ko) 가 아니면 아무것도 붙이지 않는다.
// source 는 단어장에 남길 출처 글이다 (예: 「수업: 히라가나 1」).
export function appendWordCollect(body, { lang, text, source }) {
  if (!LANGS.some((l) => l.value === lang) || !text) return;
  const button = h('button', { type: 'button', class: 'word-collect-btn' }, '단어장에 넣기');
  const host = h('div', { class: 'card word-candidates', hidden: true });
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = '낱말을 고르는 중…';
    try {
      const words = await extractWords({ lang, text, known: knownWordTexts(lang), topics: myTopics(lang), choice: defaultChoice() });
      if (!words.length) {
        button.textContent = '새로 넣을 단어가 없어요';
        return;
      }
      button.hidden = true;
      createCandidates(host, {
        lang,
        items: words,
        source,
        // 넣으면 결과 글을 버튼 자리에 남기고, 버리면 버튼을 되살린다.
        onClose: (result) => {
          button.hidden = false;
          button.disabled = Boolean(result);
          button.textContent = result || '단어장에 넣기';
        },
      });
    } catch (err) {
      button.disabled = false;
      button.textContent = `단어장에 넣기 (실패: ${describeError(err)})`;
    }
  });
  body.parentElement.append(h('div', { class: 'word-collect' }, button, host));
}

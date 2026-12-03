// 문장 만들기 요청: 고른 낱말 카드 (최대 10개) 와 모양을 보내고 줄 (말하는 사람, 글, 한국어 뜻) 을 받는다.
import { z } from 'zod';
import { callJson, FormatError } from './api.js';
import { LANGUAGE_NAMES } from './word-prompts.js';
import { MAX_STUDY_WORDS } from './word-pick-limit.js';

// 모양 이름 표 (폼의 고르기 글자).
export const SENTENCE_FORMS = { sentences: '문장', story: '짧은 글', dialogue: '대화' };

const FORM_RULES = {
  sentences: '낱말마다 문장 하나를 쓴다. lines 는 낱말 수만큼이고 줄마다 문장 하나다.',
  story: '고른 낱말이 모두 들어간 짧은 글 하나를 쓴다. 글을 문장 단위로 나눠 줄마다 문장 하나를 담는다.',
  dialogue: '두 사람 A 와 B 의 짧은 대화를 쓴다. 줄마다 한 사람의 말 한 번이다.',
};

const SentenceSchema = z.object({ lines: z.array(z.object({ speaker: z.string(), text: z.string(), meaning: z.string() })) });

const systemPrompt = (lang, form) => {
  const name = LANGUAGE_NAMES[lang];
  return `너는 ${name} 선생님이다. 학습자는 한국어를 쓰는 성인이다. 학습자가 고른 ${name} 낱말을 모두 자연스럽게 써서 ${SENTENCE_FORMS[form]} 을 만든다.

- 모양: ${FORM_RULES[form]}
- 고른 낱말을 빠짐없이 쓴다. 활용형으로 써도 된다.
- 수준은 고른 낱말들의 수준에 맞춘다. 낱말보다 어려운 말을 섞지 않는다.
- text: ${name} 글이다. 쓴 낱말은 활용형 그대로 **…** 로 감싼다. 발음 표시 ({{…}}) 는 쓰지 않는다.
- meaning: text 의 한국어 뜻이다.${lang === 'ko' ? ' 국어 글이라 빈 문자열로 둔다.' : ''}
- speaker: 대화면 「A」 또는 「B」, 아니면 빈 문자열.`;
};

const card = (w) => ({ word: w.word, reading: w.reading ?? '', meaning: w.meaning ?? '' });

// words 는 같은 언어의 낱말 항목들 (앞 10개만 보낸다), form 은 'sentences' | 'story' | 'dialogue', choice 는 { model, effort } 다 (chat-choice.js).
// 돌려주는 값: lines 배열 [{ speaker, text, meaning }]. 글이 빈 줄은 뺀다. 줄이 하나도 없으면 FormatError.
export async function makeSentences({ lang, words, form, choice }) {
  const user = `<words>\n${JSON.stringify(words.slice(0, MAX_STUDY_WORDS).map(card))}\n</words>\n<form>${form}</form>`;
  const { lines } = await callJson({ system: systemPrompt(lang, form), user, schema: SentenceSchema, effort: 'medium', choice });
  const out = lines
    .map((l) => ({ speaker: form === 'dialogue' ? l.speaker.trim() : '', text: l.text.trim(), meaning: lang === 'ko' ? '' : l.meaning.trim() }))
    .filter((l) => l.text !== '');
  if (!out.length) throw new FormatError();
  return out;
}

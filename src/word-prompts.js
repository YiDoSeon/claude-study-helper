// 단어 카드를 모델에게서 받는 요청: 주제별 단어 받기와, 수업·회화 답에서 낱말 뽑기.
import { z } from 'zod';
import { callJson } from './api.js';
import { stripSpeech } from './speech.js';

const LANGUAGE_NAMES = { en: '영어', ja: '일본어', zh: '중국어' };

const WordsSchema = z.object({
  words: z.array(
    z.object({
      word: z.string(),
      reading: z.string(),
      meaning: z.string(),
      example: z.string(),
      example_meaning: z.string(),
    }),
  ),
});

// 두 요청이 같이 쓰는 필드 규칙.
const fieldRules = (name) => `필드 규칙:
- word: ${name} 낱말 하나. 사전에 실리는 기본형으로 쓴다. 일본어는 보통 쓰는 표기 (한자가 있으면 한자) 로 쓴다.
- reading: 일본어는 히라가나 읽기와 로마자를 「きょう (kyō)」 꼴로, 중국어는 성조 부호가 붙은 병음으로 쓴다. 영어는 빈 문자열.
- meaning: 한국어 뜻. 뜻이 여럿이면 자주 쓰는 것부터 쉼표로 두세 개까지.
- example: 그 낱말을 쓴 짧은 ${name} 예문 하나. 발음 표시 ({{…}}) 와 Markdown 은 쓰지 않는다.
- example_meaning: 예문의 한국어 뜻.
- 이미 단어장에 있는 낱말은 고르지 않는다.`;

const knownBlock = (known) => (known.length ? `\n\n이미 단어장에 있는 낱말:\n${known.join(', ')}` : '');

// 주제와 수준에 맞는 낱말 count 개. choice 는 { model, effort } 다 (chat-choice.js).
export async function fetchTopicWords({ lang, topic, level, count = 10, known = [], choice }) {
  const name = LANGUAGE_NAMES[lang];
  const system = `너는 ${name} 어휘 선생님이다. 학습자는 한국어를 쓰는 성인이다. 요청한 주제와 수준에 맞는 낱말을 골라 단어 카드로 만든다.

- 요청한 개수만큼 고른다. 그 주제에서 실제로 자주 쓰는 낱말부터 고른다.
- 수준: 입문은 가장 흔한 기초 낱말, 기초는 일상 낱말, 중급은 일상 대화와 글에 자주 나오는 낱말, 심화는 뉘앙스가 있는 낱말과 관용 표현이다.
- 예문은 수준에 맞게 쉽게 쓴다.

${fieldRules(name)}`;
  const user = `주제: ${topic}\n수준: ${level}\n개수: ${count}${knownBlock(known)}`;
  const { words } = await callJson({ system, user, schema: WordsSchema, effort: 'low', choice });
  return words;
}

// 수업이나 회화 답 text 에 나온 낱말 중 외워 둘 만한 것 (최대 12개).
export async function extractWords({ lang, text, known = [], choice }) {
  const name = LANGUAGE_NAMES[lang];
  const system = `너는 ${name} 어휘 선생님이다. 학습자가 받은 수업이나 회화 답에서 학습자가 외워 둘 만한 ${name} 낱말을 골라 단어 카드로 만든다.

- 최대 12개. 글에 실제로 나온 ${name} 낱말만 고른다. 조사, 문장 부호, 사람 이름 같은 고유 명사는 고르지 않는다.
- 글에 활용된 꼴로 나왔으면 word 는 기본형으로 쓴다.
- 예문은 글에 나온 문장을 그대로 쓰거나, 짧게 새로 쓴다.

${fieldRules(name)}`;
  const user = `<answer>\n${stripSpeech(text)}\n</answer>${knownBlock(known)}`;
  const { words } = await callJson({ system, user, schema: WordsSchema, effort: 'low', choice });
  return words.slice(0, 12);
}

// 단어 카드를 모델에게서 받는 요청: 주제별 단어 받기, 수업·회화 답에서 낱말 뽑기, 직접 넣은 낱말 채우기.
import { z } from 'zod';
import { callJson } from './api.js';
import { stripSpeech } from './speech.js';
import { list } from './store.js';
import { topicGroups } from './word-topics.js';
import { KO_FIELD_RULES, KO_FETCH_SYSTEM, koExtractSystem, koFillSystem } from './word-prompts-ko.js';

export const LANGUAGE_NAMES = { en: '영어', ja: '일본어', zh: '중국어', ko: '국어' };

const WordsSchema = z.object({
  words: z.array(
    z.object({
      word: z.string(),
      reading: z.string(),
      meaning: z.string(),
      example: z.string(),
      example_meaning: z.string(),
      topic: z.string(),
      confusable: z.string(),
    }),
  ),
});

// 카드 필드 규칙. 받기·뽑기·채우기와 AI 검수 (word-review-prompts.js) 가 같이 쓴다.
export function fieldRules(lang) {
  if (lang === 'ko') return KO_FIELD_RULES;
  const name = LANGUAGE_NAMES[lang];
  return `필드 규칙:
- word: ${name} 낱말 하나. 사전에 실리는 기본형으로 쓴다. 일본어는 보통 쓰는 표기 (한자가 있으면 한자) 로 쓴다.
- reading: 일본어는 히라가나 읽기와 로마자를 「きょう (kyō)」 꼴로, 중국어는 성조 부호가 붙은 병음으로 쓴다. 영어는 빈 문자열.
- meaning: 한국어 뜻. 뜻이 여럿이면 자주 쓰는 것부터 쉼표로 두세 개까지.
- example: 그 낱말을 쓴 짧은 ${name} 예문 하나. 발음 표시 ({{…}}) 와 Markdown 은 쓰지 않는다.
- example_meaning: 예문의 한국어 뜻.
- confusable: 빈 문자열.`;
}

// 뽑기·채우기가 주제를 정하는 규칙.
const TOPIC_RULE = `- topic: 그 낱말의 주제. 「내 주제」 목록에 맞는 것이 있으면 그 이름을 글자 그대로 쓴다. 맞는 것이 없으면 2~10자의 짧은 한국어 새 주제를 만든다.`;

const knownBlock = (known) => (known.length ? `\n\n이미 단어장에 있는 낱말:\n${known.join(', ')}` : '');
const topicsBlock = (topics) => `\n\n내 주제:\n${topics.length ? topics.join(', ') : '(없음)'}`;

// 낱말에 붙은 주제 이름들 (내 주제). 모델에게 맞는 주제를 고르게 할 때 쓴다.
export function myTopics(lang) {
  return topicGroups(list('words'), lang).mine.map((t) => t.value);
}

// 주제와 수준에 맞는 낱말 count 개. choice 는 { model, effort } 다 (chat-choice.js).
// 모든 낱말의 topic 은 고른 주제다 (모델이 준 값은 쓰지 않는다).
export async function fetchTopicWords({ lang, topic, level, count = 10, known = [], choice }) {
  const name = LANGUAGE_NAMES[lang];
  const system = lang === 'ko' ? KO_FETCH_SYSTEM : `너는 ${name} 어휘 선생님이다. 학습자는 한국어를 쓰는 성인이다. 요청한 주제와 수준에 맞는 낱말을 골라 단어 카드로 만든다.

- 요청한 개수만큼 고른다. 그 주제에서 실제로 자주 쓰는 낱말부터 고른다.
- 수준: 입문은 가장 흔한 기초 낱말, 기초는 일상 낱말, 중급은 일상 대화와 글에 자주 나오는 낱말, 심화는 뉘앙스가 있는 낱말과 관용 표현이다.
- 예문은 수준에 맞게 쉽게 쓴다.
- 이미 단어장에 있는 낱말은 고르지 않는다.

${fieldRules(lang)}
- topic: 요청한 주제 이름을 그대로 쓴다.`;
  const user = `주제: ${topic}\n수준: ${level}\n개수: ${count}${knownBlock(known)}`;
  const { words } = await callJson({ system, user, schema: WordsSchema, effort: 'low', choice });
  return words.map((w) => ({ ...w, topic }));
}

// 수업이나 회화 답 text 에 나온 낱말 중 외워 둘 만한 것 (최대 12개). topics 는 내 주제 이름들이다.
export async function extractWords({ lang, text, known = [], topics = [], choice }) {
  const name = LANGUAGE_NAMES[lang];
  const system = lang === 'ko' ? koExtractSystem(TOPIC_RULE) : `너는 ${name} 어휘 선생님이다. 학습자가 받은 수업이나 회화 답에서 학습자가 외워 둘 만한 ${name} 낱말을 골라 단어 카드로 만든다.

- 최대 12개. 글에 실제로 나온 ${name} 낱말만 고른다. 조사, 문장 부호, 사람 이름 같은 고유 명사는 고르지 않는다.
- 글에 활용된 꼴로 나왔으면 word 는 기본형으로 쓴다.
- 예문은 글에 나온 문장을 그대로 쓰거나, 짧게 새로 쓴다.
- 이미 단어장에 있는 낱말은 고르지 않는다.

${fieldRules(lang)}
${TOPIC_RULE}`;
  const user = `<answer>\n${stripSpeech(text)}\n</answer>${knownBlock(known)}${topicsBlock(topics)}`;
  const { words } = await callJson({ system, user, schema: WordsSchema, effort: 'low', choice });
  return words.slice(0, 12);
}

// 사용자가 쓴 낱말 words (글 배열) 마다 읽는 법·뜻·예문·예문 뜻과 주제를 채운다. 기본형으로 바꿔도 된다.
export async function fillWords({ lang, words, topics = [], choice }) {
  const name = LANGUAGE_NAMES[lang];
  const system = lang === 'ko' ? koFillSystem(TOPIC_RULE) : `너는 ${name} 어휘 선생님이다. 학습자가 단어장에 넣으려고 적은 ${name} 낱말마다 단어 카드를 채운다.

- 적은 낱말마다 카드 하나를 만든다. 순서를 지킨다.
- 적은 낱말이 활용된 꼴이면 word 를 기본형으로 바꿔도 된다. 철자가 틀렸으면 바로잡는다.
- 뜻이 여럿인 낱말은 자주 쓰는 뜻부터 쓴다.

${fieldRules(lang)}
${TOPIC_RULE}`;
  const user = `<words>\n${words.join('\n')}\n</words>${topicsBlock(topics)}`;
  const result = await callJson({ system, user, schema: WordsSchema, effort: 'low', choice });
  return result.words;
}

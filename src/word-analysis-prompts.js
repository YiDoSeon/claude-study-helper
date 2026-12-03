// 오답 분석 요청: 기간의 오답 기록 (낱말 카드, 틀린 기록, 헷갈림 짝) 을 보내고 총평, 틀림 유형, 연습 제안을 받는다.
// 낱말은 보내는 쪽 words 의 위치 (index) 로 가리키고, 받은 index 는 낱말 id 로 바꾼다.
import { z } from 'zod';
import { callJson } from './api.js';
import { LANGUAGE_NAMES } from './word-prompts.js';

const GroupSchema = z.object({ title: z.string(), description: z.string(), words: z.array(z.number()) });
const AnalysisSchema = z.object({ summary: z.string(), patterns: z.array(GroupSchema), suggestions: z.array(GroupSchema) });

const systemPrompt = (lang) => {
  const name = LANGUAGE_NAMES[lang];
  return `너는 ${name} 어휘 선생님이다. 학습자는 한국어를 쓰는 성인이다. 학습자가 단어 퀴즈에서 틀린 기록 (mistakes) 과 학습자가 남긴 메모 (comment), 낱말 카드 (words), 학습자가 등록한 헷갈림 짝 (confusions) 을 받아 오답 분석을 쓴다. 기록과 메모에서 반복되는 틀림 유형을 찾는다. 예: 비슷한 모양, 같은 한자, 장음, 구동사, 뜻이 섞임.

받는 글:
- words: 낱말 카드 목록이다. index 는 카드의 번호이고 step 은 외운 단계, lapses 는 틀린 횟수다.
- mistakes: 최근 것부터의 틀린 기록이다. word 는 틀린 낱말의 index, chosen 은 학습자가 잘못 고른 낱말의 index (없으면 -1), kind 는 퀴즈 종류, comment 는 학습자 메모 (없으면 빈 글), date 는 날짜다.
- confusions: 등록된 짝이다. a 와 b 는 낱말 index, kind 는 헷갈린 종류, tip 은 구별법이다.

답하는 법:
- summary: Markdown 몇 줄 총평이다. 한국어로 쓴다.
- patterns: 틀림 유형 2~5개다. title 은 짧은 이름, description 은 Markdown 두세 줄 (왜 헷갈리는지, 어떻게 구별할지) 이다. words 는 그 유형에 든 낱말의 index 다.
- suggestions: 연습 제안 1~3개다. 묶어 연습할 낱말과 방법을 쓴다. title 은 단어장 이름으로 쓸 수 있는 짧은 이름, description 은 Markdown 두세 줄, words 는 묶을 낱말의 index 다.
- words 에는 받은 words 의 index 만 쓴다. 기록에 없는 낱말은 만들지 않는다.`;
};

// words: { index, id, word, reading, meaning, step, lapses } 목록 (index 는 목록의 위치).
// mistakes: { word, chosen, kind, comment, date } 목록, confusions: { a, b, kind, tip } 목록. choice 는 { model, effort } 다 (chat-choice.js).
// 돌려주는 값: { summary, patterns: [{ title, description, wordIds }], suggestions: [{ title, description, wordIds }] }. 범위 밖 index 는 버리고 낱말이 남지 않아도 항목은 둔다.
export async function analyzeMistakes({ lang, words, mistakes, confusions, choice }) {
  const cards = words.map((w) => ({ index: w.index, word: w.word, reading: w.reading ?? '', meaning: w.meaning ?? '', step: w.step, lapses: w.lapses }));
  const user = `<words>\n${JSON.stringify(cards)}\n</words>\n<mistakes>\n${JSON.stringify(mistakes)}\n</mistakes>\n<confusions>\n${JSON.stringify(confusions)}\n</confusions>`;
  const out = await callJson({ system: systemPrompt(lang), user, schema: AnalysisSchema, effort: 'medium', choice });
  const idsOf = (indexes) => [...new Set(indexes.filter((i) => Number.isInteger(i) && i >= 0 && i < words.length).map((i) => words[i].id))];
  const group = (g) => ({ title: g.title.trim(), description: g.description.trim(), wordIds: idsOf(g.words) });
  return { summary: out.summary.trim(), patterns: out.patterns.map(group), suggestions: out.suggestions.map(group) };
}

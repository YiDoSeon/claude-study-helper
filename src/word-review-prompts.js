// 단어 카드 AI 검수 요청: 낱말 카드 배열을 보내고 낱말마다 문제와 고친 카드를 받는다.
import { z } from 'zod';
import { callJson } from './api.js';
import { LANGUAGE_NAMES, fieldRules } from './word-prompts.js';
import { KO_REVIEW_SYSTEM } from './word-prompts-ko.js';

const BATCH = 20; // 한 요청에 보내는 카드 수

const ReviewSchema = z.object({
  results: z.array(
    z.object({
      index: z.number(),
      issues: z.array(z.string()),
      fix: z.object({
        word: z.string(),
        reading: z.string(),
        meaning: z.string(),
        example: z.string(),
        example_meaning: z.string(),
        confusable: z.string(),
      }),
    }),
  ),
});

const systemPrompt = (lang) => (lang === 'ko' ? KO_REVIEW_SYSTEM : foreignPrompt(lang));

const foreignPrompt = (lang) => `너는 ${LANGUAGE_NAMES[lang]} 단어 카드 검수자다. 학습자는 한국어를 쓰는 성인이다. 받은 카드마다 틀린 곳이 있는지 살피고, 고친 카드를 돌려준다.

살필 것:
- 뜻이 맞는지. 한국어로 쓰고, 자주 쓰는 뜻부터 있는지.
- word 가 사전에 실리는 기본형인지.
- reading 형식이 규칙대로인지.
- 예문이 자연스럽고, 그 낱말을 그 뜻으로 쓰는지.
- example_meaning 이 예문의 뜻과 맞는지.
- 예문에 발음 표시 ({{…}}) 나 Markdown 이 없는지.

답하는 법:
- 받은 카드마다 결과 하나를 돌려준다. index 는 받은 카드의 index 를 그대로 쓴다.
- issues: 고칠 곳마다 한국어 짧은 문장 하나. 문제가 없으면 빈 배열.
- fix: 고친 카드 전체. 고칠 것이 없으면 받은 값을 그대로 쓴다. 문제가 없는데 표현만 다듬지 않는다.

${fieldRules(lang)}`;

// items: [{ word, reading, meaning, example, example_meaning, confusable }]. 돌려주는 값: items 와 같은 순서의 [{ index, issues, fix }].
// 20개씩 나눠 요청하고, 결과가 빠진 카드는 문제로 친다.
export async function reviewWords({ lang, items, choice }) {
  const system = systemPrompt(lang);
  const out = new Array(items.length);
  const jobs = [];
  for (let start = 0; start < items.length; start += BATCH) {
    const cards = items.slice(start, start + BATCH).map((c, i) => ({ index: start + i, ...c }));
    const user = `<cards>\n${JSON.stringify(cards)}\n</cards>`;
    jobs.push(
      callJson({ system, user, schema: ReviewSchema, effort: 'medium', choice }).then(({ results }) => {
        for (const r of results) if (Number.isInteger(r.index) && r.index >= start && r.index < start + cards.length) out[r.index] = r;
      }),
    );
  }
  await Promise.all(jobs);
  return items.map((card, i) => out[i] ?? { index: i, issues: ['검수 결과가 오지 않았어요.'], fix: { ...card } });
}

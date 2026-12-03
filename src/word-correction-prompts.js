// 내 문장 첨삭 요청: 고른 낱말 카드와 학습자가 쓴 문장을 보내고 판정, 고친 문장, 문제, 설명, 다른 표현을 받는다.
import { z } from 'zod';
import { callJson } from './api.js';
import { LANGUAGE_NAMES } from './word-prompts.js';
import { MAX_STUDY_WORDS } from './word-pick-limit.js';

const CorrectionSchema = z.object({
  verdict: z.enum(['good', 'fix']),
  corrected: z.string(),
  issues: z.array(z.string()),
  explanation: z.string(),
  alternatives: z.array(z.string()),
});

const systemPrompt = (lang) => {
  const name = LANGUAGE_NAMES[lang];
  return `너는 ${name} 선생님이다. 학습자는 한국어를 쓰는 성인이다. 학습자가 고른 ${name} 낱말을 넣어 쓴 문장을 첨삭한다.

- 고른 낱말을 그 뜻으로 맞게 썼는지, 문법과 자연스러움을 본다.
- verdict: 고칠 것이 없으면 'good', 있으면 'fix'.
- corrected: 고친 문장이다. 고칠 것이 없으면 학습자 문장을 그대로 쓴다.
- issues: 문제를 한국어 짧은 문장으로 하나씩 쓴다. 고칠 것이 없으면 빈 배열.
- explanation: Markdown 몇 줄. 왜 고쳤는지, 낱말 쓰임을 한국어로 쓴다.
- alternatives: 같은 뜻의 다른 자연스러운 ${name} 표현 0~2개.
- 고칠 것이 없는데 문장을 다듬지 않는다.`;
};

const card = (w) => ({ word: w.word, reading: w.reading ?? '', meaning: w.meaning ?? '' });

// words 는 같은 언어의 낱말 항목들 (앞 10개만 보낸다), sentence 는 학습자 문장, choice 는 { model, effort } 다 (chat-choice.js).
// 돌려주는 값: { verdict, corrected, issues, explanation, alternatives (최대 2개) }.
export async function correctSentence({ lang, words, sentence, choice }) {
  const user = `<words>\n${JSON.stringify(words.slice(0, MAX_STUDY_WORDS).map(card))}\n</words>\n<sentence>\n${sentence}\n</sentence>`;
  const result = await callJson({ system: systemPrompt(lang), user, schema: CorrectionSchema, effort: 'medium', choice });
  return { ...result, issues: result.issues.filter((s) => s.trim()), alternatives: result.alternatives.filter((s) => s.trim()).slice(0, 2) };
}

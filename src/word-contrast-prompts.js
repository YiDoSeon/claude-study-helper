// 헷갈림 구별 요청: 헷갈리는 두 낱말 카드와 사용자 메모를 보내고 구별법, 설명, 빈칸 문제 3개를 받는다.
import { z } from 'zod';
import { callJson } from './api.js';
import { LANGUAGE_NAMES } from './word-prompts.js';

export const CONTRAST_KINDS = ['뜻', '모양', '소리', '같은 한자', '뉘앙스'];

const ContrastSchema = z.object({
  kind: z.string(),
  tip: z.string(),
  explanation: z.string(),
  quiz: z.array(z.object({ sentence: z.string(), answer: z.enum(['a', 'b']), why: z.string() })),
});

const systemPrompt = (lang) => {
  const name = LANGUAGE_NAMES[lang];
  return `너는 ${name} 어휘 선생님이다. 학습자는 한국어를 쓰는 성인이다. 학습자가 헷갈리는 ${name} 낱말 두 개 (a 와 b) 의 헷갈림 구별을 만든다. 사용자 메모가 있으면 학습자가 어떻게 헷갈렸는지 참고한다.

답하는 법:
- kind: 헷갈리는 이유의 종류. 「${CONTRAST_KINDS.join('」, 「')}」 중 하나만 쓴다.
- tip: 한국어 한 줄 구별법. 외우기 쉽게 쓴다.
- explanation: Markdown 몇 줄. 각 낱말의 핵심 뜻, 쓰임의 차이, 예를 한국어로 쓴다. ${name} 예는 짧게 쓴다.
- quiz: 문제 3개. sentence 는 들어갈 낱말 자리를 「＿＿」 로 비워 둔 ${name} 문장이다. answer 는 들어갈 낱말이 a 면 'a', b 면 'b'. 두 낱말 중 하나만 자연스럽게 들어가야 한다. why 는 한국어 한 줄 이유다. 정답이 a 인 문제와 b 인 문제를 섞는다.`;
};

const card = (w) => ({ word: w.word, reading: w.reading ?? '', meaning: w.meaning ?? '', example: w.example ?? '' });

// a, b 는 낱말 항목, notes 는 사용자 메모 글 배열 (그 짝의 오답 기록 코멘트). choice 는 { model, effort } 다 (chat-choice.js).
// 돌려주는 값: { kind, tip, explanation, quiz }. kind 가 목록에 없으면 「뜻」 으로 바꾼다.
export async function contrastWords({ lang, a, b, notes = [], choice }) {
  const user = `<a>\n${JSON.stringify(card(a))}\n</a>\n<b>\n${JSON.stringify(card(b))}\n</b>\n<notes>\n${JSON.stringify(notes)}\n</notes>`;
  const result = await callJson({ system: systemPrompt(lang), user, schema: ContrastSchema, effort: 'medium', choice });
  return { ...result, kind: CONTRAST_KINDS.includes(result.kind) ? result.kind : '뜻' };
}

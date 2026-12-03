// 빈칸 문제 요청: 낱말 카드들 (한 번에 20개) 을 보내고 낱말마다 빈칸이 하나 있는 문장, 빈칸에 들어갈 글, 문장의 한국어 뜻을 받는다.
import { z } from 'zod';
import { callJson } from './api.js';
import { LANGUAGE_NAMES } from './word-prompts.js';

export const BLANK = '＿＿';
const BATCH = 20; // 한 요청에 보내는 카드 수

const ClozeSchema = z.object({ items: z.array(z.object({ index: z.number(), sentence: z.string(), answer: z.string(), meaning: z.string() })) });

const systemPrompt = (lang) => {
  const name = LANGUAGE_NAMES[lang];
  return `너는 ${name} 선생님이다. 학습자는 한국어를 쓰는 성인이다. 받은 카드의 낱말마다 빈칸 채우기 문제를 하나씩 만든다.

- sentence: 그 낱말을 카드의 뜻으로 쓴 자연스러운 ${name} 문장 하나다. 낱말이 들어갈 자리를 「${BLANK}」 로 비운다. 빈칸은 한 번만 쓴다. 문장의 다른 곳에 그 낱말을 또 쓰지 않는다. 수준은 낱말에 맞춰 쉽게 쓴다.
- answer: 빈칸에 들어갈 글 그대로다. 활용된 꼴로 썼으면 활용형 그대로 쓴다.
- meaning: sentence 를 빈칸 없이 채운 문장의 한국어 뜻이다.${lang === 'ko' ? ' 국어 문장이라 빈 문자열로 둔다.' : ''}
- 발음 표시 ({{…}}) 와 Markdown 은 쓰지 않는다.
- 받은 카드마다 결과 하나를 돌려준다. index 는 받은 카드의 index 를 그대로 쓴다.`;
};

// 빈칸이 한 곳뿐인 문장이면 빈칸을 「＿＿」 로 맞춘 문장을, 아니면 null.
export function normalizeCloze(sentence) {
  const text = String(sentence ?? '').trim();
  const runs = text.match(/＿+/g) ?? [];
  return runs.length === 1 ? text.replace(/＿+/, BLANK) : null;
}

// words: 같은 언어의 낱말 항목들. 20개씩 나눠 요청한다.
// 돌려주는 값: words 와 같은 순서의 배열. 항목은 { sentence, answer, meaning }, 결과가 빠졌거나 빈칸이 하나가 아니거나 answer 가 빈 낱말은 null.
export async function makeCloze({ lang, words, choice }) {
  const system = systemPrompt(lang);
  const out = new Array(words.length).fill(null);
  const jobs = [];
  for (let start = 0; start < words.length; start += BATCH) {
    const cards = words.slice(start, start + BATCH).map((w, i) => ({ index: start + i, word: w.word, reading: w.reading ?? '', meaning: w.meaning ?? '' }));
    const user = `<cards>\n${JSON.stringify(cards)}\n</cards>`;
    jobs.push(
      callJson({ system, user, schema: ClozeSchema, effort: 'medium', choice }).then(({ items }) => {
        for (const it of items) {
          if (!Number.isInteger(it.index) || it.index < start || it.index >= start + cards.length) continue;
          const sentence = normalizeCloze(it.sentence);
          const answer = it.answer.trim();
          if (!sentence || !answer) continue;
          out[it.index] = { sentence, answer, meaning: lang === 'ko' ? '' : it.meaning.trim() };
        }
      }),
    );
  }
  await Promise.all(jobs);
  return out;
}

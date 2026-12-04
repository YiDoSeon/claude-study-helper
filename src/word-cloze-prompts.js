// 빈칸 문제 요청: 낱말 카드들 (한 번에 20개) 을 보내고 낱말마다 빈칸이 하나 있는 문장, 빈칸에 들어갈 글, 문장의 한국어 뜻을 받는다.
// 같은 언어의 단어장 낱말 목록 (보기 후보) 도 보내, 그중 빈칸에 같이 들어갈 수 있는 낱말 (alsoFits) 을 받는다. 퀴즈는 그 낱말을 보기에서 뺀다 (정답이 둘이 되지 않게).
import { z } from 'zod';
import { callJson } from './api.js';
import { LANGUAGE_NAMES } from './word-prompts.js';

export const BLANK = '＿＿';
const BATCH = 20; // 한 요청에 보내는 카드 수
export const POOL_MAX = 200; // 보내는 보기 후보 수의 끝

const ClozeSchema = z.object({ items: z.array(z.object({ index: z.number(), sentence: z.string(), answer: z.string(), meaning: z.string(), alsoFits: z.array(z.string()) })) });

const systemPrompt = (lang) => {
  const name = LANGUAGE_NAMES[lang];
  return `너는 ${name} 선생님이다. 학습자는 한국어를 쓰는 성인이다. 받은 카드의 낱말마다 빈칸 채우기 문제를 하나씩 만든다.

- sentence: 그 낱말을 카드의 뜻으로 쓴 자연스러운 ${name} 문장 하나다. 낱말이 들어갈 자리를 「${BLANK}」 로 비운다. 빈칸은 한 번만 쓴다. 문장의 다른 곳에 그 낱말을 또 쓰지 않는다. 수준은 낱말에 맞춰 쉽게 쓴다. <pool> 의 다른 낱말을 넣으면 말이 되지 않도록, 그 낱말만 들어갈 문맥 단서를 문장에 넣는다.
- answer: 빈칸에 들어갈 글 그대로다. 활용된 꼴로 썼으면 활용형 그대로 쓴다.
- meaning: sentence 를 빈칸 없이 채운 문장의 한국어 뜻이다.${lang === 'ko' ? ' 국어 문장이라 빈 문자열로 둔다.' : ''}
- alsoFits: <pool> 의 낱말 중 answer 대신 빈칸에 넣어도 문법과 뜻이 자연스러운 것들이다. <pool> 에 쓰인 글 그대로 쓴다. 그 카드의 낱말 자신은 넣지 않는다. 없으면 빈 배열이다.
- 발음 표시 ({{…}}) 와 Markdown 은 쓰지 않는다.
- 받은 카드마다 결과 하나를 돌려준다. index 는 받은 카드의 index 를 그대로 쓴다.`;
};

// 빈칸이 한 곳뿐인 문장이면 빈칸을 「＿＿」 로 맞춘 문장을, 아니면 null.
export function normalizeCloze(sentence) {
  const text = String(sentence ?? '').trim();
  const runs = text.match(/＿+/g) ?? [];
  return runs.length === 1 ? text.replace(/＿+/, BLANK) : null;
}

// words: 같은 언어의 낱말 항목들. 20개씩 나눠 요청한다. pool: 보기로 나올 수 있는 같은 언어 낱말 글들 (앞 POOL_MAX 개만 보낸다).
// 돌려주는 값: words 와 같은 순서의 배열. 항목은 { sentence, answer, meaning, alsoFits }, 결과가 빠졌거나 빈칸이 하나가 아니거나 answer 가 빈 낱말은 null.
export async function makeCloze({ lang, words, pool = [], choice }) {
  const system = systemPrompt(lang);
  const out = new Array(words.length).fill(null);
  const jobs = [];
  const poolText = `<pool>\n${JSON.stringify([...new Set(pool)].slice(0, POOL_MAX))}\n</pool>`;
  for (let start = 0; start < words.length; start += BATCH) {
    const cards = words.slice(start, start + BATCH).map((w, i) => ({ index: start + i, word: w.word, reading: w.reading ?? '', meaning: w.meaning ?? '' }));
    const user = `<cards>\n${JSON.stringify(cards)}\n</cards>\n${poolText}`;
    jobs.push(
      callJson({ system, user, schema: ClozeSchema, effort: 'medium', choice }).then(({ items }) => {
        for (const it of items) {
          if (!Number.isInteger(it.index) || it.index < start || it.index >= start + cards.length) continue;
          const sentence = normalizeCloze(it.sentence);
          const answer = it.answer.trim();
          if (!sentence || !answer) continue;
          const self = words[it.index].word;
          const alsoFits = [...new Set(it.alsoFits.map((x) => x.trim()))].filter((x) => x && x !== self && x !== answer);
          out[it.index] = { sentence, answer, meaning: lang === 'ko' ? '' : it.meaning.trim(), alsoFits };
        }
      }),
    );
  }
  await Promise.all(jobs);
  return out;
}

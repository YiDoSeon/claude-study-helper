// 기억 고리 요청: 낱말 카드들을 보내고 낱말마다 어원이나 연상법 1~3문장을 받는다.
import { z } from 'zod';
import { callJson } from './api.js';
import { LANGUAGE_NAMES } from './word-prompts.js';

const BATCH = 20; // 한 요청에 보내는 카드 수

const MnemonicSchema = z.object({ results: z.array(z.object({ index: z.number(), mnemonic: z.string() })) });

const systemPrompt = (lang) => `너는 ${LANGUAGE_NAMES[lang]} 어휘 선생님이다. 학습자는 한국어를 쓰는 성인이다. 받은 카드의 낱말마다 외우기 쉬운 기억 고리를 만든다.

- 어원, 소리나 모양에서 떠오르는 연상, 한자 풀이 등 그 낱말에 가장 잘 맞는 방법으로 쓴다.
- 한국어 1~3문장으로 쓴다.
- 받은 카드마다 결과 하나를 돌려준다. index 는 받은 카드의 index 를 그대로 쓴다.`;

// words: 같은 언어의 낱말 항목들. 20개씩 나눠 요청한다. 돌려주는 값: words 와 같은 순서의 글 배열 (결과가 빠진 낱말은 빈 글).
export async function makeMnemonics({ lang, words, choice }) {
  const system = systemPrompt(lang);
  const out = new Array(words.length).fill('');
  const jobs = [];
  for (let start = 0; start < words.length; start += BATCH) {
    const cards = words.slice(start, start + BATCH).map((w, i) => ({ index: start + i, word: w.word, reading: w.reading ?? '', meaning: w.meaning ?? '', example: w.example ?? '' }));
    const user = `<cards>\n${JSON.stringify(cards)}\n</cards>`;
    jobs.push(
      callJson({ system, user, schema: MnemonicSchema, effort: 'medium', choice }).then(({ results }) => {
        for (const r of results) if (Number.isInteger(r.index) && r.index >= start && r.index < start + cards.length) out[r.index] = r.mnemonic.trim();
      }),
    );
  }
  await Promise.all(jobs);
  return out;
}

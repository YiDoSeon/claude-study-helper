// 한자 풀이 요청: 일본어 낱말 카드들을 보내고 낱말마다 한자별 훈·음과 일본어 읽기, 낱말과 예문의 읽기 표시 (漢字[かんじ] 꼴) 를 받는다.
import { z } from 'zod';
import { callJson } from './api.js';
import { stripSpeech } from './speech.js';

const BATCH = 20; // 한 요청에 보내는 카드 수

const KanjiSchema = z.object({
  results: z.array(
    z.object({
      index: z.number(),
      wordRuby: z.string(),
      kanji: z.array(z.object({ char: z.string(), korean: z.string(), readings: z.string() })),
      exampleRuby: z.string(),
    }),
  ),
});

const SYSTEM = `너는 일본어 선생님이다. 학습자는 한국어를 쓰는 성인이고 한자를 잘 모른다. 받은 카드의 낱말마다 한자 풀이와 읽기 표시를 만든다.

- 읽기 표시 꼴: 한자 묶음 바로 뒤에 대괄호로 히라가나 읽기를 붙인다. 예: 食[た]べる, 食堂[しょくどう], 取[と]り消[け]す, 学[がっ]校[こう].
  - 한자마다 읽기를 나눌 수 있으면 한자 하나마다 붙인다. 숙자훈 (今日[きょう] 처럼 나눌 수 없는 읽기) 은 묶음 전체에 붙인다.
  - 가나, 문장 부호, 띄어쓰기는 받은 글 그대로 둔다. 글자를 더하거나 빼거나 바꾸지 않는다.
- wordRuby: 카드의 word 에 읽기 표시를 붙인 글. 읽기는 카드의 reading 과 맞춘다. 한자가 없으면 word 그대로.
- kanji: word 에 나오는 한자마다 하나씩, 나온 차례대로. 같은 한자는 한 번만. 한자가 없으면 빈 배열.
  - char: 한자 한 글자.
  - korean: 한국 한자의 뜻과 음 (예: "먹을 식", "집 당"). 한국에서 쓰지 않는 일본 한자면 뜻만 한국어로 쓴다.
  - readings: 대표적인 음독은 가타카나, 훈독은 히라가나로 쓰고 「 / 」 로 나눈다 (예: "ショク / た(べる)").
- exampleRuby: 카드의 example 에 읽기 표시를 붙인 글. example 이 빈 문자열이면 빈 문자열.
- 받은 카드마다 결과 하나를 돌려준다. index 는 받은 카드의 index 를 그대로 쓴다.`;

// words: 일본어 낱말 항목들. 20개씩 나눠 요청한다.
// 돌려주는 값: words 와 같은 순서의 결과 배열 ({ wordRuby, kanji, exampleRuby }, 빠진 낱말은 null).
export async function makeKanjiHelp({ words, choice }) {
  const out = new Array(words.length).fill(null);
  const jobs = [];
  for (let start = 0; start < words.length; start += BATCH) {
    const cards = words.slice(start, start + BATCH).map((w, i) => ({ index: start + i, word: w.word, reading: w.reading ?? '', example: stripSpeech(w.example ?? '') }));
    const user = `<cards>\n${JSON.stringify(cards)}\n</cards>`;
    jobs.push(
      callJson({ system: SYSTEM, user, schema: KanjiSchema, effort: 'low', choice }).then(({ results }) => {
        for (const r of results) {
          if (!Number.isInteger(r.index) || r.index < start || r.index >= start + cards.length) continue;
          out[r.index] = {
            wordRuby: r.wordRuby.trim(),
            kanji: r.kanji.map((k) => ({ char: k.char.trim(), korean: k.korean.trim(), readings: k.readings.trim() })).filter((k) => k.char),
            exampleRuby: r.exampleRuby.trim(),
          };
        }
      }),
    );
  }
  await Promise.all(jobs);
  return out;
}

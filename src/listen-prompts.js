// 듣기 문장 요청: 같은 언어의 낱말 카드들을 보내고 낱말마다 그 낱말이 든 짧은 듣기 문장 둘과 한국어 뜻 (일본어는 히라가나 읽기도) 을 받는다.
import { z } from 'zod';
import { callJson } from './api.js';
import { LANGUAGE_NAMES } from './word-prompts.js';

const BATCH = 20; // 한 요청에 보내는 카드 수
export const SENTENCES_PER_WORD = 2;

const ListenSchema = z.object({
  results: z.array(z.object({ index: z.number(), sentences: z.array(z.object({ sentence: z.string(), meaning: z.string(), kana: z.string() })) })),
});

const systemPrompt = (lang) => `너는 ${LANGUAGE_NAMES[lang]} 듣기 선생님이다. 학습자는 한국어를 쓰는 성인이고 듣기가 약하다. 받은 카드의 낱말마다 듣기 연습용 문장을 ${SENTENCES_PER_WORD}개씩 만든다.

- 문장은 그 낱말을 그대로 한 번 넣은, 실제 대화나 방송에서 들을 법한 자연스러운 ${LANGUAGE_NAMES[lang]} 한 문장이다.
- 길이는 5~14낱말 (일본어·중국어는 10~25글자) 쯤으로 한다. 두 문장은 상황이 서로 다르게 한다.
- 그 낱말 말고는 쉬운 낱말을 쓴다.
- 기호, 괄호, 따옴표, 로마자 표기, 발음 표시 없이 소리 내어 읽을 글만 쓴다.
- meaning: 문장의 자연스러운 한국어 뜻 한 문장.
- kana: 일본어면 문장 전체를 히라가나로 쓴 읽기 (문장 부호는 그대로). 일본어가 아니면 빈 문자열.
- 받은 카드마다 결과 하나를 돌려준다. index 는 받은 카드의 index 를 그대로 쓴다.`;

// words: 같은 언어의 낱말 항목들. 20개씩 나눠 요청한다.
// 돌려주는 값: words 와 같은 순서의 배열 (낱말마다 [{ sentence, meaning, kana }], 빠진 낱말은 빈 배열).
export async function makeListenSentences({ lang, words, choice }) {
  const system = systemPrompt(lang);
  const out = words.map(() => []);
  const jobs = [];
  for (let start = 0; start < words.length; start += BATCH) {
    const cards = words.slice(start, start + BATCH).map((w, i) => ({ index: start + i, word: w.word, meaning: w.meaning ?? '' }));
    const user = `<cards>\n${JSON.stringify(cards)}\n</cards>`;
    jobs.push(
      callJson({ system, user, schema: ListenSchema, effort: 'low', choice }).then(({ results }) => {
        for (const r of results) {
          if (!Number.isInteger(r.index) || r.index < start || r.index >= start + cards.length) continue;
          out[r.index] = r.sentences
            .map((s) => ({ sentence: s.sentence.trim(), meaning: s.meaning.trim(), kana: lang === 'ja' ? s.kana.trim() : '' }))
            .filter((s) => s.sentence && s.meaning && !s.sentence.includes('\n'))
            .slice(0, SENTENCES_PER_WORD);
        }
      }),
    );
  }
  await Promise.all(jobs);
  return out;
}

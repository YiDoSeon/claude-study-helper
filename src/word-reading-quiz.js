// 단어 퀴즈의 「읽는 법 고르기」 문제: 일본어 한자 낱말을 보이고 히라가나 읽기 넷 중 하나를 고른다 (모델을 부르지 않는다).
// 오답은 정답 읽기를 한 군데만 바꾼 읽기 (reading-variants.js) 둘까지와 다른 낱말의 읽기로 채운다.
import { kanaOf } from './furigana.js';
import { readingVariants } from './reading-variants.js';
import { canShowReading } from './word-reading-hint.js';

const VARIANTS = 2;

const shuffle = (items) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// 이 낱말로 읽는 법 문제를 낼 수 있는지: 한자가 있고 reading 에 가나가 있다.
export const canAskReading = (word) => canShowReading(word);

// makeQuestion 과 같은 꼴의 문제. 바꾼 읽기 보기의 choiceIds 는 null 이다 (고른 낱말이 없다).
// pool 은 같은 언어의 단어장 낱말이다. 보기가 넷이 안 되면 null.
export function makeReadingQuestion(word, pool) {
  const answer = kanaOf(word.reading);
  const seen = new Set([answer]);
  const wrong = [];
  for (const v of shuffle(readingVariants(answer)).slice(0, VARIANTS)) {
    seen.add(v);
    wrong.push({ text: v, id: null });
  }
  for (const w of shuffle(pool)) {
    if (wrong.length === 3) break;
    const kana = w.id === word.id ? '' : kanaOf(w.reading);
    if (!kana || seen.has(kana)) continue;
    seen.add(kana);
    wrong.push({ text: kana, id: w.id });
  }
  if (wrong.length < 3) return null;
  const choices = shuffle([{ text: answer, id: word.id }, ...wrong]);
  return { kind: 'reading', word, choices: choices.map((c) => c.text), choiceIds: choices.map((c) => c.id), answerIndex: choices.findIndex((c) => c.id === word.id && c.text === answer) };
}

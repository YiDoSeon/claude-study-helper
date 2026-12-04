// 빈칸 문제 고르기: 낱말마다 저장된 cloze 기록 하나를 무작위로 쓰고, 기록이 없는 낱말만 모아 요청해 저장한다. 화면을 모른다.
import { defaultChoice } from './chat-choice.js';
import { makeCloze, normalizeCloze } from './word-cloze-prompts.js';
import { addStudy, studiesOf } from './word-studies.js';
import { wordsOf } from './words.js';

// 저장된 문제로 쓸 수 있는 기록 ({ sentence, answer, meaning, alsoFits }). 빈칸이 하나가 아니거나 answer 가 비면 쓰지 않는다.
// alsoFits 가 없는 예전 기록 (2026-12-04 이전) 도 쓰지 않는다. 보기에 정답이 하나 더 섞일 수 있어서, 그 낱말은 새로 요청한다.
const usable = (study) => study.kind === 'cloze' && normalizeCloze(study.result?.sentence) !== null && String(study.result?.answer ?? '').trim() !== '' && Array.isArray(study.result?.alsoFits);

// 그 낱말의 저장된 문제 중 하나 (무작위). 없으면 null.
export function storedCloze(wordId) {
  const items = studiesOf(wordId).filter(usable);
  if (!items.length) return null;
  const { sentence, answer, meaning, alsoFits } = items[Math.floor(Math.random() * items.length)].result;
  return { sentence, answer, meaning: meaning ?? '', alsoFits };
}

// 요청에 보낼 보기 후보: 그 언어의 단어장 낱말 글. 퀴즈가 보기를 같은 주제에서 먼저 뽑으므로, 문제 낱말과 주제가 같은 낱말을 앞에 둔다 (POOL_MAX 에서 잘리지 않게).
function poolFor(lang, items) {
  const topics = new Set(items.map((w) => w.topic).filter(Boolean));
  const all = wordsOf(lang);
  return [...all.filter((w) => topics.has(w.topic)), ...all.filter((w) => !topics.has(w.topic))].map((w) => w.word);
}

// words (여러 언어여도 된다) 마다 문제를 하나씩 정한다. 저장된 문제가 없는 낱말만 언어마다 한 번 요청하고 결과마다 기록한다.
// 돌려주는 값: [{ word, sentence, answer, meaning }]. words 의 순서를 지키고, 문제를 얻지 못한 낱말은 뺀다.
export async function clozeItemsFor(words) {
  const picked = new Map(words.map((w) => [w.id, storedCloze(w.id)]));
  const byLang = new Map();
  for (const w of words) if (!picked.get(w.id)) byLang.set(w.lang, [...(byLang.get(w.lang) ?? []), w]);
  const choice = defaultChoice();
  const made = await Promise.all([...byLang].map(async ([lang, items]) => ({ lang, items, results: await makeCloze({ lang, words: items, pool: poolFor(lang, items), choice }) })));
  for (const { lang, items, results } of made) {
    items.forEach((w, i) => {
      const r = results[i];
      if (!r) return;
      addStudy({ kind: 'cloze', wordIds: [w.id], lang, input: {}, result: r });
      picked.set(w.id, r);
    });
  }
  return words.filter((w) => picked.get(w.id)).map((w) => ({ word: w, ...picked.get(w.id) }));
}

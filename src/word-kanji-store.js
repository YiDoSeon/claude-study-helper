// 한자 풀이 기록 (wordStudies 의 kind 'kanji'): 요청해 저장하기, 가장 최근 기록 꺼내기, 낱말·예문의 읽기 조각 꺼내기. 화면을 모른다.
// result: { wordRuby, kanji: [{ char, korean, readings }], exampleRuby }. 읽기 조각은 표시를 뗀 글이 지금 낱말·예문과 같을 때만 쓴다 (낱말을 고친 뒤에는 쓰지 않는다).
import { defaultChoice } from './chat-choice.js';
import { hasKanji, parseRuby, plainOfRuby } from './furigana.js';
import { stripSpeech } from './speech.js';
import { makeKanjiHelp } from './word-kanji-prompts.js';
import { addStudy, studiesOf } from './word-studies.js';

export function latestKanji(wordId) {
  return studiesOf(wordId).find((s) => s.kind === 'kanji' && Array.isArray(s.result?.kanji));
}

// 한자 풀이가 쓸모 있는 낱말: 일본어이고 낱말이나 예문에 한자가 있다.
export const wantsKanji = (word) => word?.lang === 'ja' && (hasKanji(word.word) || hasKanji(stripSpeech(word.example ?? '')));

// words 중 한자 풀이를 받을 만한데 아직 기록이 없는 낱말.
export const withoutKanji = (words) => words.filter((w) => wantsKanji(w) && !latestKanji(w.id));

function segmentsIf(annotated, plain) {
  if (!annotated || !plain) return null;
  const segments = parseRuby(annotated);
  return plainOfRuby(annotated) === plain && segments.some((s) => s.rt) ? segments : null;
}

// 낱말 글의 읽기 조각 ([{ text, rt? }]). 기록이 없거나 지금 낱말과 맞지 않으면 null.
export const wordRubyOf = (word) => segmentsIf(latestKanji(word.id)?.result.wordRuby, word.word);

// 예문의 읽기 조각. 기록이 없거나 지금 예문과 맞지 않으면 null.
export const exampleRubyOf = (word) => segmentsIf(latestKanji(word.id)?.result.exampleRuby, stripSpeech(word.example ?? '').trim());

// words 의 한자 풀이를 요청하고 결과마다 기록한다. 만든 개수를 돌려준다.
export async function makeAndStoreKanji(words) {
  const targets = words.filter((w) => w.lang === 'ja');
  if (!targets.length) return 0;
  const results = await makeKanjiHelp({ words: targets, choice: defaultChoice() });
  let made = 0;
  targets.forEach((w, i) => {
    if (!results[i]) return;
    addStudy({ kind: 'kanji', wordIds: [w.id], lang: 'ja', input: {}, result: results[i] });
    made += 1;
  });
  return made;
}

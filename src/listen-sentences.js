// 듣기 문장 모으기와 저장: 낱말마다 들을 문장 (예문, 듣기 문장 기록, 빈칸 문제를 답으로 채운 문장) 과 뜻, 받아쓰기에서 맞다고 볼 글.
// 듣기 문장은 wordStudies 의 kind 'listening' 기록 ({ sentences: [{ sentence, meaning, kana }] }) 이다. 화면을 모른다.
import { defaultChoice } from './chat-choice.js';
import { stripSpeech } from './speech.js';
import { makeListenSentences } from './listen-prompts.js';
import { addStudy, studiesOf } from './word-studies.js';
import { exampleRubyOf } from './word-kanji-store.js';
import { BLANK } from './word-cloze-prompts.js';

const plainMeaning = (text) => String(text ?? '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
const kanaOfSegments = (segments) => segments.map((s) => s.rt ?? s.text).join('');

// 그 낱말의 들을 문장들: [{ text, meaning, accept, source }]. accept 는 받아쓰기에서 맞다고 볼 글들 (일본어는 히라가나 읽기도 넣는다).
// 줄바꿈이 든 글과 빈 글은 뺀다. 같은 글은 한 번만 넣는다.
export function sentencesOf(word) {
  const out = [];
  const seen = new Set();
  const add = (text, meaning, source, kana = '') => {
    const t = String(text ?? '').trim();
    if (!t || t.includes('\n') || seen.has(t)) return;
    seen.add(t);
    out.push({ text: t, meaning: plainMeaning(meaning), accept: kana && kana !== t ? [t, kana] : [t], source });
  };
  if (word.example) {
    const ruby = exampleRubyOf(word);
    add(stripSpeech(word.example), word.exampleMeaning, 'example', ruby ? kanaOfSegments(ruby) : '');
  }
  for (const s of studiesOf(word.id)) {
    if (s.kind === 'listening') for (const x of s.result?.sentences ?? []) add(x.sentence, x.meaning, 'listening', x.kana);
    else if (s.kind === 'cloze' && s.result?.sentence?.includes(BLANK) && s.result.answer) add(s.result.sentence.replace(BLANK, () => s.result.answer), s.result.meaning, 'cloze');
  }
  return out;
}

// 듣기 문장 기록이 아직 없는 낱말.
export const withoutListening = (words) => words.filter((w) => !studiesOf(w.id).some((s) => s.kind === 'listening'));

// words (여러 언어여도 된다) 의 듣기 문장을 언어마다 요청하고 결과마다 기록한다. 문장을 받은 낱말 수를 돌려준다.
export async function makeAndStoreListening(words) {
  const byLang = new Map();
  for (const w of words) byLang.set(w.lang, [...(byLang.get(w.lang) ?? []), w]);
  const choice = defaultChoice();
  const made = await Promise.all([...byLang].map(async ([lang, items]) => ({ lang, items, results: await makeListenSentences({ lang, words: items, choice }) })));
  let count = 0;
  for (const { lang, items, results } of made) {
    items.forEach((w, i) => {
      if (!results[i]?.length) return;
      addStudy({ kind: 'listening', wordIds: [w.id], lang, input: {}, result: { sentences: results[i] } });
      count += 1;
    });
  }
  return count;
}

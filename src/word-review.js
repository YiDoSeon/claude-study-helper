// 검수 결과를 낱말에 반영하는 코드 (화면을 모른다): 낱말 카드 바꾸기, 검수한 낱말에 checkedAt 적기, 이미 있는 낱말 검수.
// 요청은 word-review-prompts.js, 결과 줄 그리기는 views/word-review-row.js.
import { get, put } from './store.js';
import { reviewWords } from './word-review-prompts.js';

const FIELDS = [
  { key: 'word', label: '낱말', fixKey: 'word' },
  { key: 'reading', label: '읽는 법', fixKey: 'reading' },
  { key: 'meaning', label: '뜻', fixKey: 'meaning' },
  { key: 'example', label: '예문', fixKey: 'example' },
  { key: 'exampleMeaning', label: '예문 뜻', fixKey: 'example_meaning' },
  { key: 'confusable', label: '헷갈리는 말', fixKey: 'confusable' },
];

// 낱말 (words 항목이나 후보 값) 을 요청의 카드 모양으로.
export const toCard = (w) => ({ word: w.word ?? '', reading: w.reading ?? '', meaning: w.meaning ?? '', example: w.example ?? '', example_meaning: w.exampleMeaning ?? '', confusable: w.confusable ?? '' });

export const hasIssues = (result) => result.issues.length > 0;

// fix 를 낱말 여섯 필드 값으로. 낱말이 빈 글이면 원래 낱말을 쓴다.
export function fixFields(original, fix) {
  const out = {};
  for (const f of FIELDS) out[f.key] = String(fix[f.fixKey] ?? '').trim();
  if (!out.word) out.word = original.word;
  return out;
}

// 원래 값과 달라지는 필드: [{ label, from, to }].
export function changedFields(original, fix) {
  const next = fixFields(original, fix);
  return FIELDS.filter((f) => (original[f.key] ?? '') !== next[f.key]).map((f) => ({ label: f.label, from: original[f.key] ?? '', to: next[f.key] }));
}

export function markChecked(id, now = Date.now()) {
  const word = get('words', id);
  if (word) put('words', { ...word, checkedAt: now });
}

// 고친 값을 낱말 여섯 필드에 쓰고 checkedAt 을 적는다. 진도와 소속은 건드리지 않는다.
export function acceptFix(id, fix, now = Date.now()) {
  const word = get('words', id);
  if (word) put('words', { ...word, ...fixFields(word, fix), checkedAt: now });
}

// 이미 있는 낱말 words 를 검수한다. 문제없는 낱말은 바로 checkedAt 을 적는다.
// 돌려주는 값: [{ word, result }] (words 순서). 언어마다 나눠 요청한다.
export async function reviewStoredWords(words, choice, now = Date.now()) {
  const byLang = new Map();
  for (const w of words) byLang.set(w.lang, [...(byLang.get(w.lang) ?? []), w]);
  const done = new Map();
  for (const [lang, group] of byLang) {
    const results = await reviewWords({ lang, items: group.map(toCard), choice });
    group.forEach((w, i) => done.set(w.id, results[i]));
  }
  const rows = words.map((word) => ({ word, result: done.get(word.id) }));
  for (const { word, result } of rows) if (!hasIssues(result)) markChecked(word.id, now);
  return rows;
}

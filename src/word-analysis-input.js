// 오답 분석에 보낼 것 모으기: 기간과 언어로 오답 기록을 거르고, 낱말에 index 를 붙인다. 화면을 모르는 함수만 둔다.
import { list, get } from './store.js';
import { progressOf } from './word-progress.js';

const DAY = 86400000;
export const MIN_MISTAKES = 5; // 이 수보다 적으면 그 언어는 분석하지 않는다.
export const MAX_MISTAKES = 100; // 한 요청에 보내는 오답 기록의 최대 수.

const KIND_NAMES = { meaning: '뜻 고르기', word: '낱말 고르기', listen: '듣고 고르기', reading: '읽는 법 고르기', cloze: '빈칸 채우기', 'hear-meaning': '문장 듣고 뜻', dictation: '받아쓰기', 'listen-cloze': '듣고 빈칸' };
const md = (ms) => `${new Date(ms).getMonth() + 1}/${new Date(ms).getDate()}`;

// 그 언어 낱말의 최근 days 일 오답 기록. 지워진 낱말의 기록은 뺀다. 최근 것부터.
export function mistakesInPeriod(lang, days, now = Date.now()) {
  const from = now - days * DAY;
  return list('wordMistakes')
    .filter((m) => m.at >= from && get('words', m.wordId)?.lang === lang)
    .sort((a, b) => b.at - a.at);
}

// 요청에 보낼 것. 오답 기록이 MIN_MISTAKES 개 미만이면 count 만 채운 빈 입력이다.
// 돌려주는 값: { count: 보낸 오답 수, total: 기간의 오답 수, words, mistakes, confusions } (words 는 { index, id, word, reading, meaning, step, lapses }).
export function buildAnalysisInput(lang, days, now = Date.now()) {
  const all = mistakesInPeriod(lang, days, now);
  if (all.length < MIN_MISTAKES) return { count: 0, total: all.length, words: [], mistakes: [], confusions: [] };
  const sent = all.slice(0, MAX_MISTAKES);
  const words = [];
  const indexOf = new Map();
  const take = (id) => {
    if (indexOf.has(id)) return indexOf.get(id);
    const w = get('words', id);
    if (!w || w.lang !== lang) return -1;
    const p = progressOf(w);
    words.push({ index: words.length, id, word: w.word, reading: w.reading ?? '', meaning: w.meaning ?? '', step: p.step, lapses: p.lapses });
    indexOf.set(id, words.length - 1);
    return words.length - 1;
  };
  const mistakes = sent.map((m) => ({
    word: take(m.wordId),
    chosen: m.chosenWordId ? take(m.chosenWordId) : -1,
    kind: KIND_NAMES[m.kind] ?? String(m.kind),
    comment: typeof m.comment === 'string' ? m.comment : '',
    date: md(m.at),
  }));
  // 짝: 두 낱말 중 하나라도 이미 분석에 나왔으면 넣고, 다른 쪽 낱말도 카드에 더한다.
  const confusions = [];
  for (const c of list('confusions')) {
    const [a, b] = c.wordIds ?? [];
    if (!a || !b || !get('words', a) || !get('words', b)) continue;
    if (!indexOf.has(a) && !indexOf.has(b)) continue;
    const ia = take(a);
    const ib = take(b);
    if (ia < 0 || ib < 0) continue;
    confusions.push({ a: ia, b: ib, kind: c.kind ?? '', tip: c.tip ?? '' });
  }
  return { count: sent.length, total: all.length, words, mistakes, confusions };
}

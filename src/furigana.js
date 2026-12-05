// 일본어 읽는 법을 한자 위에 붙이기: reading 칸에서 가나만 꺼내기, 낱말을 한자 묶음과 가나로 나눠 묶음마다 읽기 맞추기,
// 「漢字[かんじ]」 꼴 글 풀기, <ruby> 노드 만들기. 글은 모두 글 노드로 넣는다 (HTML 로 넣지 않는다).
import { h } from './dom.js';

const KANJI = '㐀-䶿一-鿿豈-﫿々〆ヶ';
const KANJI_ONE = new RegExp(`[${KANJI}]`);
const PARTS = new RegExp(`[${KANJI}]+|[^${KANJI}]+`, 'g');
const KANA_ONLY = /^[぀-ヿー・\s]+$/;

export const hasKanji = (text) => KANJI_ONE.test(String(text ?? ''));

// reading 칸 「きょう (kyō)」 의 가나 부분 「きょう」. 가나만 남지 않으면 빈 글.
export function kanaOf(reading) {
  const kana = String(reading ?? '').replace(/[(（][^)）]*[)）]/g, '').trim();
  return KANA_ONLY.test(kana) ? kana : '';
}

const toHiragana = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 낱말을 [{ text, rt? }] 로 나눈다. 한자 묶음마다 읽기를 붙이고 가나 조각은 그대로 둔다 (食べる → 食[た] べる).
// 가나 조각이 읽기와 맞지 않으면 낱말 전체 위에 읽기 하나를 붙인다. 한자가 없거나 읽기가 없으면 글 그대로.
export function rubySegments(word, kana) {
  const text = String(word ?? '');
  const parts = text.match(PARTS) ?? [];
  if (!kana || !parts.some((p) => KANJI_ONE.test(p))) return [{ text }];
  const pattern = parts.map((p) => (KANJI_ONE.test(p) ? '(.+?)' : `(${escapeRe(toHiragana(p))})`)).join('');
  const m = new RegExp(`^${pattern}$`).exec(toHiragana(kana));
  if (!m) return [{ text, rt: kana }];
  return parts.map((p, i) => (KANJI_ONE.test(p) ? { text: p, rt: m[i + 1] } : { text: p }));
}

const ANNOTATED = new RegExp(`([${KANJI}]+)[\\[［]([^\\]］\\n]+)[\\]］]`, 'g');

// 「食堂[しょくどう]で 昼[ひる]ご飯[はん]」 꼴 글을 [{ text, rt? }] 로 푼다.
export function parseRuby(text) {
  const src = String(text ?? '');
  const out = [];
  let last = 0;
  for (const m of src.matchAll(ANNOTATED)) {
    if (m.index > last) out.push({ text: src.slice(last, m.index) });
    out.push({ text: m[1], rt: m[2].trim() });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ text: src.slice(last) });
  return out;
}

// 읽기 표시를 뗀 글.
export const plainOfRuby = (text) => parseRuby(text).map((s) => s.text).join('');

// 조각들을 노드로: 읽기가 있으면 <ruby>글<rt>읽기</rt></ruby>, 없으면 글.
export const rubyNodes = (segments) => segments.map((s) => (s.rt ? h('ruby', {}, s.text, h('rt', {}, s.rt)) : s.text));

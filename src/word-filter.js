// 단어 목록의 필터·검색·숨기기·정렬 (화면을 모르는 순수 함수)와 필터 값 기억.
// 칸 안의 여러 값은 하나라도 맞으면 보이고, 칸끼리는 모두 맞아야 보인다. 빈 칸은 전체다.
import { remember } from './dom.js';
import { splitTerms, textHas } from './list-search.js';
import { PERIODS, periodRange, inPeriod } from './list-filter.js';
import { batchOf } from './words.js';
import { progressOf, isNewProgress, dayStart } from './word-progress.js';
import { todayPlan } from './word-daily.js';
import { wordIdsInDeck } from './word-decks.js';

export const STEPS = [0, 1, 2, 3, 4, 5, 6]; // 6 은 step 이 6 이상
export const KNOWN_STEP = 5; // 「잘 아는 낱말 숨기기」 가 빼는 단계
export const STATUSES = [
  { value: 'due', label: '오늘 외울 차례' },
  { value: 'waiting', label: '기다리는 새 낱말' },
  { value: 'seen', label: '오늘 본 낱말' },
  { value: 'lapsed', label: '틀린 적 있음' },
  { value: 'checked', label: '검수함' },
  { value: 'unchecked', label: '검수 안 함' },
];
export const SORTS = [
  { value: 'new', label: '최근 넣은 순' },
  { value: 'step', label: '단계 낮은 순' },
  { value: 'due', label: '복습 예정일 순' },
];

export const newWordFilter = () => ({ q: '', batches: [], decks: [], period: 'all', from: '', to: '', topics: [], sources: [], steps: [], statuses: [], sort: 'new' });

const strings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : []);

// 기억해 둔 값 중 모양이 맞는 것만 쓴다.
export function loadWordFilter() {
  const saved = remember('wordsFilter') ?? {};
  const s = newWordFilter();
  if (typeof saved.q === 'string') s.q = saved.q;
  s.batches = strings(saved.batches);
  s.decks = strings(saved.decks);
  s.topics = strings(saved.topics);
  s.sources = strings(saved.sources);
  if (PERIODS.some((p) => p.value === saved.period)) s.period = saved.period;
  if (typeof saved.from === 'string') s.from = saved.from;
  if (typeof saved.to === 'string') s.to = saved.to;
  if (Array.isArray(saved.steps)) s.steps = STEPS.filter((n) => saved.steps.includes(n));
  const statusValues = STATUSES.map((x) => x.value);
  if (Array.isArray(saved.statuses)) s.statuses = statusValues.filter((v) => saved.statuses.includes(v));
  if (SORTS.some((x) => x.value === saved.sort)) s.sort = saved.sort;
  return s;
}

export const saveWordFilter = (state) => remember('wordsFilter', { ...state });
export const loadHideKnown = () => remember('wordsHideKnown') === true;
export const saveHideKnown = (on) => remember('wordsHideKnown', on);

// 정렬을 뺀 필터가 하나라도 걸려 있는지.
export function isWordFiltered(s) {
  return s.q.trim() !== '' || s.batches.length > 0 || s.decks.length > 0 || s.period !== 'all' || s.topics.length > 0 || s.sources.length > 0 || s.steps.length > 0 || s.statuses.length > 0;
}

const pad = (n) => String(n).padStart(2, '0');

// 묶음 선택지: 값마다 한 줄, 최근 묶음부터. 이름은 「12월 4일 14:05 · 주제: 음식 · 10개」.
export function batchOptions(words) {
  const map = new Map();
  for (const w of words) {
    const key = batchOf(w);
    const item = map.get(key) ?? { value: key, at: w.at, source: w.source, count: 0 };
    item.count += 1;
    item.at = Math.max(item.at, w.at);
    map.set(key, item);
  }
  return [...map.values()]
    .sort((a, b) => b.at - a.at)
    .map((b) => {
      const d = new Date(b.at);
      const when = `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      return { value: b.value, label: [when, b.source, `${b.count}개`].filter(Boolean).join(' · ') };
    });
}

// 주제 선택지. 빈 주제는 값 '' 로 「주제 없음」.
export function topicOptions(words) {
  const set = new Set(words.map((w) => w.topic ?? ''));
  return [...set].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).map((t) => ({ value: t, label: t || '주제 없음' }));
}

export function sourceOptions(words) {
  const set = new Set(words.map((w) => w.source).filter(Boolean));
  return [...set].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).map((s) => ({ value: s, label: s }));
}

function matchesSearch(w, terms) {
  const fields = [w.word, w.reading, w.meaning, w.example];
  return terms.every((t) => fields.some((f) => textHas(f, t)));
}

function matchesStatus(w, p, status, now, queueIds) {
  if (status === 'due') return queueIds.has(w.id);
  if (status === 'waiting') return isNewProgress(p) && !queueIds.has(w.id);
  if (status === 'seen') return p.seenAt !== null && dayStart(p.seenAt) === dayStart(now);
  if (status === 'checked') return Boolean(w.checkedAt);
  if (status === 'unchecked') return !w.checkedAt;
  return p.lapses > 0;
}

// words 에 필터·검색·숨기기를 적용하고 정렬해 돌려준다.
export function applyWordFilter(words, s, { hideKnown = false, now = Date.now() } = {}) {
  const terms = splitTerms(s.q);
  const range = periodRange(s, new Date(now));
  // 고른 단어장 중 하나라도 소속인 낱말 id. 단어장 칸이 비어 있으면 쓰지 않는다.
  const inDecks = s.decks.length ? new Set(s.decks.flatMap((id) => wordIdsInDeck(id))) : null;
  // 「오늘 외울 차례」 와 「기다리는 새 낱말」 은 하루 새 낱말 한도로 정해진다 (word-daily.js).
  const needPlan = s.statuses.includes('due') || s.statuses.includes('waiting');
  const queueIds = new Set(needPlan ? todayPlan(words, now).queue.map((w) => w.id) : []);
  const rows = [];
  for (const w of words) {
    const p = progressOf(w);
    if (hideKnown && p.step >= KNOWN_STEP) continue;
    if (terms.length && !matchesSearch(w, terms)) continue;
    if (s.batches.length && !s.batches.includes(batchOf(w))) continue;
    if (inDecks && !inDecks.has(w.id)) continue;
    if (!inPeriod(w.at, range)) continue;
    if (s.topics.length && !s.topics.includes(w.topic ?? '')) continue;
    if (s.sources.length && !s.sources.includes(w.source ?? '')) continue;
    if (s.steps.length && !s.steps.includes(Math.min(p.step, 6))) continue;
    if (s.statuses.length && !s.statuses.some((st) => matchesStatus(w, p, st, now, queueIds))) continue;
    rows.push({ w, p });
  }
  const byNew = (a, b) => b.w.at - a.w.at;
  if (s.sort === 'step') rows.sort((a, b) => a.p.step - b.p.step || byNew(a, b));
  else if (s.sort === 'due') rows.sort((a, b) => a.p.due - b.p.due || byNew(a, b));
  else rows.sort(byNew);
  return rows.map((r) => r.w);
}

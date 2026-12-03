// 오늘 외울 차례 계산: 하루 새 낱말 한도 설정 (동기화됨), 오늘 처음 본 새 낱말 수, 오늘 외울 낱말 목록. 화면을 모르는 함수만 둔다.
// 오늘 차례 = 새 낱말이 아닌 낱말 중 때가 된 것 + 새 낱말 중 넣은 순서대로 (한도 - 오늘 처음 본 새 낱말 수) 개.
import { list, get, put } from './store.js';
import { progressOf, isNewProgress, dayStart } from './word-progress.js';

export const MAX_NEW_LIMIT = 100;
export const DEFAULT_NEW_LIMIT = { on: true, count: 10 };

const isCount = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_NEW_LIMIT;

// 한도는 동기화되는 wordSettings 컬렉션의 항목 'newLimit' 에 둔다 (기기끼리 같은 값). 항목이 없거나 모양이 틀리면 기본값이다.
export function loadNewLimit() {
  const saved = get('wordSettings', 'newLimit');
  if (saved && typeof saved.on === 'boolean' && isCount(saved.count)) return { on: saved.on, count: saved.count };
  return { ...DEFAULT_NEW_LIMIT };
}

export function saveNewLimit(limit) {
  put('wordSettings', { id: 'newLimit', on: Boolean(limit.on), count: limit.count });
}

export const isValidNewCount = isCount;

// 오늘 (현지 날짜) 처음 본 새 낱말 수. 모든 언어의 낱말을 센다.
export function introducedToday(now = Date.now()) {
  const today = dayStart(now);
  let n = 0;
  for (const w of list('words')) {
    const at = progressOf(w).introducedAt;
    if (at !== null && dayStart(at) === today) n += 1;
  }
  return n;
}

// 새 낱말을 넣은 순서 (at 오름차순, 같으면 id) 로 줄 세운다.
const byIntroduced = (a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// words 중 오늘 외울 낱말. 때가 된 낱말 (이른 순서) 뒤에 한도 안의 새 낱말이 온다.
// 돌려주는 값: { queue, fresh (queue 안의 새 낱말), waiting (한도 때문에 기다리는 새 낱말) }
export function todayPlan(words, now = Date.now()) {
  const old = [];
  const news = [];
  for (const w of words) {
    const p = progressOf(w);
    if (isNewProgress(p)) news.push(w);
    else if (p.due <= now) old.push({ w, due: p.due });
  }
  old.sort((a, b) => a.due - b.due);
  news.sort(byIntroduced);
  const limit = loadNewLimit();
  const room = limit.on ? Math.max(0, limit.count - introducedToday(now)) : news.length;
  const fresh = news.slice(0, room);
  return { queue: [...old.map((x) => x.w), ...fresh], fresh, waiting: news.slice(room) };
}

export const todayQueue = (words, now = Date.now()) => todayPlan(words, now).queue;

// 탭 배지: 모든 언어의 오늘 외울 낱말 수.
export const todayCount = (now = Date.now()) => todayQueue(list('words'), now).length;

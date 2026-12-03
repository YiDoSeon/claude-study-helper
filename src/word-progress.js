// 낱말 진도: 간격 반복 규칙과 진도 읽기·쓰기 (store 의 wordProgress 컬렉션, id 는 낱말 id). 화면을 모르는 함수만 둔다.
// 진도 항목: { id, step, due, lapses, seenAt, introducedAt }. step 은 외운 단계, due 는 다시 볼 시각 (ms), seenAt 은 마지막으로 본 시각,
// introducedAt 은 새 낱말을 처음 본 시각 (하루 새 낱말 한도가 센다. 저장 때 이전 진도가 새 낱말 (isNewProgress) 이면 그때 적고, 있으면 그대로 둔다).
//   seenAt 만 보면 안 된다: 1단계 전에 넣어 이미 외운 옛 낱말도 seenAt 이 null 이라, 복습할 때 오늘 새 낱말로 세진다.
// 진도 항목이 없는 낱말은 옛 words 항목의 step·due 를 읽는다. 옛 항목을 고쳐 쓰지 않는다 (words 의 updatedAt 이 바뀌면 다른 기기 변경을 덮는다).
import { get, put, list } from './store.js';
import { wordsOf } from './words.js';

const DAY = 86400000;
// step 에 오르면 다음에 볼 때까지의 날 수. 6단계부터는 60일.
const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30, 60];

// 낱말의 진도 { step, due, lapses, seenAt, introducedAt }. 쓰지 않고 읽기만 한다.
export function progressOf(word) {
  const saved = get('wordProgress', word.id);
  if (saved) return { step: saved.step ?? 0, due: saved.due ?? word.at, lapses: saved.lapses ?? 0, seenAt: saved.seenAt ?? null, introducedAt: saved.introducedAt ?? null };
  return { step: word.step ?? 0, due: word.due ?? word.at, lapses: 0, seenAt: null, introducedAt: null };
}

// 새 낱말: 한 번도 본 적 없고 틀린 적도 없는 0단계 낱말.
export const isNewProgress = (p) => p.step === 0 && p.lapses === 0 && p.seenAt === null;
export const isNewWord = (word) => isNewProgress(progressOf(word));

function save(word, progress) {
  const prev = progressOf(word);
  const introducedAt = prev.introducedAt ?? (isNewProgress(prev) ? (progress.seenAt ?? Date.now()) : null);
  const next = { ...progress, introducedAt };
  put('wordProgress', { id: word.id, ...next });
  return next;
}

// 다시 볼 때가 된 낱말. 다시 볼 시각이 이른 순서다.
export function dueWords(lang, now = Date.now()) {
  return wordsOf(lang)
    .map((w) => ({ w, due: progressOf(w).due }))
    .filter((x) => x.due <= now)
    .sort((a, b) => a.due - b.due)
    .map((x) => x.w);
}

export function dueCount(now = Date.now()) {
  return list('words').filter((w) => progressOf(w).due <= now).length;
}

// 「알았어요」: 다시 볼 때가 되었으면 한 단계 올린다. 때가 되기 전에 미리 본 것이면 단계는 그대로 두고 본 시각만 쓴다 (복습 개념과 같은 규칙).
export function markKnown(word, now = Date.now()) {
  const p = progressOf(word);
  if (p.due > now) return save(word, { ...p, seenAt: now });
  const step = p.step + 1;
  const days = INTERVAL_DAYS[Math.min(step, INTERVAL_DAYS.length - 1)];
  return save(word, { ...p, step, due: now + days * DAY, seenAt: now });
}

// 「몰랐어요」: 처음 단계로 돌리고 바로 다시 볼 차례로 둔다. 틀린 횟수를 올린다.
export function markForgot(word, now = Date.now()) {
  const p = progressOf(word);
  return save(word, { step: 0, due: now, lapses: p.lapses + 1, seenAt: now });
}

// 퀴즈에서 틀림: 한 단계만 내리고 (0단계에서는 0) 바로 다시 볼 차례로 둔다. 틀린 횟수를 올린다.
export function markQuizWrong(word, now = Date.now()) {
  const p = progressOf(word);
  return save(word, { ...p, step: Math.max(0, p.step - 1), due: now, lapses: p.lapses + 1, seenAt: now });
}

// 퀴즈에서 때가 되기 전에 맞힘: 본 시각만 쓴다. 단계는 오르지 않는다.
export function markSeen(word, now = Date.now()) {
  return save(word, { ...progressOf(word), seenAt: now });
}

// 기기 현지 날짜의 0시 (ms).
export function dayStart(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

// words 중 다시 볼 때가 된 낱말. 다시 볼 시각이 이른 순서다.
export function dueAmong(words, now = Date.now()) {
  return words
    .map((w) => ({ w, due: progressOf(w).due }))
    .filter((x) => x.due <= now)
    .sort((a, b) => a.due - b.due)
    .map((x) => x.w);
}

// 오늘 외울 차례인 낱말 (새 낱말은 뺀다) 을 due 의 기기 현지 날짜로 나눈다. [{ day (그 날 0시, ms), words }] 이고 오래된 날짜가 먼저다.
export function dueByDay(words, now = Date.now()) {
  const groups = new Map();
  for (const w of dueAmong(words, now)) {
    if (isNewWord(w)) continue;
    const day = dayStart(progressOf(w).due);
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(w);
  }
  return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([day, list]) => ({ day, words: list }));
}

// 오늘 (현지 날짜) 본 낱말. seenAt 이 이른 순서다.
export function seenToday(words, now = Date.now()) {
  const today = dayStart(now);
  return words
    .map((w) => ({ w, seenAt: progressOf(w).seenAt }))
    .filter((x) => x.seenAt !== null && dayStart(x.seenAt) === today)
    .sort((a, b) => a.seenAt - b.seenAt)
    .map((x) => x.w);
}

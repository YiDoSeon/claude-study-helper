// 낱말 진도: 간격 반복 규칙과 진도 읽기·쓰기 (store 의 wordProgress 컬렉션, id 는 낱말 id). 화면을 모르는 함수만 둔다.
// 진도 항목: { id, step, due, lapses, seenAt }. step 은 외운 단계, due 는 다시 볼 시각 (ms), seenAt 은 마지막으로 본 시각.
// 진도 항목이 없는 낱말은 옛 words 항목의 step·due 를 읽는다. 옛 항목을 고쳐 쓰지 않는다 (words 의 updatedAt 이 바뀌면 다른 기기 변경을 덮는다).
import { get, put, list } from './store.js';
import { wordsOf } from './words.js';

const DAY = 86400000;
// step 에 오르면 다음에 볼 때까지의 날 수. 6단계부터는 60일.
const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30, 60];

// 낱말의 진도 { step, due, lapses, seenAt }. 쓰지 않고 읽기만 한다.
export function progressOf(word) {
  const saved = get('wordProgress', word.id);
  if (saved) return { step: saved.step ?? 0, due: saved.due ?? word.at, lapses: saved.lapses ?? 0, seenAt: saved.seenAt ?? null };
  return { step: word.step ?? 0, due: word.due ?? word.at, lapses: 0, seenAt: null };
}

function save(word, progress) {
  put('wordProgress', { id: word.id, ...progress });
  return progress;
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

// 「몰랐어요」, 퀴즈에서 틀림: 처음 단계로 돌리고 바로 다시 볼 차례로 둔다. 틀린 횟수를 올린다.
export function markForgot(word, now = Date.now()) {
  const p = progressOf(word);
  return save(word, { step: 0, due: now, lapses: p.lapses + 1, seenAt: now });
}

// 퀴즈에서 맞힘: 본 시각만 쓴다. 단계는 오르지 않는다.
export function markSeen(word, now = Date.now()) {
  return save(word, { ...progressOf(word), seenAt: now });
}

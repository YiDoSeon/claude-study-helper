// 가나 글자별 진도: store 의 kanaProgress 컬렉션 (동기화된다). 항목: { id ('h:あ' 꼴), right, wrong, streak, seenAt }.
// streak 는 이어서 맞힌 수다. 틀리면 0 이 된다. 화면을 모른다.
import { get, put } from './store.js';

export const KNOWN_STREAK = 3; // 이만큼 이어서 맞히면 익힌 글자로 본다

export function kanaStat(id) {
  const saved = get('kanaProgress', id);
  return { right: saved?.right ?? 0, wrong: saved?.wrong ?? 0, streak: saved?.streak ?? 0, seenAt: saved?.seenAt ?? null };
}

export function recordKana(id, ok, now = Date.now()) {
  const s = kanaStat(id);
  return put('kanaProgress', { id, right: s.right + (ok ? 1 : 0), wrong: s.wrong + (ok ? 0 : 1), streak: ok ? s.streak + 1 : 0, seenAt: now });
}

// 'new' (안 봄), 'weak' (마지막에 틀림), 'known' (KNOWN_STREAK 번 이어서 맞힘), 'learning' (그 밖).
export function kanaLevel(id) {
  const s = kanaStat(id);
  if (s.seenAt === null) return 'new';
  if (s.streak >= KNOWN_STREAK) return 'known';
  if (s.streak === 0) return 'weak';
  return 'learning';
}

// 먼저 낼 차례: 약한 글자, 안 본 글자, 익히는 중인 글자, 익힌 글자 순. 같은 무리 안에서는 틀린 수가 많고 오래전에 본 글자가 먼저다.
const ORDER = { weak: 0, new: 1, learning: 2, known: 3 };
export function kanaPriority(a, b) {
  const la = kanaLevel(a.id);
  const lb = kanaLevel(b.id);
  if (la !== lb) return ORDER[la] - ORDER[lb];
  const sa = kanaStat(a.id);
  const sb = kanaStat(b.id);
  return sb.wrong - sa.wrong || (sa.seenAt ?? 0) - (sb.seenAt ?? 0);
}

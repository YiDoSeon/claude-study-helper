// 헷갈림 짝 등록부: store 의 confusions 컬렉션. 화면을 모르는 함수만 둔다.
// 항목: { id, wordIds: [a, b] (정렬), kind, tip, at }. kind 는 「뜻」 등 헷갈린 종류, tip 은 한 줄 구별법.
// 같은 쌍은 항목 하나로 유지한다: 다시 등록하면 그 항목의 kind·tip·at 을 고쳐 쓴다 (at 이 늦어져 조건 단어장이 다시 맞춘다).
import { list, get, put, remove, newId } from './store.js';

const sortedPair = (wordIds) => [...wordIds].sort();
const samePair = (item, pair) => item.wordIds?.length === 2 && item.wordIds[0] === pair[0] && item.wordIds[1] === pair[1];

export function addConfusion({ wordIds, kind, tip }, now = Date.now()) {
  const pair = sortedPair(wordIds);
  const found = list('confusions').find((c) => samePair(c, pair));
  return put('confusions', { ...(found ?? { id: newId() }), wordIds: pair, kind, tip, at: now });
}

// 그 낱말이 든 등록 항목들.
export function confusionsOf(wordId) {
  return list('confusions').filter((c) => c.wordIds?.includes(wordId));
}

// 등록된 짝 낱말 id. 지워진 낱말은 뺀다.
export function partnersOf(wordId) {
  const out = new Set();
  for (const c of confusionsOf(wordId)) {
    const other = c.wordIds.find((id) => id !== wordId);
    if (other && get('words', other)) out.add(other);
  }
  return [...out];
}

// 두 낱말 사이의 등록 항목. 없으면 undefined.
export function confusionBetween(a, b) {
  const pair = sortedPair([a, b]);
  return list('confusions').find((c) => samePair(c, pair));
}

export function removeConfusion(id) {
  remove('confusions', id);
}

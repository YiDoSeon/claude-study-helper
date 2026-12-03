// 퀴즈 오답 기록: store 의 wordMistakes 컬렉션. 화면을 모르는 함수만 둔다.
// 항목: { id, wordId, kind, chosenWordId, comment, at }. kind 는 퀴즈 종류 (meaning, word, listen), chosenWordId 는 고른 오답 보기의 낱말 id.
import { list, get, put, newId } from './store.js';

export function recordMistake({ wordId, kind, chosenWordId }, now = Date.now()) {
  return put('wordMistakes', { id: newId(), wordId, kind, chosenWordId: chosenWordId ?? null, comment: '', at: now });
}

export function setMistakeComment(id, comment) {
  const item = get('wordMistakes', id);
  if (!item) return undefined;
  return put('wordMistakes', { ...item, comment });
}

// 그 낱말의 오답 기록. 최근 것부터.
export function mistakesOf(wordId) {
  return list('wordMistakes')
    .filter((m) => m.wordId === wordId)
    .sort((a, b) => b.at - a.at);
}

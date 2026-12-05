// 퀴즈 오답 기록: store 의 wordMistakes 컬렉션. 화면을 모르는 함수만 둔다.
// 항목: { id, wordId, kind, chosenWordId, comment, at, commentedAt? }. commentedAt 은 메모를 쓴 시각. kind 는 퀴즈 종류 (meaning, word, listen, reading, cloze, 듣기 훈련의 hear-meaning·dictation·listen-cloze), chosenWordId 는 고른 오답 보기의 낱말 id (읽는 법 고르기에서 바꾼 읽기를 고르면 null).
import { list, get, put, newId } from './store.js';

export function recordMistake({ wordId, kind, chosenWordId }, now = Date.now()) {
  return put('wordMistakes', { id: newId(), wordId, kind, chosenWordId: chosenWordId ?? null, comment: '', at: now });
}

// 메모를 쓴 시각 commentedAt 도 함께 적는다 (조건 「메모를 남긴 낱말」 이 뺀 시각과 견준다).
export function setMistakeComment(id, comment, now = Date.now()) {
  const item = get('wordMistakes', id);
  if (!item) return undefined;
  return put('wordMistakes', { ...item, comment, commentedAt: now });
}

// 그 낱말의 오답 기록. 최근 것부터.
export function mistakesOf(wordId) {
  return list('wordMistakes')
    .filter((m) => m.wordId === wordId)
    .sort((a, b) => b.at - a.at);
}

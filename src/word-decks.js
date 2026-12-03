// 단어장 (낱말 묶음) 과 소속: store 의 decks, deckWords 컬렉션. 화면을 모르는 함수만 둔다.
// decks: { id, name, kind, at }, kind 는 'manual' 또는 'rule'. 조건 단어장은 rule: { type: 'mistakes', days, count } , { type: 'commented' }, { type: 'confused' } 중 하나를 더 가진다 (판정은 word-rule-decks.js).
// deckWords: { id, deckId, wordId, at, excludedAt? }. excludedAt 은 조건 단어장에서 사용자가 뺀 시각이고, 있으면 (null 이 아니면) 소속으로 치지 않는다.
// deckWords 의 id 는 항상 newId() 다. 정해진 id 를 쓰면 한 번 뺀 쌍은 삭제 표시가 이겨 다시 넣을 수 없다.
// 같은 (deckId, wordId) 쌍이 여러 항목이어도 읽을 때 하나로 친다 (두 기기가 따로 넣은 경우).
import { list, put, remove, get, newId } from './store.js';

export function listDecks() {
  return list('decks').sort((a, b) => a.at - b.at);
}

export function createDeck(name, now = Date.now()) {
  return put('decks', { id: newId(), name: name.trim(), kind: 'manual', at: now });
}

// 조건 단어장. rule 은 { type: 'mistakes', days, count }, { type: 'commented' }, { type: 'confused' } 중 하나.
export function createRuleDeck(name, rule, now = Date.now()) {
  return put('decks', { id: newId(), name: name.trim(), kind: 'rule', rule: { ...rule }, at: now });
}

export function renameDeck(id, name) {
  const deck = get('decks', id);
  if (!deck) return undefined;
  return put('decks', { ...deck, name: name.trim() });
}

// 단어장과 그 소속을 지운다. 낱말은 남긴다.
export function removeDeck(id) {
  for (const item of list('deckWords')) {
    if (item.deckId === id) remove('deckWords', item.id);
  }
  remove('decks', id);
}

// 이미 들어 있는 낱말은 건너뛰고 새로 넣은 개수를 돌려준다.
export function addToDeck(deckId, wordIds, now = Date.now()) {
  const have = new Set(wordIdsInDeck(deckId));
  let added = 0;
  for (const wordId of wordIds) {
    if (have.has(wordId)) continue;
    have.add(wordId);
    put('deckWords', { id: newId(), deckId, wordId, at: now });
    added += 1;
  }
  return added;
}

// 그 쌍의 항목을 모두 지운다.
export function removeFromDeck(deckId, wordIds) {
  const ids = new Set(wordIds);
  for (const item of list('deckWords')) {
    if (item.deckId === deckId && ids.has(item.wordId)) remove('deckWords', item.id);
  }
}

// 조건 단어장에서 빼기: 지우지 않고 그 쌍의 항목 모두에 excludedAt 을 적는다 (그 뒤의 기록만으로 다시 조건에 맞으면 다시 들어온다).
export function excludeFromDeck(deckId, wordIds, now = Date.now()) {
  const ids = new Set(wordIds);
  for (const item of list('deckWords')) {
    if (item.deckId === deckId && ids.has(item.wordId) && item.excludedAt == null) put('deckWords', { ...item, excludedAt: now });
  }
}

// 그 쌍의 항목 (excludedAt 이 있는 것도 포함).
export function deckWordItems(deckId, wordId) {
  return list('deckWords').filter((x) => x.deckId === deckId && x.wordId === wordId);
}

// 단어장에 든 낱말 id. 중복 쌍은 하나, 지워진 낱말과 excludedAt 이 있는 항목은 뺀다.
export function wordIdsInDeck(deckId) {
  const out = new Set();
  for (const item of list('deckWords')) {
    if (item.deckId === deckId && item.excludedAt == null && get('words', item.wordId)) out.add(item.wordId);
  }
  return [...out];
}

// 그 낱말이 든 단어장 id. 지워진 단어장과 excludedAt 이 있는 항목은 뺀다.
export function decksOfWord(wordId) {
  const out = new Set();
  for (const item of list('deckWords')) {
    if (item.wordId === wordId && item.excludedAt == null && get('decks', item.deckId)) out.add(item.deckId);
  }
  return [...out];
}

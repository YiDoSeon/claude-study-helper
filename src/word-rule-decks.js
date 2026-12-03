// 조건 단어장: 조건 판정, 조건에 맞는 낱말 넣기 (syncRuleDecks), 조건 벗어남 계산. 화면을 모르는 함수만 둔다.
// 조건: { type: 'mistakes', days, count } = 최근 days 일에 count 번 이상 틀린 낱말.
// { type: 'commented' } = 메모 (comment) 가 빈 글이 아닌 오답 기록이 있는 낱말.
// { type: 'confused' } = 그 낱말이 든 confusions (헷갈림 짝 등록) 항목이 있는 낱말.
// 그 쌍에 excludedAt (사용자가 뺀 시각) 이 있으면 그 뒤에 메모를 쓴 (commentedAt, 없으면 오답 시각 at) 기록, 그 뒤에 등록한 (confusions.at) 짝만 센다.
import { list, put, newId } from './store.js';
import { listDecks, deckWordItems, wordIdsInDeck } from './word-decks.js';

const DAY = 86400000;

export const ruleSentence = (rule) => {
  if (rule.type === 'commented') return '메모를 남긴 낱말';
  if (rule.type === 'confused') return '헷갈림 짝이 있는 낱말';
  return `최근 ${rule.days}일에 ${rule.count}번 이상 틀린 낱말`;
};

// wordId 별로 모은 오답 기록.
function mistakesByWord() {
  const map = new Map();
  for (const m of list('wordMistakes')) {
    if (!map.has(m.wordId)) map.set(m.wordId, []);
    map.get(m.wordId).push(m);
  }
  return map;
}

// 그 쌍에서 가장 늦은 excludedAt. 없으면 null.
function excludedAtOf(items) {
  let latest = null;
  for (const x of items) if (x.excludedAt != null && (latest === null || x.excludedAt > latest)) latest = x.excludedAt;
  return latest;
}

// wordId 별로 그 낱말이 든 confusions 항목 중 가장 늦은 at.
function confusedAtByWord() {
  const map = new Map();
  for (const c of list('confusions')) {
    for (const id of c.wordIds ?? []) if (!map.has(id) || c.at > map.get(id)) map.set(id, c.at);
  }
  return map;
}

// confusedAt 은 그 낱말이 든 confusions 항목 중 가장 늦은 at (없으면 null/undefined).
function matches(mistakes, rule, excludedAt, now, confusedAt = null) {
  if (rule.type === 'confused') return confusedAt != null && (excludedAt === null || confusedAt > excludedAt);
  if (rule.type === 'commented') return (mistakes ?? []).some((m) => typeof m.comment === 'string' && m.comment.trim() !== '' && (excludedAt === null || (m.commentedAt ?? m.at) > excludedAt));
  const from = now - rule.days * DAY;
  let n = 0;
  for (const m of mistakes ?? []) {
    if (m.at >= from && (excludedAt === null || m.at > excludedAt)) n += 1;
  }
  return n >= rule.count;
}

// 낱말이 그 조건 단어장의 조건에 지금 맞는지.
export function matchesRule(deck, wordId, now = Date.now()) {
  const mine = list('wordMistakes').filter((m) => m.wordId === wordId);
  return matches(mine, deck.rule, excludedAtOf(deckWordItems(deck.id, wordId)), now, confusedAtByWord().get(wordId));
}

// 조건에 맞는데 소속이 아닌 낱말을 모든 조건 단어장에 넣는다. 바꿀 것이 없으면 아무것도 쓰지 않는다.
// 뺀 적 있는 쌍은 새 항목을 만들지 않고 그 항목들의 excludedAt 을 null 로 되돌린다.
// put 마다 store 변경 → renderWordsView → syncRuleDecks 가 동기적으로 다시 불린다. 겹쳐 불리면 바깥 호출의
// 소속 목록이 낡아 같은 쌍을 또 넣으므로, 실행 중에 불린 호출은 바로 돌아간다.
let syncing = false;
export function syncRuleDecks(now = Date.now()) {
  if (syncing) return;
  syncing = true;
  try {
    syncAll(now);
  } finally {
    syncing = false;
  }
}

function syncAll(now) {
  const decks = listDecks().filter((d) => d.kind === 'rule' && d.rule);
  if (!decks.length) return;
  const byWord = mistakesByWord();
  const confusedAt = confusedAtByWord();
  const words = list('words');
  for (const deck of decks) {
    const member = new Set(wordIdsInDeck(deck.id));
    const items = new Map();
    for (const x of list('deckWords')) {
      if (x.deckId !== deck.id) continue;
      if (!items.has(x.wordId)) items.set(x.wordId, []);
      items.get(x.wordId).push(x);
    }
    for (const w of words) {
      if (member.has(w.id)) continue;
      const mine = items.get(w.id) ?? [];
      if (!matches(byWord.get(w.id), deck.rule, excludedAtOf(mine), now, confusedAt.get(w.id))) continue;
      const excluded = mine.filter((x) => x.excludedAt != null);
      if (excluded.length) for (const x of excluded) put('deckWords', { ...x, excludedAt: null });
      else put('deckWords', { id: newId(), deckId: deck.id, wordId: w.id, at: now });
    }
  }
}

// 조건 단어장에 들어 있는데 지금 조건에 맞지 않는 낱말 id. 저장하지 않고 그릴 때 계산한다.
export function outOfRuleIds(deck, now = Date.now()) {
  const byWord = mistakesByWord();
  const confusedAt = confusedAtByWord();
  return wordIdsInDeck(deck.id).filter((id) => !matches(byWord.get(id), deck.rule, excludedAtOf(deckWordItems(deck.id, id)), now, confusedAt.get(id)));
}

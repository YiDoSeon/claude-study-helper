// 단어장: 외국어 낱말 카드 (store 의 words 컬렉션) 와 간격 반복 규칙. 화면을 모르는 함수만 둔다.
// 낱말 항목: { id, lang, word, reading, meaning, example, exampleMeaning, topic, source, at, step, due }
//   source: 넣은 곳 ('주제: 음식' 같은 짧은 글). step 은 외운 단계, due 는 다시 볼 시각 (ms).
import { list, put, newId } from './store.js';

const DAY = 86400000;
// step 에 오르면 다음에 볼 때까지의 날 수. 6단계부터는 60일.
const INTERVAL_DAYS = [0, 1, 3, 7, 14, 30, 60];

// 같은 낱말인지 가릴 때 쓰는 글. 공백과 대소문자를 무시한다.
const norm = (text) => String(text ?? '').replace(/\s+/g, '').toLowerCase();

export function wordsOf(lang) {
  return list('words').filter((w) => w.lang === lang);
}

// 다시 볼 때가 된 낱말. 다시 볼 시각이 이른 순서다.
export function dueWords(lang, now = Date.now()) {
  return wordsOf(lang)
    .filter((w) => w.due <= now)
    .sort((a, b) => a.due - b.due);
}

export function dueCount(now = Date.now()) {
  return list('words').filter((w) => w.due <= now).length;
}

// items ({ word, reading, meaning, example, example_meaning }) 를 넣는다. 이미 있는 낱말은 건너뛴다.
// 새 낱말은 바로 외울 차례다. 돌려주는 값: { added: 넣은 항목, skipped: 건너뛴 개수 }
export function addWords(lang, items, { topic = '', source = '' } = {}, now = Date.now()) {
  const known = new Set(wordsOf(lang).map((w) => norm(w.word)));
  const added = [];
  let skipped = 0;
  for (const item of items) {
    const key = norm(item.word);
    if (!key || known.has(key)) {
      skipped += 1;
      continue;
    }
    known.add(key);
    added.push(
      put('words', {
        id: newId(),
        lang,
        word: item.word.trim(),
        reading: item.reading ?? '',
        meaning: item.meaning ?? '',
        example: item.example ?? '',
        exampleMeaning: item.example_meaning ?? item.exampleMeaning ?? '',
        topic,
        source,
        at: now,
        step: 0,
        due: now,
      }),
    );
  }
  return { added, skipped };
}

// 「알았어요」: 다시 볼 때가 되었으면 한 단계 올린다. 때가 되기 전에 미리 본 것이면 그대로 둔다 (복습 개념과 같은 규칙).
export function markKnown(word, now = Date.now()) {
  if (word.due > now) return word;
  const step = word.step + 1;
  const days = INTERVAL_DAYS[Math.min(step, INTERVAL_DAYS.length - 1)];
  return put('words', { ...word, step, due: now + days * DAY });
}

// 「몰랐어요」, 퀴즈에서 틀림: 처음 단계로 돌리고 바로 다시 볼 차례로 둔다.
export function markForgot(word, now = Date.now()) {
  return put('words', { ...word, step: 0, due: now });
}

// 이미 있는 낱말 글 (모델에게 겹치지 않게 알려 줄 때). 최근에 넣은 것부터 limit 개.
export function knownWordTexts(lang, limit = 200) {
  return wordsOf(lang)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
    .map((w) => w.word);
}

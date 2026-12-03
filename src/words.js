// 단어장: 외국어 낱말 내용 (store 의 words 컬렉션) 과 넣기·지우기. 진도는 word-progress.js, 단어장 소속은 word-decks.js. 화면을 모르는 함수만 둔다.
// 낱말 항목: { id, lang, word, reading, meaning, example, exampleMeaning, topic, source, at, batchId }
//   source: 넣은 곳 ('주제: 음식' 같은 짧은 글). batchId: addWords 한 번에 넣은 낱말이 나눠 갖는 값.
//   옛 항목에는 batchId, step, due 가 없을 수 있다 (batchOf, progressOf 가 대신한다).
import { list, put, remove, newId } from './store.js';

// 같은 낱말인지 가릴 때 쓰는 글. 공백과 대소문자를 무시한다.
const norm = (text) => String(text ?? '').replace(/\s+/g, '').toLowerCase();

export function wordsOf(lang) {
  return list('words').filter((w) => w.lang === lang);
}

// 같이 넣은 묶음 값. batchId 가 없는 옛 낱말은 같은 시각·같은 출처면 한 묶음으로 친다.
export function batchOf(word) {
  return word.batchId ?? `legacy:${word.at}:${word.source}`;
}

// items ({ word, reading, meaning, example, example_meaning }) 를 넣는다. 이미 있는 낱말은 건너뛴다.
// 진도 항목을 만들지 않으므로 새 낱말은 0단계, due = at 으로 읽혀 바로 외울 차례다 (word-progress.js 의 progressOf).
// 돌려주는 값: { added: 넣은 항목, skipped: 건너뛴 개수 }
export function addWords(lang, items, { topic = '', source = '' } = {}, now = Date.now()) {
  const known = new Set(wordsOf(lang).map((w) => norm(w.word)));
  const batchId = newId();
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
        batchId,
      }),
    );
  }
  return { added, skipped };
}

// 낱말과 그 낱말의 진도, 단어장 소속을 지운다. 오답 기록은 남긴다.
export function deleteWord(id) {
  remove('words', id);
  remove('wordProgress', id);
  for (const item of list('deckWords')) {
    if (item.wordId === id) remove('deckWords', item.id);
  }
}

// 이미 있는 낱말 글 (모델에게 겹치지 않게 알려 줄 때). 최근에 넣은 것부터 limit 개.
export function knownWordTexts(lang, limit = 200) {
  return wordsOf(lang)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
    .map((w) => w.word);
}

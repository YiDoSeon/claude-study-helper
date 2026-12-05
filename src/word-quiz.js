// 「단어」 화면의 단어 퀴즈: 단어장 낱말로 뜻 고르기, 낱말 고르기, 듣고 고르기를 앱이 직접 낸다 (API 를 부르지 않는다).
// 때가 된 낱말을 맞히면 카드의 「알았어요」 처럼 한 단계 오르고, 때가 되기 전에 맞히면 본 시각만 쓴다.
// 틀리면 한 단계만 내리고 바로 다시 볼 차례로 둔다 (word-progress.js 의 markQuizWrong). 틀린 뒤에는 메모 칸을 보여 준다.
import { h } from './dom.js';
import { list } from './store.js';
import { canSpeak, speak, speakButton } from './speech.js';
import { markKnown, markQuizWrong, markSeen, progressOf } from './word-progress.js';
import { wordsOf } from './words.js';
import { recordMistake } from './word-mistakes.js';
import { decksOfWord, wordIdsInDeck } from './word-decks.js';
import { partnersOf } from './word-confusions.js';
import { createMistakeNote } from './views/word-mistake-note.js';
import { createKeyMap } from './session-keys.js';
import { canAskReading, makeReadingQuestion } from './word-reading-quiz.js';
import { readingHint, wordTextEl } from './word-reading-hint.js';
import { kanjiList } from './views/word-kanji-view.js';

export const QUIZ_SIZE = 10;
export const MIN_WORDS = 4;

const shuffle = (items) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// 이 낱말과 헷갈린 낱말 id: 이 낱말의 오답 기록에서 고른 답, 다른 낱말의 오답 기록에서 이 낱말을 고른 그 낱말.
function confusedIds(word) {
  const ids = new Set();
  for (const m of list('wordMistakes')) {
    if (m.wordId === word.id && m.chosenWordId) ids.add(m.chosenWordId);
    else if (m.chosenWordId === word.id) ids.add(m.wordId);
  }
  return ids;
}

function orderedOthers(word, candidates) {
  const partners = new Set(partnersOf(word.id));
  const confused = confusedIds(word);
  const mates = new Set(decksOfWord(word.id).flatMap((id) => wordIdsInDeck(id)));
  const groups = [[], [], [], [], []];
  for (const w of candidates) {
    if (partners.has(w.id)) groups[0].push(w);
    else if (confused.has(w.id)) groups[1].push(w);
    else if (word.topic && w.topic === word.topic) groups[2].push(w);
    else if (mates.has(w.id)) groups[3].push(w);
    else groups[4].push(w);
  }
  return groups.flatMap(shuffle);
}

// 문제 하나: kind 는 meaning (낱말 → 뜻), word (뜻 → 낱말), listen (소리 → 낱말). 읽는 법 고르기 (reading) 는 word-reading-quiz.js 가 만든다.
// 보기는 정답과 다른 낱말 셋이다. 보기 글이 같은 낱말은 빼서 정답이 둘이 되지 않게 한다.
// pool 의 낱말 중 (가) 등록된 헷갈림 짝, (나) 오답 기록의 헷갈린 짝, (다) 같은 주제, (라) 같은 단어장, (마) 나머지 순서로 먼저 뽑는다. 무리 안에서는 섞는다.
export function makeQuestion(word, pool, kind) {
  const label = (w) => (kind === 'meaning' ? w.meaning : w.word);
  const others = orderedOthers(word, pool.filter((w) => w.id !== word.id && label(w) !== label(word)));
  const seen = new Set([label(word)]);
  const wrong = [];
  for (const w of others) {
    if (seen.has(label(w))) continue;
    seen.add(label(w));
    wrong.push(w);
    if (wrong.length === 3) break;
  }
  const choices = shuffle([word, ...wrong]);
  return { kind, word, choices: choices.map(label), choiceIds: choices.map((w) => w.id), choiceWords: choices, answerIndex: choices.indexOf(word) };
}

// 문제로 낼 수 있는 낱말: 같은 언어의 낱말이 단어장에 MIN_WORDS 개 이상 있는 것.
export function quizableWords(words) {
  const sizes = new Map();
  return words.filter((w) => {
    if (!sizes.has(w.lang)) sizes.set(w.lang, wordsOf(w.lang).length);
    return sizes.get(w.lang) >= MIN_WORDS;
  });
}

// 이번 퀴즈의 문제들. words 는 문제로 낼 낱말의 범위, 보기는 그 낱말과 같은 언어의 단어장 전체에서 뽑는다.
// 다시 볼 때가 된 낱말과 단계가 낮은 낱말을 먼저 낸다.
export function buildQuiz(words, now = Date.now()) {
  const pool = quizableWords(words);
  const prog = new Map(pool.map((w) => [w.id, progressOf(w)]));
  const order = [...pool].sort((a, b) => Number(prog.get(b.id).due <= now) - Number(prog.get(a.id).due <= now) || prog.get(a.id).step - prog.get(b.id).step);
  const picked = shuffle(order.slice(0, QUIZ_SIZE));
  // 국어 낱말은 듣고 고르기를 내지 않는다 (듣고 보면 답이 그대로 쓰여 있는 셈이라서).
  // 일본어 한자 낱말은 읽는 법 고르기도 낸다. 보기가 모자라면 뜻 고르기로 낸다.
  const kindsOf = (w) => [...(canSpeak() && w.lang !== 'ko' ? ['meaning', 'word', 'listen'] : ['meaning', 'word']), ...(canAskReading(w) ? ['reading'] : [])];
  return picked.map((w, i) => {
    const kinds = kindsOf(w);
    const kind = kinds[i % kinds.length];
    return (kind === 'reading' && makeReadingQuestion(w, wordsOf(w.lang))) || makeQuestion(w, wordsOf(w.lang), kind === 'reading' ? 'meaning' : kind);
  });
}

const PROMPTS = {
  meaning: '이 낱말의 뜻은?',
  word: '이 뜻의 낱말은?',
  listen: '들리는 낱말은?',
  reading: '이 낱말의 읽는 법은?',
};

// 답한 뒤의 진도와 오답 기록 (빈칸 퀴즈도 같이 쓴다). 맞히면 때가 된 낱말은 한 단계 오르고 아니면 본 시각만 쓴다.
// 틀리면 한 단계 내리고 오답 기록을 남겨 그 기록을 돌려준다 (메모 칸이 쓴다). 맞히면 null.
// hinted 는 「읽는 법」 힌트를 보고 답했는지다. 힌트를 보고 맞히면 단계는 그대로 두고 본 시각만 쓴다.
export function applyAnswer(word, ok, { kind, chosenWordId, hinted = false }) {
  if (ok) {
    if (!hinted && progressOf(word).due <= Date.now()) markKnown(word);
    else markSeen(word);
    return null;
  }
  markQuizWrong(word);
  return recordMistake({ wordId: word.id, kind, chosenWordId });
}

// 퀴즈를 마친 칸 (빈칸 퀴즈도 같이 쓴다). total 은 답한 문제 수, onDone 은 「닫기」 를 누르면 부른다.
export function quizFinishNodes({ total, answered, right, onDone }) {
  return [
    h('p', {}, `${total}문제 중 ${right}개 맞혔어요.${right < answered ? ' 틀린 낱말은 한 단계 내려 다시 외울 차례로 돌렸어요.' : ''}`),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => onDone({ right, total: answered }) }, '닫기')),
  ];
}

// container 에 문제를 하나씩 그린다. onDone({ right, total }) 은 다 풀거나 그만둘 때 부른다.
export function runQuiz(container, questions, { onDone }) {
  let index = 0;
  let right = 0;
  // 단축키: 답하기 전에는 1~4 로 보기 고르기, 답한 뒤와 끝 화면에서는 Enter·Space 로 다음.
  const keys = createKeyMap(container);
  const done = (result) => {
    keys.unbind();
    onDone(result);
  };

  function finish() {
    keys.set({ Enter: () => done({ right, total: index }) });
    container.replaceChildren(...quizFinishNodes({ total: questions.length, answered: index, right, onDone: done }));
  }

  function show() {
    const q = questions[index];
    if (!q) {
      finish();
      return;
    }
    const { word } = q;
    // 일본어 한자 낱말: 뜻 고르기의 문제 낱말과 낱말 고르기의 보기에 「읽는 법」 힌트 (↑) 를 둔다. 설정이 켜져 있으면 처음부터 후리가나를 붙인다.
    // 듣고 고르기와 읽는 법 고르기는 읽기가 답이라 후리가나를 붙이지 않는다.
    let hinted = false;
    const choiceTexts = q.choices.map((text, i) => {
      const w = q.choiceWords?.[i];
      if (!w || q.kind === 'meaning' || q.kind === 'reading') return text;
      return wordTextEl(w, { cls: 'choice-text', ruby: q.kind === 'word' ? undefined : false });
    });
    let stem;
    let hint = null;
    if (q.kind === 'meaning') {
      const text = wordTextEl(word);
      hint = readingHint([[text, word]], () => (hinted = true));
      stem = h('div', { class: 'word-front' }, text, canSpeak() ? speakButton(word.word, word.lang) : '', hint?.button ?? '');
    } else if (q.kind === 'word') {
      hint = readingHint(choiceTexts.map((el, i) => [el, q.choiceWords?.[i]]).filter(([el, w]) => w && typeof el !== 'string'), () => (hinted = true));
      stem = h('div', { class: 'word-front' }, h('span', { class: 'word-meaning-stem' }, word.meaning), hint?.button ?? '');
    } else if (q.kind === 'reading') stem = h('div', { class: 'word-front' }, wordTextEl(word, { ruby: false }));
    else stem = h('div', { class: 'word-front' }, h('button', { type: 'button', class: 'word-listen', onclick: () => speak(word.word, word.lang) }, '🔊 다시 듣기'));

    const result = h('div', { class: 'word-quiz-result' });
    const buttons = choiceTexts.map((text, i) =>
      h('button', {
        type: 'button',
        class: 'choice',
        'data-index': i,
        lang: q.kind === 'meaning' ? null : word.lang,
        onclick: () => answer(i),
      }, `${i + 1}. `, text),
    );
    function answer(i) {
      const ok = i === q.answerIndex;
      if (ok) right += 1;
      const mistake = applyAnswer(word, ok, { kind: q.kind, chosenWordId: q.choiceIds[i], hinted });
      for (const b of buttons) {
        const n = Number(b.dataset.index);
        b.disabled = true;
        b.classList.toggle('right', n === q.answerIndex);
        b.classList.toggle('wrong', n === i && !ok);
      }
      index += 1;
      keys.set({ Enter: show });
      result.replaceChildren(
        h('p', { class: ok ? 'verdict correct' : 'verdict wrong' }, ok ? (hinted ? '정답 (읽는 법을 봐서 단계는 그대로예요)' : '정답') : '오답'),
        h('p', {}, h('span', { lang: word.lang }, word.word), word.reading ? ` (${word.reading})` : '', ` : ${word.meaning}`, canSpeak() ? speakButton(word.word, word.lang) : ''),
        kanjiList(word),
        mistake ? createMistakeNote(mistake.id) : '',
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: show }, index < questions.length ? '다음' : '결과 보기')),
      );
    }
    keys.set({ ...Object.fromEntries(buttons.map((_, i) => [String(i + 1), () => answer(i)])), ...(hint ? { ArrowUp: hint.use } : {}) });
    container.replaceChildren(
      h(
        'div',
        { class: 'word-session-head' },
        h('span', { class: 'muted small' }, `${index + 1} / ${questions.length}`),
        h('button', { type: 'button', class: 'link', onclick: finish }, '그만하기'),
      ),
      h('p', { class: 'word-quiz-prompt' }, PROMPTS[q.kind]),
      stem,
      h('div', { class: 'choices' }, ...buttons),
      result,
      h('p', { class: 'muted small key-hint' }, `1~4 보기 고르기 · Enter 다음${hint ? ' · ↑ 읽는 법' : ''}`),
    );
    if (q.kind === 'listen') speak(word.word, word.lang);
  }

  show();
}

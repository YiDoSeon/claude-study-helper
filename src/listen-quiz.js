// 듣기 훈련: 문장을 글 없이 듣고 뜻 고르기 (meaning), 들은 대로 쓰기 (dictation). 문장은 listen-sentences.js 가 모은다 (모델을 부르지 않는다).
// 진도 (단계) 는 바꾸지 않고, 틀리면 오답 기록만 남긴다 (오답 분석에 들어간다). 단축키: ↑ 다시 듣기, ↓ 느리게 다시 듣기, 1~4 보기, Enter 다음.
import { h } from './dom.js';
import { speak } from './speech.js';
import { replayKeys as makeReplayKeys, replayRow } from './listen-replay.js';
import { createKeyMap } from './session-keys.js';
import { kanaOf } from './furigana.js';
import { sentencesOf } from './listen-sentences.js';
import { checkDictation } from './dictation-check.js';
import { recordMistake } from './word-mistakes.js';
import { wordsOf } from './words.js';
import { createMistakeNote } from './views/word-mistake-note.js';

export const LISTEN_SIZE = 10;
export const LISTEN_KINDS = [
  { value: 'meaning', label: '문장 듣고 뜻 고르기' },
  { value: 'dictation', label: '받아쓰기' },
  { value: 'cloze', label: '듣고 빈칸 낱말 고르기' },
];
const PROMPTS = { meaning: '들은 문장의 뜻은?', dictation: '들은 대로 써 보세요' };
const MISTAKE_KIND = { meaning: 'hear-meaning', dictation: 'dictation' };

const shuffle = (items) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const pickOne = (items) => items[Math.floor(Math.random() * items.length)];

// 뜻 고르기 문제: 그 낱말의 뜻 있는 문장 하나와, 같은 언어 다른 낱말 문장의 뜻 셋. 보기가 모자라면 null.
function meaningQuestion(word, others) {
  const own = sentencesOf(word).filter((s) => s.meaning);
  if (!own.length) return null;
  const s = pickOne(own);
  const seen = new Set([s.meaning]);
  const wrong = [];
  for (const o of shuffle(others)) {
    if (o.wordId === word.id || seen.has(o.meaning)) continue;
    seen.add(o.meaning);
    wrong.push(o);
    if (wrong.length === 3) break;
  }
  if (wrong.length < 3) return null;
  const choices = shuffle([{ meaning: s.meaning, wordId: word.id }, ...wrong]);
  return { kind: 'meaning', word, text: s.text, meaning: s.meaning, choices: choices.map((c) => c.meaning), choiceIds: choices.map((c) => c.wordId), answerIndex: choices.findIndex((c) => c.meaning === s.meaning) };
}

// 받아쓰기 문제: 문장이 있으면 문장 하나, 없으면 낱말 자체 (일본어는 히라가나 읽기도 맞다고 본다).
function dictationQuestion(word) {
  const own = sentencesOf(word);
  if (own.length) {
    const s = pickOne(own);
    return { kind: 'dictation', word, text: s.text, meaning: s.meaning, accept: s.accept };
  }
  const kana = word.lang === 'ja' ? kanaOf(word.reading) : '';
  return { kind: 'dictation', word, text: word.word, meaning: word.meaning, accept: kana && kana !== word.word ? [word.word, kana] : [word.word] };
}

// words 의 차례대로 문제를 만들 수 있는 낱말로 size 개까지 낸다. kind 는 'meaning' 또는 'dictation'.
export function buildListenQuiz(words, kind, size = LISTEN_SIZE) {
  const pools = new Map(); // 언어 → 그 언어 단어장 문장들 ({ wordId, meaning })
  const poolOf = (lang) => {
    if (!pools.has(lang)) pools.set(lang, wordsOf(lang).flatMap((w) => sentencesOf(w).filter((s) => s.meaning).map((s) => ({ wordId: w.id, meaning: s.meaning }))));
    return pools.get(lang);
  };
  const out = [];
  for (const w of words) {
    if (out.length >= size) break;
    const q = kind === 'meaning' ? meaningQuestion(w, poolOf(w.lang)) : dictationQuestion(w);
    if (q) out.push(q);
  }
  return out;
}

// 받아쓰기 결과: 정답 글에서 놓친 조각을 <mark> 로 표시한다.
const markedAnswer = (parts, lang) => h('p', { class: 'dictation-answer', lang }, ...parts.map((p) => (p.missed ? h('mark', {}, p.text) : p.text)));

// container 에 문제를 하나씩 그린다. onDone() 은 「닫기」 를 누르면 부른다.
export function runListenQuiz(container, questions, { onDone }) {
  let index = 0;
  let right = 0;
  const keys = createKeyMap(container);
  const done = () => {
    keys.unbind();
    onDone();
  };

  function finish() {
    keys.set({ Enter: done });
    container.replaceChildren(
      h('p', {}, `${index}문제 중 ${right}개 맞혔어요.`),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: done }, '닫기')),
    );
  }

  function show() {
    const q = questions[index];
    if (!q) {
      finish();
      return;
    }
    const { word } = q;
    const lang = word.lang;
    const replayKeys = makeReplayKeys(q.text, lang);
    const result = h('div', { class: 'word-quiz-result' });
    const next = () => h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary listen-next', onclick: show }, index < questions.length ? '다음' : '결과 보기'));
    const reveal = () => [h('p', { class: 'listen-text', lang }, q.text), q.meaning ? h('p', { class: 'muted small' }, q.meaning) : '', h('p', { class: 'muted small' }, '낱말: ', h('span', { lang }, word.word), ` : ${word.meaning}`)];
    const after = (ok, mistake, extra = []) => {
      if (ok) right += 1;
      index += 1;
      keys.set({ Enter: show, ...replayKeys });
      result.replaceChildren(h('p', { class: ok ? 'verdict correct' : 'verdict wrong' }, ok ? '정답' : '오답'), ...extra, ...reveal(), mistake ? createMistakeNote(mistake.id) : '', next());
    };

    let body;
    if (q.kind === 'meaning') {
      const buttons = q.choices.map((text, i) => h('button', { type: 'button', class: 'choice', 'data-index': i, onclick: () => answer(i) }, `${i + 1}. ${text}`));
      function answer(i) {
        const ok = i === q.answerIndex;
        for (const b of buttons) {
          const n = Number(b.dataset.index);
          b.disabled = true;
          b.classList.toggle('right', n === q.answerIndex);
          b.classList.toggle('wrong', n === i && !ok);
        }
        after(ok, ok ? null : recordMistake({ wordId: word.id, kind: MISTAKE_KIND.meaning, chosenWordId: q.choiceIds[i] === word.id ? null : q.choiceIds[i] }));
      }
      keys.set({ ...Object.fromEntries(buttons.map((_, i) => [String(i + 1), () => answer(i)])), ...replayKeys });
      body = h('div', { class: 'choices' }, ...buttons);
    } else {
      const input = h('input', { type: 'text', name: 'dictation', class: 'dictation-input', lang, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': '들은 글' });
      const submit = h('button', { type: 'submit', class: 'primary' }, '확인');
      const form = h('form', { class: 'dictation-form' }, input, h('div', { class: 'actions compact' }, submit));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (input.readOnly) return;
        const checked = checkDictation(input.value, q.accept, lang);
        input.readOnly = true;
        submit.disabled = true;
        input.blur();
        const mistake = checked.ok ? null : recordMistake({ wordId: word.id, kind: MISTAKE_KIND.dictation, chosenWordId: null });
        after(checked.ok, mistake, [
          checked.ok ? '' : h('p', { class: 'small' }, `맞힌 부분 ${Math.round(checked.score * 100)}% · 놓친 곳 표시:`),
          checked.ok ? '' : markedAnswer(checked.parts, lang),
        ]);
      });
      // 글 칸에 포커스가 있으면 세션 단축키가 안 먹으므로, 칸에서 ↑·↓ 를 직접 받는다.
      input.addEventListener('keydown', (event) => {
        const run = !input.readOnly && replayKeys[event.key];
        if (!run) return;
        event.preventDefault();
        run();
      });
      keys.set(replayKeys);
      body = form;
      queueMicrotask(() => input.focus());
    }

    container.replaceChildren(
      h(
        'div',
        { class: 'word-session-head' },
        h('span', { class: 'muted small' }, `${index + 1} / ${questions.length}`),
        h('button', { type: 'button', class: 'link', onclick: finish }, '그만하기'),
      ),
      h('p', { class: 'word-quiz-prompt' }, PROMPTS[q.kind]),
      replayRow(q.text, lang),
      body,
      result,
      h('p', { class: 'muted small key-hint' }, `↑ 다시 듣기 · ↓ 느리게${q.kind === 'meaning' ? ' · 1~4 보기 고르기' : ''} · Enter 다음`),
    );
    speak(q.text, lang);
  }

  show();
}

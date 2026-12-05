// 빈칸 퀴즈: 문장의 빈칸에 들어갈 낱말을 보기 넷에서 고른다. 문제는 word-cloze-store.js 가 저장된 것을 쓰거나 새로 만들고, 보기와 진도는 단어 퀴즈와 같은 규칙이다.
// 학습 기록의 cloze 요약과 결과 그리기도 여기 있다. 모델이 쓴 문장은 renderMarkdown 으로만 넣는다 (빈칸과 답은 ** 로 강조한다).
import { h } from './dom.js';
import { renderMarkdown } from './markdown.js';
import { canSpeak, speak, speakButton } from './speech.js';
import { wordsOf } from './words.js';
import { BLANK } from './word-cloze-prompts.js';
import { markBlanks } from './cloze-blank.js';
import { clozeItemsFor } from './word-cloze-store.js';
import { makeQuestion, applyAnswer, quizFinishNodes } from './word-quiz.js';
import { createMistakeNote } from './views/word-mistake-note.js';
import { createKeyMap } from './session-keys.js';
import { replayKeys, replayRow } from './listen-replay.js';

export const CLOZE_SIZE = 10;

// 빈칸 자리를 ** 로 강조한 글 (renderMarkdown 에 넣는다). fill 이 있으면 빈칸을 그 글로 채운다.
const emphasized = (sentence, fill = BLANK) => sentence.replace(BLANK, () => `**${fill}**`);
// 빈칸을 answer 로 채운 평범한 글 (🔊 가 읽는 글).
const filled = (sentence, answer) => sentence.replace(BLANK, () => answer);

function mdBox(cls, text, lang) {
  const el = h('div', { class: `md ${cls}`, lang: lang ?? null });
  renderMarkdown(el, text);
  return markBlanks(el);
}

// 학습 기록 줄의 요약: 문장 (요약 길이는 기록 탭이 자른다).
export const clozeSummary = (study) => String(study.result?.sentence ?? '');

// study 는 cloze 기록 ({ lang, result: { sentence, answer, meaning } }).
export function renderClozeResult(study) {
  const { sentence = '', answer = '', meaning = '' } = study.result ?? {};
  return h(
    'div',
    { class: 'cloze-view', 'data-study': study.id },
    mdBox('cloze-sentence', emphasized(sentence), study.lang),
    h('p', { class: 'cloze-answer' }, '답: ', h('strong', { lang: study.lang }, answer)),
    meaning ? h('p', { class: 'muted small cloze-meaning' }, meaning) : '',
  );
}

// words (문제로 낼 낱말들) 의 문제를 모은다. 저장된 문제를 쓰고 없는 낱말만 요청한다. 보기는 그 낱말과 같은 언어의 단어장 전체에서 뽑는다.
// 돌려주는 값: 문제들 (makeQuestion 의 모양에 sentence, answer, meaning 을 더한 것). 요청이 실패하면 던진다.
export async function buildClozeQuiz(words) {
  const items = await clozeItemsFor(words);
  // 빈칸에 같이 들어갈 수 있는 낱말 (alsoFits) 은 보기에서 뺀다.
  return items.map((it) => {
    const fits = new Set(it.alsoFits ?? []);
    const pool = wordsOf(it.word.lang).filter((w) => !fits.has(w.word));
    return { ...makeQuestion(it.word, pool, 'word'), kind: 'cloze', sentence: it.sentence, answer: it.answer, meaning: it.meaning };
  });
}

// container 에 문제를 하나씩 그린다. onDone({ right, total }) 은 다 풀거나 그만둘 때 부른다.
// listen 이 true 면 듣기 훈련의 「듣고 빈칸 낱말 고르기」 다: 빈칸을 채운 문장을 읽어 주고 다시 듣기 (↑)·느리게 (↓) 를 둔다. 오답 기록 종류는 listen-cloze.
export function runClozeQuiz(container, questions, { onDone, listen = false }) {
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
    const spoken = filled(q.sentence, q.answer);
    const heard = listen ? replayKeys(spoken, word.lang) : {};
    const result = h('div', { class: 'word-quiz-result' });
    const buttons = q.choices.map((text, i) =>
      h('button', { type: 'button', class: 'choice', 'data-index': i, lang: word.lang, onclick: () => answer(i) }, `${i + 1}. ${text}`),
    );
    function answer(i) {
      const ok = i === q.answerIndex;
      if (ok) right += 1;
      const mistake = applyAnswer(word, ok, { kind: listen ? 'listen-cloze' : 'cloze', chosenWordId: q.choiceIds[i] });
      for (const b of buttons) {
        const n = Number(b.dataset.index);
        b.disabled = true;
        b.classList.toggle('right', n === q.answerIndex);
        b.classList.toggle('wrong', n === i && !ok);
      }
      index += 1;
      keys.set({ Enter: show, ...heard });
      result.replaceChildren(
        h('p', { class: ok ? 'verdict correct' : 'verdict wrong' }, ok ? '정답' : '오답'),
        h('div', { class: 'cloze-filled' }, mdBox('cloze-sentence', emphasized(q.sentence, q.answer), word.lang), canSpeak() ? speakButton(filled(q.sentence, q.answer), word.lang) : ''),
        q.meaning ? h('p', { class: 'muted small cloze-meaning' }, q.meaning) : '',
        h('p', {}, h('span', { lang: word.lang }, word.word), word.reading ? ` (${word.reading})` : '', ` : ${word.meaning}`),
        mistake ? createMistakeNote(mistake.id) : '',
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: show }, index < questions.length ? '다음' : '결과 보기')),
      );
    }
    keys.set({ ...Object.fromEntries(buttons.map((_, i) => [String(i + 1), () => answer(i)])), ...heard });
    container.replaceChildren(
      h(
        'div',
        { class: 'word-session-head' },
        h('span', { class: 'muted small' }, `${index + 1} / ${questions.length}`),
        h('button', { type: 'button', class: 'link', onclick: finish }, '그만하기'),
      ),
      h('p', { class: 'word-quiz-prompt' }, listen ? '들은 문장의 빈칸 낱말은?' : '빈칸에 들어갈 낱말은?'),
      listen ? replayRow(spoken, word.lang) : '',
      mdBox('cloze-sentence cloze-stem', emphasized(q.sentence), word.lang),
      h('div', { class: 'choices' }, ...buttons),
      result,
      h('p', { class: 'muted small key-hint' }, listen ? '↑ 다시 듣기 · ↓ 느리게 · 1~4 보기 고르기 · Enter 다음' : '1~4 보기 고르기 · Enter 다음'),
    );
    if (listen) speak(spoken, word.lang);
  }

  show();
}

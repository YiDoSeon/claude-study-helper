// 가나 퀴즈: 고른 글자로 글자 → 발음, 발음 → 글자, 듣고 글자 고르기를 낸다 (모델을 부르지 않는다). 답마다 글자 진도 (kana-progress.js) 에 기록한다.
// 단축키: 1~4 보기 고르기, Enter·Space 다음, 듣고 고르기에서 ↑ 다시 듣기.
import { h } from './dom.js';
import { canSpeak, speak, speakButton } from './speech.js';
import { createKeyMap } from './session-keys.js';
import { lookalikesOf } from './kana-table.js';
import { kanaPriority, recordKana } from './kana-progress.js';

export const KANA_QUIZ_SIZE = 20;
export const KANA_KINDS = [
  { value: 'read', label: '글자 보고 발음' },
  { value: 'write', label: '발음 보고 글자' },
  { value: 'listen', label: '듣고 글자' },
];
const PROMPTS = { read: '이 글자의 발음은?', write: '이 발음의 글자는?', listen: '들리는 글자는?' };

export const kanaLabel = (it) => `${it.romaji} · ${it.hangul}`;

const shuffle = (items) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const vowelOf = (romaji) => romaji.slice(-1);
const consonantOf = (romaji) => romaji.slice(0, -1);

// 오답 보기 셋: (가) 모양이 비슷한 글자 (듣고 고르기는 빼고), (나) 자음이나 모음이 같은 글자, (다) 나머지 순서로 뽑는다.
// 같은 글자 종류 (히라가나·가타카나) 에서만 뽑고, 들어서 같은 글자 (じ·ぢ 등) 는 빼서 정답이 둘이 되지 않게 한다.
export function kanaDistractors(it, pool, kind) {
  const looks = new Set(lookalikesOf(it.text));
  const groups = [[], [], []];
  for (const o of pool) {
    if (o.script !== it.script || o.id === it.id || o.sound === it.sound) continue;
    if (kind !== 'listen' && looks.has(o.text)) groups[0].push(o);
    else if (consonantOf(o.romaji) === consonantOf(it.romaji) || vowelOf(o.romaji) === vowelOf(it.romaji)) groups[1].push(o);
    else groups[2].push(o);
  }
  const out = [];
  const sounds = new Set([it.sound]);
  for (const o of groups.flatMap(shuffle)) {
    if (sounds.has(o.sound)) continue;
    sounds.add(o.sound);
    out.push(o);
    if (out.length === 3) break;
  }
  return out;
}

// 문제들. items 는 문제로 낼 글자, pool 은 오답 보기를 뽑을 글자다 (약한 글자만 낼 때도 보기는 고른 글자 전체에서 뽑는다).
// 약한 글자·안 본 글자를 먼저 size 개 고르고, kinds 를 돌아가며 낸다 (음성 합성이 없으면 듣고 고르기는 뺀다).
export function buildKanaQuiz(items, kinds, { size = KANA_QUIZ_SIZE, pool = items } = {}) {
  const usable = kinds.filter((k) => k !== 'listen' || canSpeak());
  const ks = usable.length ? usable : ['read'];
  const picked = shuffle(shuffle(items).sort(kanaPriority).slice(0, size));
  return picked.map((it, i) => {
    const kind = ks[i % ks.length];
    const choices = shuffle([it, ...kanaDistractors(it, pool, kind)]);
    return { kind, item: it, choices, answerIndex: choices.indexOf(it) };
  });
}

// container 에 문제를 하나씩 그린다. onDone() 은 다 풀거나 그만두고 「닫기」 를 누를 때 부른다.
export function runKanaQuiz(container, questions, { onDone }) {
  let index = 0;
  let right = 0;
  const missed = [];
  const keys = createKeyMap(container);
  const done = () => {
    keys.unbind();
    onDone();
  };

  function finish() {
    keys.set({ Enter: done });
    container.replaceChildren(
      h('p', {}, `${index}문제 중 ${right}개 맞혔어요.`),
      missed.length ? h('p', { class: 'kana-missed' }, '틀린 글자: ', ...missed.map((it, i) => h('span', { lang: 'ja' }, `${i ? ', ' : ''}${it.text} (${kanaLabel(it)})`))) : '',
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: done }, '닫기')),
    );
  }

  function show() {
    const q = questions[index];
    if (!q) {
      finish();
      return;
    }
    const it = q.item;
    let stem;
    if (q.kind === 'read') stem = h('div', { class: 'word-front' }, h('span', { class: 'word-text kana-stem', lang: 'ja' }, it.text));
    else if (q.kind === 'write') stem = h('div', { class: 'word-front' }, h('span', { class: 'word-meaning-stem' }, kanaLabel(it)));
    else stem = h('div', { class: 'word-front' }, h('button', { type: 'button', class: 'word-listen', onclick: () => speak(it.text, 'ja') }, '🔊 다시 듣기'));

    const result = h('div', { class: 'word-quiz-result' });
    const buttons = q.choices.map((c, i) =>
      h('button', { type: 'button', class: 'choice', 'data-index': i, lang: q.kind === 'read' ? null : 'ja', onclick: () => answer(i) }, `${i + 1}. ${q.kind === 'read' ? kanaLabel(c) : c.text}`),
    );
    function answer(i) {
      const ok = i === q.answerIndex;
      if (ok) right += 1;
      else missed.push(it);
      recordKana(it.id, ok);
      for (const b of buttons) {
        const n = Number(b.dataset.index);
        b.disabled = true;
        b.classList.toggle('right', n === q.answerIndex);
        b.classList.toggle('wrong', n === i && !ok);
      }
      index += 1;
      keys.set({ Enter: show });
      const chosen = q.choices[i];
      result.replaceChildren(
        h('p', { class: ok ? 'verdict correct' : 'verdict wrong' }, ok ? '정답' : '오답'),
        h('p', {}, h('span', { class: 'kana-answer', lang: 'ja' }, it.text), ` ${kanaLabel(it)}`, canSpeak() ? speakButton(it.text, 'ja') : ''),
        ok ? '' : h('p', { class: 'muted small' }, '고른 것: ', h('span', { lang: 'ja' }, chosen.text), ` ${kanaLabel(chosen)}`),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: show }, index < questions.length ? '다음' : '결과 보기')),
      );
    }
    keys.set({ ...Object.fromEntries(buttons.map((_, i) => [String(i + 1), () => answer(i)])), ...(q.kind === 'listen' ? { ArrowUp: () => speak(it.text, 'ja') } : {}) });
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
      h('p', { class: 'muted small key-hint' }, `1~4 보기 고르기 · Enter 다음${q.kind === 'listen' ? ' · ↑ 다시 듣기' : ''}`),
    );
    if (q.kind === 'listen') speak(it.text, 'ja');
  }

  show();
}

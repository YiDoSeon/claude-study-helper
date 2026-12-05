// 한자 풀이 그리기: 한자별 훈·음 목록, 후리가나를 붙인 예문, 낱말 상세의 「한자 풀이」 칸 (받기·다시 받기), 학습 기록 탭의 줄.
// 모델이 쓴 글은 글 노드로만 넣는다 (HTML 로 넣지 않는다). 예문 뜻은 원래 예문 칸처럼 renderMarkdown 으로 넣는다.
import { h } from '../dom.js';
import { describeError } from '../api.js';
import { renderMarkdown } from '../markdown.js';
import { parseRuby, plainOfRuby, rubyNodes } from '../furigana.js';
import { canSpeak, speakButton } from '../speech.js';
import { exampleRubyOf, latestKanji, makeAndStoreKanji, wantsKanji } from '../word-kanji-store.js';

const kanjiItems = (kanji) => kanji.map((k) => h('li', {}, h('span', { class: 'kanji-char', lang: 'ja' }, k.char), ` ${k.korean}`, k.readings ? h('span', { class: 'muted small', lang: 'ja' }, ` ${k.readings}`) : ''));

// 한자별 줄 (기록이 있고 한자가 있을 때만). 없으면 빈 글.
export function kanjiList(word) {
  const kanji = latestKanji(word.id)?.result.kanji ?? [];
  return kanji.length ? h('ul', { class: 'word-kanji' }, ...kanjiItems(kanji)) : '';
}

// 후리가나를 붙인 예문 칸. 읽기 기록이 없거나 지금 예문과 맞지 않으면 null (원래 예문 칸을 쓴다).
export function rubyExampleBlock(word) {
  const segments = exampleRubyOf(word);
  if (!segments) return null;
  const plain = segments.map((s) => s.text).join('');
  const meaning = h('div', { class: 'md' });
  if (word.exampleMeaning) renderMarkdown(meaning, word.exampleMeaning);
  return h('div', { class: 'word-example ruby-example' }, h('p', { lang: 'ja' }, ...rubyNodes(segments), canSpeak() ? speakButton(plain, 'ja') : ''), word.exampleMeaning ? meaning : '');
}

// 낱말 상세의 칸. 요청 상태는 다시 그려도 남도록 모듈에 둔다.
let state = null; // { wordId, status: 'loading' | 'error', error }

async function make(word, rerender) {
  const mine = { wordId: word.id, status: 'loading', error: '' };
  state = mine;
  rerender();
  try {
    const made = await makeAndStoreKanji([word]);
    if (state === mine) state = made ? null : { ...mine, status: 'error', error: '한자 풀이를 받지 못했어요. 다시 시도해 주세요.' };
  } catch (err) {
    if (state === mine) state = { ...mine, status: 'error', error: describeError(err) };
  }
  rerender();
}

// 상세에 넣을 노드들. 일본어이고 한자가 있는 낱말만.
export function kanjiSection(word, rerender) {
  if (!wantsKanji(word)) return [];
  if (state && state.wordId !== word.id) state = null;
  const latest = latestKanji(word.id);
  const loading = state?.status === 'loading';
  const nodes = [h('h4', {}, '한자 풀이')];
  if (loading) nodes.push(h('p', { class: 'status small kanji-status' }, '한자 풀이를 받는 중…'));
  if (state?.status === 'error') nodes.push(h('p', { class: 'status error small kanji-status' }, state.error));
  if (latest) nodes.push(kanjiList(word) || h('p', { class: 'muted small' }, '낱말에 한자가 없어요. 예문 읽기만 받았어요.'));
  nodes.push(h('div', { class: 'actions compact' }, h('button', { type: 'button', class: latest ? 'link kanji-again' : 'kanji-make', disabled: loading, onclick: () => make(word, rerender) }, latest ? '다시 받기' : '한자 풀이·예문 읽기 받기')));
  return nodes;
}

// 학습 기록 탭의 줄 요약과 펼친 결과.
export const kanjiSummary = (study) => (study.result?.kanji ?? []).map((k) => `${k.char} ${k.korean}`).join(', ') || plainOfRuby(study.result?.exampleRuby ?? '');

export function renderKanjiResult(study) {
  const { kanji = [], wordRuby = '', exampleRuby = '' } = study.result ?? {};
  const ruby = (text) => h('p', { lang: 'ja' }, ...rubyNodes(parseRuby(text)));
  return h('div', { class: 'study-result' }, wordRuby ? ruby(wordRuby) : '', kanji.length ? h('ul', { class: 'word-kanji' }, ...kanjiItems(kanji)) : '', exampleRuby ? ruby(exampleRuby) : '');
}

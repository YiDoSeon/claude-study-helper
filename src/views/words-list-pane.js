// 「단어」 화면의 「목록」 탭: 검색·필터를 건 낱말 목록, 개수 줄, 단어장 머리줄, 고르기, 더 보기, 이 결과로 카드·퀴즈.
import { $, h, formatDate } from '../dom.js';
import { canSpeak, speakButton } from '../speech.js';
import { tapConfirm } from '../tap-confirm.js';
import { deleteWord } from '../words.js';
import { progressOf } from '../word-progress.js';
import { wordsOfLangs } from '../word-langs.js';
import { listDecks, removeFromDeck, excludeFromDeck } from '../word-decks.js';
import { outOfRuleIds } from '../word-rule-decks.js';
import { applyWordFilter, batchOptions, topicOptions, sourceOptions, isWordFiltered } from '../word-filter.js';
import { createWordFilterBar } from './words-filter-bar.js';
import { createDeckHead } from './words-deck-head.js';
import { createSelectBar } from './words-select-bar.js';

const PAGE = 30;

// 단계에 따라 낱말 글자를 흐리게: 3~4단계 word-fade-1, 5단계 이상 word-fade-2.
const fadeClass = (step) => (step >= 5 ? 'word-fade-2' : step >= 3 ? 'word-fade-1' : '');

// deck: 단어장 필터가 하나만 걸렸으면 그 단어장. outOfRule: 그 조건 단어장에서 조건을 벗어난 낱말 id 집합.
function wordRow(w, { deck, outOfRule, selecting, picked }) {
  const del = h('button', { type: 'button', class: 'link word-del' }, '삭제');
  tapConfirm(del, { confirmLabel: '한 번 더 누르면 삭제', onConfirm: () => deleteWord(w.id) });
  const p = progressOf(w);
  const next = p.due <= Date.now() ? '오늘 외울 차례' : `다음 ${formatDate(p.due).split(' ')[0]}`;
  const out = deck?.kind === 'rule' && outOfRule.has(w.id);
  let take = '';
  if (deck?.kind === 'manual' || out) {
    take = h('button', { type: 'button', class: 'link word-take' }, '빼기');
    take.addEventListener('click', () => (deck.kind === 'rule' ? excludeFromDeck(deck.id, [w.id]) : removeFromDeck(deck.id, [w.id])));
  }
  return h(
    'li',
    { class: `word-row${selecting ? ' selecting' : ''}`, 'data-id': w.id },
    h('div', { class: 'word-row-main' },
      selecting ? h('input', { type: 'checkbox', class: 'word-pick', checked: picked, 'aria-label': `${w.word} 고르기` }) : '',
      h('strong', { lang: w.lang, class: fadeClass(p.step) }, w.word),
      canSpeak() ? speakButton(w.word, w.lang) : '',
      w.reading ? h('span', { class: 'muted small' }, ` ${w.reading}`) : '',
      out ? h('span', { class: 'word-out' }, '조건 벗어남') : '',
    ),
    h('div', {}, w.meaning),
    w.confusable ? h('div', { class: 'muted small' }, `헷갈리는 말: ${w.confusable}`) : '',
    h('div', { class: 'muted small' }, `${p.step}단계 · ${next}${w.source ? ` · ${w.source}` : ''} `, take, take ? ' ' : '', del),
  );
}

// ctx: { langs(), busy(), openCards(words, note), openQuiz(words), openCloze(words), openListen(words), openDetail(wordId) }
export function createListPane(ctx) {
  let shown = PAGE;
  const bar = createWordFilterBar($('#w-filter'), {
    onChange: () => {
      shown = PAGE;
      render();
    },
  });
  const head = createDeckHead($('#w-deck-head'), {
    onDeleted: (id) => bar.commit({ decks: bar.state.decks.filter((x) => x !== id) }),
  });

  const visible = (all) => applyWordFilter(all, bar.state, { hideKnown: bar.hideKnown() });
  const select = createSelectBar($('#w-select-toggle'), $('#w-select-bar'), {
    getRows: () => visible(wordsOfLangs(ctx.langs())),
    onChange: render,
  });

  function render() {
    const decks = listDecks();
    // 지워졌거나 알 수 없는 단어장은 필터에서 뺀다.
    const known = bar.state.decks.filter((id) => decks.some((d) => d.id === id));
    if (known.length !== bar.state.decks.length) {
      bar.commit({ decks: known });
      return;
    }
    const all = wordsOfLangs(ctx.langs());
    bar.setOptions({
      batches: batchOptions(all),
      decks: decks.map((d) => ({ value: d.id, label: d.kind === 'rule' ? `${d.name} (조건)` : d.name })),
      topics: topicOptions(all),
      sources: sourceOptions(all),
    });
    const rows = visible(all);
    const busy = ctx.busy();
    const deck = known.length === 1 ? decks.find((d) => d.id === known[0]) : null;
    head.render(deck);
    const outOfRule = new Set(deck?.kind === 'rule' ? outOfRuleIds(deck) : []);
    select.render(rows);
    $('#w-count').textContent = `${all.length}개 중 ${rows.length}개`;
    $('#w-empty').hidden = rows.length > 0;
    $('#w-empty').textContent = all.length
      ? '조건에 맞는 단어가 없어요.'
      : '아직 단어가 없어요. 「받기」 탭에서 주제별로 받거나, 배우기 수업·회화 연습 답 아래의 「단어장에 넣기」 로 모을 수 있어요.';
    const selecting = select.isOn();
    $('#w-list').replaceChildren(...rows.slice(0, shown).map((w) => wordRow(w, { deck, outOfRule, selecting, picked: select.has(w.id) })));
    $('#w-more').hidden = rows.length <= shown;
    $('#w-list-cards').disabled = busy || rows.length === 0;
    $('#w-list-quiz').disabled = busy || rows.length === 0;
    $('#w-list-cloze').disabled = busy || rows.length === 0;
    $('#w-list-listen').disabled = busy || rows.length === 0 || !canSpeak();
  }

  const current = () => visible(wordsOfLangs(ctx.langs()));
  // 행을 누르면 (버튼·링크 제외) 고르기 모드에서는 체크가 바뀌고, 아니면 낱말 상세 화면이 열린다.
  $('#w-list').addEventListener('click', (event) => {
    const row = event.target.closest('.word-row');
    if (!row || event.target.closest('button, a')) return;
    if (select.isOn()) select.toggle(row.dataset.id);
    else ctx.openDetail(row.dataset.id);
  });
  $('#w-more').addEventListener('click', () => {
    shown += PAGE;
    render();
  });
  $('#w-list-cards').addEventListener('click', () => {
    const rows = current();
    if (rows.length) ctx.openCards(rows, '');
  });
  $('#w-list-quiz').addEventListener('click', () => ctx.openQuiz(current()));
  $('#w-list-cloze').addEventListener('click', () => ctx.openCloze(current()));
  $('#w-list-listen').addEventListener('click', () => ctx.openListen(current()));

  return {
    render,
    resetPage() {
      shown = PAGE;
    },
    isFiltered: () => isWordFiltered(bar.state),
    // 단어장 필터를 ids 로 바꾼다 (다른 필터는 그대로).
    setDeckFilter: (ids) => bar.commit({ decks: ids }),
  };
}

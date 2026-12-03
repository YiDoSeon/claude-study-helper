// 「단어」 화면의 「목록」 탭: 검색·필터를 건 낱말 목록, 개수 줄, 더 보기, 이 결과로 카드·퀴즈.
import { $, h, formatDate } from '../dom.js';
import { canSpeak, speakButton } from '../speech.js';
import { tapConfirm } from '../tap-confirm.js';
import { deleteWord } from '../words.js';
import { progressOf } from '../word-progress.js';
import { wordsOfLangs } from '../word-langs.js';
import { applyWordFilter, batchOptions, topicOptions, sourceOptions, isWordFiltered } from '../word-filter.js';
import { createWordFilterBar } from './words-filter-bar.js';

const PAGE = 30;

// 단계에 따라 낱말 글자를 흐리게: 3~4단계 word-fade-1, 5단계 이상 word-fade-2.
const fadeClass = (step) => (step >= 5 ? 'word-fade-2' : step >= 3 ? 'word-fade-1' : '');

function wordRow(w) {
  const del = h('button', { type: 'button', class: 'link word-del' }, '삭제');
  tapConfirm(del, { confirmLabel: '한 번 더 누르면 삭제', onConfirm: () => deleteWord(w.id) });
  const p = progressOf(w);
  const next = p.due <= Date.now() ? '오늘 외울 차례' : `다음 ${formatDate(p.due).split(' ')[0]}`;
  return h(
    'li',
    { class: 'word-row', 'data-id': w.id },
    h('div', { class: 'word-row-main' },
      h('strong', { lang: w.lang, class: fadeClass(p.step) }, w.word),
      canSpeak() ? speakButton(w.word, w.lang) : '',
      w.reading ? h('span', { class: 'muted small' }, ` ${w.reading}`) : '',
    ),
    h('div', {}, w.meaning),
    h('div', { class: 'muted small' }, `${p.step}단계 · ${next}${w.source ? ` · ${w.source}` : ''} `, del),
  );
}

// ctx: { langs(), busy(), openCards(words, note), openQuiz(words) }
export function createListPane(ctx) {
  let shown = PAGE;
  const bar = createWordFilterBar($('#w-filter'), {
    onChange: () => {
      shown = PAGE;
      render();
    },
  });

  const visible = (all) => applyWordFilter(all, bar.state, { hideKnown: bar.hideKnown() });

  function render() {
    const all = wordsOfLangs(ctx.langs());
    bar.setOptions({ batches: batchOptions(all), topics: topicOptions(all), sources: sourceOptions(all) });
    const rows = visible(all);
    const busy = ctx.busy();
    $('#w-count').textContent = `${all.length}개 중 ${rows.length}개`;
    $('#w-empty').hidden = rows.length > 0;
    $('#w-empty').textContent = all.length
      ? '조건에 맞는 단어가 없어요.'
      : '아직 단어가 없어요. 「받기」 탭에서 주제별로 받거나, 배우기 수업·회화 연습 답 아래의 「단어장에 넣기」 로 모을 수 있어요.';
    $('#w-list').replaceChildren(...rows.slice(0, shown).map(wordRow));
    $('#w-more').hidden = rows.length <= shown;
    $('#w-list-cards').disabled = busy || rows.length === 0;
    $('#w-list-quiz').disabled = busy || rows.length === 0;
  }

  const current = () => visible(wordsOfLangs(ctx.langs()));
  $('#w-more').addEventListener('click', () => {
    shown += PAGE;
    render();
  });
  $('#w-list-cards').addEventListener('click', () => {
    const rows = current();
    if (rows.length) ctx.openCards(rows, '');
  });
  $('#w-list-quiz').addEventListener('click', () => ctx.openQuiz(current()));

  return {
    render,
    resetPage() {
      shown = PAGE;
    },
    isFiltered: () => isWordFiltered(bar.state),
  };
}

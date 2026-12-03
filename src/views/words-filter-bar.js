// 단어 목록의 필터 줄 화면: 검색칸, 눌러서 펼치는 칸들, 기간, 정렬, 잘 아는 낱말 숨기기. 값은 word-filter.js 가 기억한다.
import { h } from '../dom.js';
import { createDropdown, checkRow } from '../filter-dropdown.js';
import { PERIODS } from '../list-filter.js';
import { STEPS, STATUSES, SORTS, loadWordFilter, saveWordFilter, loadHideKnown, saveHideKnown, isWordFiltered, newWordFilter } from '../word-filter.js';

const SEARCH_DELAY = 150;
const stepOptions = STEPS.map((n) => ({ value: n, label: n === 6 ? '6단계 이상' : `${n}단계` }));
const statusOptions = STATUSES;

// 체크박스 칸 하나. options 는 [{ value, label }], 값이 같은지는 String 으로 비교한다.
function multi(name, onToggle) {
  const drop = createDropdown(name);
  let inputs = [];
  let key = null;
  drop.body.addEventListener('change', () => onToggle(inputs.filter((x) => x.input.checked).map((x) => x.raw)));
  return {
    el: drop.el,
    // 고른 값이 선택지에 없어도 남겨 값을 유지한다.
    set(options, selected, rawOf = (v) => v) {
      const all = [...options];
      for (const v of selected) if (!all.some((o) => o.value === v)) all.push({ value: v, label: String(v) });
      const nextKey = JSON.stringify(all);
      if (nextKey !== key) {
        key = nextKey;
        inputs = all.map((o) => ({ ...checkRow(String(o.value), o.label), raw: rawOf(o.value) }));
        drop.body.replaceChildren(...inputs.map((x) => x.row));
      }
      for (const x of inputs) x.input.checked = selected.includes(x.raw);
      drop.setSummary(all.filter((o) => selected.includes(o.value)).map((o) => o.label));
    },
  };
}

// root 에 필터 줄을 한 번 만든다. 값이 바뀌면 onChange() 를 부른다.
// 돌려주는 것: state (현재 값), hideKnown() , setOptions({ batches, decks, topics, sources }), commit(part) (값을 바꾸고 onChange 를 부른다)
export function createWordFilterBar(root, { onChange }) {
  const state = loadWordFilter();
  let hideOn = loadHideKnown();
  let timer = null;

  const q = h('input', { type: 'search', name: 'q', placeholder: '검색 (낱말, 읽는 법, 뜻, 예문)', 'aria-label': '검색', autocomplete: 'off' });
  const batch = multi('batch', (v) => commit({ batches: v }));
  const deck = multi('deck', (v) => commit({ decks: v }));
  const topic = multi('topic', (v) => commit({ topics: v }));
  const source = multi('source', (v) => commit({ sources: v }));
  const step = multi('step', (v) => commit({ steps: v }));
  const status = multi('status', (v) => commit({ statuses: v }));
  const period = h('select', { name: 'period', 'aria-label': '넣은 날짜' }, ...PERIODS.map((p) => h('option', { value: p.value }, p.label)));
  const from = h('input', { type: 'date', name: 'from', 'aria-label': '시작일' });
  const to = h('input', { type: 'date', name: 'to', 'aria-label': '종료일' });
  const dates = h('div', { class: 'filter-dates' }, h('label', {}, '시작일', from), h('label', {}, '종료일', to));
  const sort = h('select', { name: 'sort', 'aria-label': '정렬' }, ...SORTS.map((p) => h('option', { value: p.value }, p.label)));
  const hide = h('input', { type: 'checkbox', name: 'hide-known' });
  const clear = h('button', { type: 'button', class: 'filter-clear link' }, '필터 지우기');

  const group = (text, control) => h('div', { class: 'filter-field' }, text, control);
  const field = (text, control) => h('label', { class: 'filter-field' }, text, control);
  root.replaceChildren(
    h('label', { class: 'filter-search' }, '검색', q),
    h(
      'div',
      { class: 'filter-grid' },
      group('묶음', batch.el),
      group('단어장', deck.el),
      field('넣은 날짜', period),
      group('주제', topic.el),
      group('출처', source.el),
      group('단계', step.el),
      group('상태', status.el),
      field('정렬', sort),
    ),
    dates,
    h('div', { class: 'filter-checks' }, h('label', { class: 'filter-check' }, hide, '잘 아는 낱말 숨기기'), clear),
  );

  let options = { batches: [], decks: [], topics: [], sources: [] };
  function syncUi() {
    if (q.value !== state.q) q.value = state.q;
    period.value = state.period;
    from.value = state.from;
    to.value = state.to;
    sort.value = state.sort;
    hide.checked = hideOn;
    dates.hidden = state.period !== 'custom';
    clear.hidden = !isWordFiltered(state);
    batch.set(options.batches, state.batches);
    deck.set(options.decks, state.decks);
    topic.set(options.topics, state.topics);
    source.set(options.sources, state.sources);
    step.set(stepOptions, state.steps, Number);
    status.set(statusOptions, state.statuses);
  }
  function commit(part) {
    clearTimeout(timer);
    timer = null;
    Object.assign(state, part);
    saveWordFilter(state);
    syncUi();
    onChange();
  }
  period.addEventListener('change', () => commit({ period: period.value }));
  from.addEventListener('change', () => commit({ from: from.value }));
  to.addEventListener('change', () => commit({ to: to.value }));
  sort.addEventListener('change', () => commit({ sort: sort.value }));
  hide.addEventListener('change', () => {
    hideOn = hide.checked;
    saveHideKnown(hideOn);
    onChange();
  });
  q.addEventListener('input', () => {
    state.q = q.value;
    saveWordFilter(state);
    clear.hidden = !isWordFiltered(state);
    clearTimeout(timer);
    timer = setTimeout(() => commit({}), SEARCH_DELAY);
  });
  clear.addEventListener('click', () => commit({ ...newWordFilter(), sort: state.sort }));

  syncUi();
  return {
    state,
    hideKnown: () => hideOn,
    commit,
    setOptions(next) {
      options = next;
      syncUi();
    },
  };
}

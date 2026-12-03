// 검수 결과 줄 그리기: 후보 칸의 줄 밑 결과와, 이미 있는 낱말 검수 결과 칸 (목록 고르기, 낱말 상세) 이 같이 쓴다.
import { h } from '../dom.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { reviewStoredWords, hasIssues, changedFields, acceptFix, markChecked } from '../word-review.js';

// result 는 { issues, fix }, original 은 낱말 값 ({ word, reading, ... exampleMeaning }).
// 문제가 있으면 문제 문장들, 바뀔 값, actions ([{ label, cls, onClick }]) 의 버튼을 보인다.
export function reviewLine({ original, result, actions = [] }) {
  if (!hasIssues(result)) return h('div', { class: 'review-line' }, h('span', { class: 'review-ok' }, '문제없음'));
  const changes = changedFields(original, result.fix);
  return h(
    'div',
    { class: 'review-line' },
    h('ul', { class: 'review-issues' }, ...result.issues.map((t) => h('li', {}, t))),
    changes.length ? h('ul', { class: 'review-changes muted small' }, ...changes.map((c) => h('li', {}, `${c.label}: ${c.from || '(빈 값)'} → ${c.to || '(빈 값)'}`))) : '',
    actions.length
      ? h('div', { class: 'actions compact' }, ...actions.map((a) => h('button', { type: 'button', class: a.cls ?? '', onclick: a.onClick }, a.label)))
      : '',
  );
}

const DONE_TEXT = { applied: '고친 값을 반영했어요.', ignored: '무시했어요.' };

// 이미 있는 낱말의 검수 결과 칸을 state 대로 그린다.
// state: { status: 'loading' | 'done' | 'error', error, rows: [{ word, result, done }] }. 버튼을 누르면 state 를 바꾸고 onChange() 를 부른다.
export function renderReviewResults(box, state, { onChange }) {
  box.hidden = !state;
  if (!state) {
    box.replaceChildren();
    return;
  }
  if (state.status === 'loading') {
    box.replaceChildren(h('p', { class: 'status small review-status' }, '검수하는 중…'));
    return;
  }
  if (state.status === 'error') {
    box.replaceChildren(h('p', { class: 'status error small review-status' }, `검수 실패: ${state.error}`));
    return;
  }
  const li = ({ word, result, done }, row) => {
    const apply = () => {
      row.done = 'applied';
      acceptFix(word.id, result.fix);
      onChange();
    };
    const ignore = () => {
      row.done = 'ignored';
      markChecked(word.id);
      onChange();
    };
    const line = DONE_TEXT[done]
      ? h('div', { class: 'review-line' }, h('span', { class: 'muted small' }, DONE_TEXT[done]))
      : reviewLine({
          original: toOriginal(word),
          result,
          actions: [
            { label: '고친 값 반영', cls: 'primary review-apply', onClick: apply },
            { label: '무시', cls: 'review-ignore', onClick: ignore },
          ],
        });
    return h('li', { class: 'review-row', 'data-id': word.id }, h('strong', {}, word.word), line);
  };
  box.replaceChildren(h('ul', { class: 'list review-list' }, ...state.rows.map((row) => li(row, row))));
}

const toOriginal = (word) => ({ word: word.word, reading: word.reading, meaning: word.meaning, example: word.example, exampleMeaning: word.exampleMeaning, confusable: word.confusable ?? '' });

// words 를 검수해 결과를 state 에 담는다. 새 state 를 만들어 돌려주고 (loading), 끝나면 done 이나 error 로 바꿔 onChange() 를 부른다.
// 그 사이에 isCurrent(state) 가 false 가 되면 (다른 검수를 시작했거나 화면이 바뀜) 결과를 버린다.
export function startStoredReview(words, { onChange, isCurrent }) {
  const state = { status: 'loading', error: '', rows: [] };
  reviewStoredWords(words, defaultChoice())
    .then((rows) => {
      if (!isCurrent(state)) return;
      state.status = 'done';
      state.rows = rows.map((r) => ({ ...r, done: hasIssues(r.result) ? '' : 'ok' }));
    })
    .catch((err) => {
      state.status = 'error';
      state.error = describeError(err);
    })
    .finally(() => {
      if (isCurrent(state)) onChange();
    });
  return state;
}

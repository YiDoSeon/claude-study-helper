// 낱말 고치기 폼: 낱말, 읽는 법, 뜻, 예문, 예문 뜻, 헷갈리는 말, 주제. 저장은 words 항목만 쓴다 (진도·단어장 소속은 건드리지 않는다).
import { h } from '../dom.js';
import { put } from '../store.js';

const FIELDS = [
  { key: 'word', label: '낱말' },
  { key: 'reading', label: '읽는 법' },
  { key: 'meaning', label: '뜻' },
  { key: 'example', label: '예문' },
  { key: 'exampleMeaning', label: '예문 뜻' },
  { key: 'confusable', label: '헷갈리는 말' },
  { key: 'topic', label: '주제' },
];

// word 는 store 의 words 항목이다. 저장하거나 취소하면 onDone() 을 부른다.
export function createWordEditForm(word, { onDone }) {
  const inputs = Object.fromEntries(
    FIELDS.map((f) => [f.key, h('input', { type: 'text', name: `edit-${f.key}`, value: word[f.key] ?? '', autocomplete: 'off' })]),
  );
  const error = h('p', { class: 'status error', hidden: true }, '낱말을 입력하세요.');
  const save = h('button', { type: 'button', class: 'primary word-edit-save' }, '저장');
  const cancel = h('button', { type: 'button', class: 'word-edit-cancel' }, '취소');
  save.addEventListener('click', () => {
    const text = inputs.word.value.trim();
    if (!text) {
      error.hidden = false;
      return;
    }
    const next = { ...word };
    for (const f of FIELDS) next[f.key] = inputs[f.key].value.trim();
    put('words', next);
    onDone();
  });
  cancel.addEventListener('click', onDone);
  return h(
    'div',
    { class: 'word-edit-form' },
    ...FIELDS.map((f) => h('label', {}, f.label, inputs[f.key])),
    error,
    h('div', { class: 'actions' }, save, cancel),
  );
}

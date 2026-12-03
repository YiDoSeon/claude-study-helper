// 「목록」 탭 위의 단어장 머리줄: 단어장 필터가 하나만 걸렸을 때 그 단어장의 이름, 조건 문장, 이름 바꾸기, 단어장 지우기.
import { h } from '../dom.js';
import { tapConfirm } from '../tap-confirm.js';
import { renameDeck, removeDeck } from '../word-decks.js';
import { ruleSentence } from '../word-rule-decks.js';

// root 에 머리줄을 그린다. onDeleted(deckId) 는 단어장을 지운 직후 부른다 (필터에서 빼게).
// 돌려주는 것: render(deck) deck 이 null 이면 숨긴다. 같은 단어장·이름이면 다시 그리지 않아 입력 중인 글자가 남는다.
export function createDeckHead(root, { onDeleted }) {
  let key = null;

  function build(deck) {
    const input = h('input', { type: 'text', name: 'deck-rename', 'aria-label': '단어장 이름', autocomplete: 'off', value: deck.name });
    const error = h('span', { class: 'status error', hidden: true }, '이름을 입력하세요.');
    const form = h('div', { class: 'deck-head-form', hidden: true }, input, h('button', { type: 'button', class: 'primary deck-rename-save' }, '저장'), error);
    const save = () => {
      if (!input.value.trim()) {
        error.hidden = false;
        return;
      }
      renameDeck(deck.id, input.value);
    };
    form.querySelector('.deck-rename-save').addEventListener('click', save);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save();
    });
    const rename = h('button', { type: 'button', class: 'link deck-rename' }, '이름 바꾸기');
    rename.addEventListener('click', () => {
      form.hidden = !form.hidden;
      error.hidden = true;
      if (!form.hidden) input.focus();
    });
    const del = h('button', { type: 'button', class: 'link deck-remove' }, '단어장 지우기');
    tapConfirm(del, {
      confirmLabel: '한 번 더 누르면 지우기',
      onConfirm: () => {
        removeDeck(deck.id);
        onDeleted(deck.id);
      },
    });
    return [
      h(
        'div',
        { class: 'deck-head-main' },
        h('strong', { class: 'deck-head-name' }, deck.name),
        deck.kind === 'rule' ? h('span', { class: 'muted small deck-head-rule' }, ` ${ruleSentence(deck.rule)}`) : '',
        ' ',
        rename,
        ' ',
        del,
      ),
      form,
    ];
  }

  return {
    render(deck) {
      if (!deck) {
        key = null;
        root.hidden = true;
        root.replaceChildren();
        return;
      }
      const next = `${deck.id}|${deck.name}|${deck.kind === 'rule' ? ruleSentence(deck.rule) : ''}`;
      root.hidden = false;
      if (next === key) return;
      key = next;
      root.replaceChildren(...build(deck));
    },
  };
}

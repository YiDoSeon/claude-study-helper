// 오답 메모 칸: 오답 기록 하나에 메모를 쓰고 「남기기」 로 저장한다. 퀴즈 결과 칸과 낱말 상세의 오답 기록이 같이 쓴다.
import { h } from '../dom.js';
import { get } from '../store.js';
import { setMistakeComment } from '../word-mistakes.js';

// mistakeId 의 오답 기록에 메모를 남기는 칸을 만든다. 저장하면 칸 자리에 「메모를 남겼어요.」 와 글을 보인다.
// onSave(글) 은 저장하기 직전에 부른다 (저장하면 저장소 변경으로 화면이 바로 다시 그려질 수 있어서, 다시 그릴 때 쓸 상태를 먼저 바꿀 수 있게 한다).
// 이미 메모가 있으면 그 글이 칸에 미리 들어 있다. 빈 글은 저장하지 않는다.
export function createMistakeNote(mistakeId, { onSave = () => {} } = {}) {
  const box = h('div', { class: 'mistake-note', 'data-mistake': mistakeId });
  const text = h('textarea', { name: 'mistake-note', rows: '2', placeholder: '메모 (무엇과 헷갈렸는지 등)', autocomplete: 'off', 'aria-label': '메모' });
  text.value = get('wordMistakes', mistakeId)?.comment ?? '';
  const save = h('button', { type: 'button', class: 'mistake-note-save' }, '남기기');
  save.addEventListener('click', () => {
    const comment = text.value.trim();
    if (!comment) return;
    onSave(comment);
    if (!setMistakeComment(mistakeId, comment)) return;
    box.replaceChildren(h('p', { class: 'muted small mistake-note-done' }, '메모를 남겼어요.'), h('p', { class: 'mistake-note-text' }, comment));
  });
  box.append(text, h('div', { class: 'actions compact' }, save));
  return box;
}

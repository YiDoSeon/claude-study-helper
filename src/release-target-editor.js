// 릴리스 대상 추가·삭제 칸: GitHub 저장소를 적어 더하고, 더한 저장소를 지운다. release-picker.js 가 칸 아래쪽에 넣는다.
import { h } from './dom.js';
import { tapConfirm } from './tap-confirm.js';
import { releaseTargets, parseRepo, findTarget, addTarget, removeTarget } from './release-targets.js';
import { listVersions } from './release-versions.js';

// onChange(target) 은 목록이 바뀌면 부른다. target 은 방금 더한 대상이고, 지웠으면 없다.
// 돌려주는 값: { element, refresh }. refresh 는 동기화로 목록이 바뀌었을 수 있을 때 부른다.
export function createTargetEditor(onChange) {
  const input = h('input', { id: 'g-release-repo', placeholder: 'GitHub 저장소 주소 또는 owner/name', autocomplete: 'off', 'aria-label': '더할 GitHub 저장소' });
  const add = h('button', { type: 'button', id: 'g-release-add', onclick: submit }, '추가');
  const note = h('p', { class: 'muted small', role: 'status' });
  const rows = h('ul', { class: 'release-targets' });
  const element = h('details', { class: 'release-editor' }, h('summary', {}, '대상 추가·삭제'), h('div', { class: 'release-add' }, input, add), note, rows);

  function refresh() {
    rows.replaceChildren(
      ...releaseTargets().filter((t) => t.custom).map((t) => {
        const button = h('button', { type: 'button' }, '삭제');
        tapConfirm(button, {
          confirmLabel: '한 번 더 누르면 삭제',
          onConfirm: () => {
            removeTarget(t.repo);
            refresh();
            onChange();
          },
        });
        return h('li', {}, h('span', {}, t.repo), button);
      }),
    );
  }

  // 릴리스가 하나도 없는 저장소는 물어볼 것이 없으므로, 목록을 받아 본 뒤에 더한다.
  async function submit() {
    const repo = parseRepo(input.value);
    if (!repo) {
      note.textContent = 'https://github.com/owner/name 이나 owner/name 꼴로 적어 주세요.';
      return;
    }
    const known = findTarget(repo);
    if (known) {
      note.textContent = `${known.name} 은(는) 이미 목록에 있어요.`;
      return;
    }
    add.disabled = true;
    note.textContent = '저장소를 확인하고 있어요…';
    try {
      const { versions } = await listVersions({ id: repo, kind: 'github', repo }, { prerelease: true });
      if (!versions.length) {
        note.textContent = `${repo} 에는 GitHub 릴리스가 없어요. 태그만 쓰는 저장소는 더할 수 없어요.`;
        return;
      }
      const target = addTarget(repo);
      input.value = '';
      note.textContent = `${repo} 를 더했어요.`;
      refresh();
      onChange(target);
    } catch (err) {
      note.textContent = err?.message?.includes('GitHub') ? err.message : 'GitHub 에 연결하지 못했어요.';
    } finally {
      add.disabled = false;
    }
  }

  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    if (!add.disabled) submit();
  });
  refresh();
  return { element, refresh };
}

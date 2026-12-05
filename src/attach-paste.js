// 붙여넣기 (Ctrl+V): 클립보드의 스크린샷·복사한 파일을 지금 보이는 입력 칸 (묻기·대화·더 물어보기) 에 붙인다.
// 입력 칸에 커서가 없어도 (대화 내용을 누른 뒤 등) 받는다. 글만 붙여넣을 때와 다른 입력 칸에 붙여넣을 때는 건드리지 않는다.
import { expandDock } from './dock-toggle.js';
import { activeTarget } from './attach-targets.js';

let installed = false;

// 클립보드의 파일들. 브라우저에 따라 스크린샷이 files 에 없고 items 에만 있어서 둘 다 본다.
function pastedFiles(data) {
  const files = [...(data?.files ?? [])];
  if (files.length) return files;
  return [...(data?.items ?? [])]
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter(Boolean);
}

export function installPasteHandler() {
  if (installed) return;
  installed = true;
  document.addEventListener('paste', (event) => {
    const target = activeTarget();
    if (!target) return;
    const el = event.target;
    if (el?.closest?.('input, textarea, [contenteditable]') && !target.form.contains(el)) return;
    const files = pastedFiles(event.clipboardData);
    if (!files.length) return;
    event.preventDefault();
    expandDock();
    target.add(files);
    target.focus();
  });
}

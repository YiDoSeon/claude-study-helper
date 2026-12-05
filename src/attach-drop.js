// 파일 끌어 놓기: 화면 어디에 놓아도 지금 보이는 입력 칸 (묻기·대화·더 물어보기) 에 붙인다. 끄는 동안 안내 막을 띄운다.
// 붙일 칸이 없는 화면에 놓으면 브라우저가 파일을 열어 앱을 떠나지 않게 막기만 한다. 글을 끌어 놓을 때는 건드리지 않는다.
import { h } from './dom.js';
import { expandDock } from './dock-toggle.js';

const targets = []; // { form, add(files), focus() }
let overlay = null;
let depth = 0; // dragenter 와 dragleave 의 차. 안쪽 요소를 지날 때마다 둘 다 오므로 0 이 되면 창 밖으로 나간 것이다.

const hasFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');
// 지금 보이는 입력 칸. 숨긴 화면이나 닫힌 더 물어보기 칸 (조상에 hidden) 은 뺀다.
const activeTarget = () => targets.find((t) => t.form.isConnected && !t.form.closest('[hidden]'));

function showOverlay(on) {
  if (!overlay) {
    overlay = h('div', { class: 'drop-overlay', hidden: true, 'aria-hidden': 'true' }, h('p', { class: 'drop-overlay-text' }));
    document.body.append(overlay);
  }
  const target = on && activeTarget();
  overlay.classList.toggle('blocked', on && !target);
  overlay.firstChild.textContent = target ? '놓으면 질문에 붙어요' : '이 화면에서는 파일을 붙일 수 없어요 (묻기·대화·더 물어보기 칸에서 붙여요)';
  overlay.hidden = !on;
}

function install() {
  document.addEventListener('dragenter', (event) => {
    if (!hasFiles(event)) return;
    depth += 1;
    showOverlay(true);
  });
  document.addEventListener('dragleave', (event) => {
    if (!hasFiles(event)) return;
    depth = Math.max(0, depth - 1);
    if (!depth) showOverlay(false);
  });
  document.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = activeTarget() ? 'copy' : 'none';
  });
  document.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth = 0;
    showOverlay(false);
    const target = activeTarget();
    const files = event.dataTransfer.files;
    if (!target || !files?.length) return;
    expandDock();
    target.add(files);
    target.focus();
  });
}

// 입력 칸 하나를 등록한다. 처음 등록할 때 문서에 끌어 놓기 처리를 단다.
export function registerDropTarget(target) {
  if (!targets.length) install();
  targets.push(target);
}

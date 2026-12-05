// 질문에 붙인 파일을 칩으로 보여 준다. 사진은 작은 그림 (누르면 크게), PDF·글 파일은 누르면 내려받는 이름.
// 입력 칸의 붙일 파일 목록 (attach-picker.js) 과 대화 말풍선·기록 상세가 같이 쓴다.
import { h } from './dom.js';
import { resolveFile, sizeLabel } from './attachments.js';

const ICONS = { image: '🖼', pdf: '📄', text: '📝' };

function fromBase64(b64) {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// 파일을 내려받는다. 앱 출처에서 열리지 않게 octet-stream 으로 만든다.
function download(full) {
  const bytes = full.kind === 'text' ? new TextEncoder().encode(full.data) : fromBase64(full.data);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const a = h('a', { href: url, download: full.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function chip(file, onRemove) {
  const full = resolveFile(file);
  const label = `${file.name} (${sizeLabel(file.size ?? full?.size ?? 0)})`;
  let main;
  if (!full) {
    main = h('span', { class: 'file-chip-name missing', title: '다른 기기에서 아직 받아 오지 않았거나 지운 파일이에요' }, `${ICONS[file.kind] ?? '📎'} ${label} · 이 기기에 없음`);
  } else if (full.kind === 'image') {
    const img = h('img', { class: 'file-thumb', alt: file.name, src: `data:${full.mediaType};base64,${full.data}` });
    main = h('button', { type: 'button', class: 'file-chip-image', title: `${label} · 누르면 크게`, onclick: (e) => e.currentTarget.classList.toggle('open') }, img);
  } else {
    main = h('button', { type: 'button', class: 'file-chip-name', title: '누르면 내려받아요', onclick: () => download(full) }, `${ICONS[full.kind]} ${label}`);
  }
  const remove = onRemove && h('button', { type: 'button', class: 'file-chip-remove', 'aria-label': `${file.name} 빼기`, onclick: () => onRemove(file) }, '×');
  return h('span', { class: `file-chip ${file.kind}` }, main, remove);
}

// files: 첨부 항목이나 참조 목록. onRemove 가 있으면 칩마다 빼기 버튼을 단다.
export function fileChips(files, { onRemove } = {}) {
  return h('div', { class: 'file-chips' }, ...files.map((f) => chip(f, onRemove)));
}

// 말풍선 (appendBubble 이 돌려준 body) 의 글 위에 파일 칩을 단다. 파일이 없으면 아무것도 하지 않는다.
export function appendBubbleFiles(body, files) {
  if (!files?.length) return;
  body.before(fileChips(files));
}

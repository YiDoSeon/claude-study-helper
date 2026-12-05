// 파일을 받을 입력 칸 목록 (묻기·대화·더 물어보기). 끌어 놓기 (attach-drop.js) 와 붙여넣기 (attach-paste.js) 가
// 화면 전체에서 받은 파일을 지금 보이는 칸에 넘길 때 쓴다.

const targets = []; // { form, add(files), focus() }

export function registerAttachTarget(target) {
  targets.push(target);
}

// 지금 보이는 입력 칸. 숨긴 화면이나 닫힌 더 물어보기 칸 (조상에 hidden) 은 뺀다.
export const activeTarget = () => targets.find((t) => t.form.isConnected && !t.form.closest('[hidden]'));

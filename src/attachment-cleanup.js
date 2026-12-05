// 붙인 파일 정리: 어느 대화 (chats.history[].files) 나 문제의 더 물어보기 (records.tutor[].files) 에서도 가리키지 않는 파일을 지운다.
// 다른 기기의 대화가 아직 동기화되지 않았을 수 있어, 만든 지 GRACE_MS 가 지난 파일만 지운다. 앱을 열 때 한 번 부른다.
import { list, remove } from './store.js';
import { COLLECTION } from './attachments.js';

const GRACE_MS = 7 * 86400000;

// 가리키는 파일 id 들.
function referencedIds() {
  const ids = new Set();
  const addPairs = (pairs) => {
    for (const t of pairs ?? []) for (const f of t.files ?? []) ids.add(f.id);
  };
  for (const c of list('chats')) addPairs(c.history);
  for (const r of list('records')) addPairs(r.tutor);
  return ids;
}

// 지운 파일 수를 돌려준다.
export function cleanupAttachments(now = Date.now()) {
  const used = referencedIds();
  let removed = 0;
  for (const file of list(COLLECTION)) {
    if (used.has(file.id) || now - (file.at ?? now) < GRACE_MS) continue;
    remove(COLLECTION, file.id);
    removed += 1;
  }
  return removed;
}

// 「외우기」 탭 아래의 하루 새 낱말 한도 칸: 켜기·끄기 체크와 개수 칸. 값은 동기화되는 wordSettings 에 저장한다 (word-daily.js).
import { $ } from '../dom.js';
import { loadNewLimit, saveNewLimit, isValidNewCount, MAX_NEW_LIMIT } from '../word-daily.js';

// 칸의 값이 바뀌면 onChange() 를 부른다. 개수 칸이 1~100 의 정수가 아니면 저장하지 않는다.
export function createLimitField({ onChange }) {
  const on = $('#w-limit-on');
  const count = $('#w-limit-count');
  count.max = String(MAX_NEW_LIMIT);
  let limit = loadNewLimit();

  function sync() {
    on.checked = limit.on;
    count.value = String(limit.count);
    count.disabled = !limit.on;
  }

  function commit(next) {
    limit = next;
    saveNewLimit(limit);
    count.disabled = !limit.on;
    onChange();
  }

  on.addEventListener('change', () => commit({ ...limit, on: on.checked }));
  const typed = () => {
    const text = count.value.trim();
    const n = Number(text);
    if (!/^\d+$/.test(text) || !isValidNewCount(n)) return;
    if (n !== limit.count) commit({ ...limit, count: n });
  };
  count.addEventListener('input', typed);
  count.addEventListener('change', () => {
    typed();
    count.value = String(limit.count); // 잘못 쓴 값은 저장된 값으로 되돌린다.
  });
  sync();
  // 다른 기기에서 받은 값을 칸에 반영한다. 숫자를 쓰는 중에는 건드리지 않는다.
  return {
    refresh() {
      limit = loadNewLimit();
      if (document.activeElement !== count) sync();
    },
  };
}

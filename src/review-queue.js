// 복습 탭에서 고른 목록을 차례로 또는 섞어서 푸는 대기열. 시작할 때의 목록을 그대로 담아 두고,
// 푸는 동안 예정일이 바뀌어도 순서는 그대로 간다. 그사이 빠졌거나 지워진 개념은 건너뛴다.
import { get } from './store.js';

let ids = [];
let index = 0;

// Fisher-Yates. rand 는 테스트에서 바꿔 끼운다.
export function shuffled(list, rand = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function startQueue(list) {
  ids = [...list];
  index = 0;
}

export function clearQueue() {
  ids = [];
  index = 0;
}

export const queueActive = () => ids.length > 0;

// 아직 목록에 있는 다음 개념. 없으면 null 이고 대기열을 비운다.
export function takeNext() {
  while (index < ids.length) {
    const item = get('reviews', ids[index++]);
    if (item && !item.done) return item;
  }
  clearQueue();
  return null;
}

// 지금 푸는 개념이 몇 번째인지. 대기열이 없으면 null.
export const queueProgress = () => (ids.length ? { at: index, total: ids.length } : null);

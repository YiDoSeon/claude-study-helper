// 복습 탭 목록 위의 「차례로 풀기」·「섞어서 풀기」 버튼. 검색, 필터, 정렬을 거쳐 지금 보이는 개념들을 그 순서대로 또는 섞어서 넘긴다.
import { h } from '../dom.js';
import { shuffled } from '../review-queue.js';

// onStart(ids) : 풀 순서의 복습 id 배열. setItems(items) 로 지금 보이는 개념을 알려 준다.
export function createQueueBar(container, { onStart }) {
  let ids = [];
  const inOrder = h('button', { type: 'button', onclick: () => onStart([...ids]) });
  const mixed = h('button', { type: 'button', onclick: () => onStart(shuffled(ids)) });
  container.replaceChildren(inOrder, mixed);

  function setItems(items) {
    ids = items.map((item) => item.id);
    container.hidden = ids.length === 0;
    inOrder.textContent = `목록 ${ids.length}개 차례로 풀기`;
    mixed.textContent = '섞어서 풀기';
    mixed.hidden = ids.length < 2;
  }
  return { setItems };
}

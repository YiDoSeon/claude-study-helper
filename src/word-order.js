// 낱말 배열 문제 (type: word_order): 섞인 낱말 조각을 눌러 문장을 만드는 칸. 키보드 없이 답한다.
import { h } from './dom.js';

// 조각 순서를 섞는다. 조각이 둘 이상이면 정답 순서와 다르게 섞는다.
function shuffled(count) {
  const order = [...Array(count).keys()];
  for (let tries = 0; tries < 10; tries++) {
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (count < 2 || order.some((v, i) => v !== i)) break;
  }
  return order;
}

// 만든 조각 배열을 답 글로 잇는다. 영어는 띄어 쓰고, 일본어와 중국어는 붙여 쓴다.
export function joinTiles(pieces, lang) {
  return pieces.join(lang === 'en' ? ' ' : '');
}

// 놓은 조각이 정답 순서 (question.tiles) 와 같은지. 다르면 다른 순서도 맞을 수 있어 모델이 채점한다.
export const matchesTiles = (question, pieces) =>
  pieces.length === question.tiles.length && pieces.every((p, i) => p === question.tiles[i]);

// container 에 「만든 문장」 줄과 조각 줄을 채운다. 조각을 누르면 문장 끝에 붙고, 문장의 조각을 누르면 되돌아간다.
// decoys 는 문장에 쓰지 않는 함정 조각이다 (word-order-decoys.js). 있으면 같이 섞고 안내 줄을 보인다.
// initial (조각 글 배열) 이 있으면 그 순서로 놓은 채 시작한다. onChange(complete) 는 놓을 때마다 부른다.
// complete 는 제출해도 되는지다. 함정이 없으면 다 놓았을 때, 있으면 쓸 개수가 드러나지 않게 하나라도 놓았을 때 true 다.
// 돌려주는 값: pieces() 는 놓은 조각 글, lock() 은 더 못 바꾸게 막는다.
export function createWordOrder(container, rightTiles, { decoys = [], initial = [], onChange = () => {} } = {}) {
  const tiles = [...rightTiles, ...decoys];
  const order = shuffled(tiles.length);
  const placed = [];
  for (const text of initial) {
    const i = order.find((k) => tiles[k] === text && !placed.includes(k));
    if (i !== undefined) placed.push(i);
  }
  let locked = false;
  const answer = h('div', { class: 'word-answer', 'aria-label': '만든 문장' });
  const pool = h('div', { class: 'word-pool', 'aria-label': '낱말 조각' });

  function tile(i, onclick, extra = '') {
    return h('button', { type: 'button', class: `tile ${extra}`.trim(), disabled: locked, onclick }, tiles[i]);
  }

  function render() {
    answer.replaceChildren(
      ...(placed.length
        ? placed.map((i, k) => tile(i, () => { placed.splice(k, 1); changed(); }))
        : [h('span', { class: 'muted small' }, '아래 조각을 순서대로 눌러 주세요')]),
    );
    // 놓은 조각은 자리를 남겨 두어 다른 조각이 움직이지 않게 한다.
    pool.replaceChildren(
      ...order.map((i) =>
        placed.includes(i)
          ? h('button', { type: 'button', class: 'tile used', disabled: true, 'aria-hidden': 'true' }, tiles[i])
          : tile(i, () => { placed.push(i); changed(); }),
      ),
    );
  }

  function changed() {
    render();
    onChange(decoys.length ? placed.length > 0 : placed.length === tiles.length);
  }

  const note = decoys.length
    ? [h('p', { class: 'word-decoy-note muted small' }, '쓰지 않는 조각도 섞여 있어요. 필요한 조각만 놓고 제출하세요.')]
    : [];
  container.replaceChildren(answer, ...note, pool);
  render();
  return {
    pieces: () => placed.map((i) => tiles[i]),
    lock() {
      locked = true;
      render();
    },
  };
}

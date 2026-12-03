// 안쪽 스크롤 칸이 위나 아래 끝에서 휠을 더 받으면 페이지가 따라 움직이지 않게 막는다 (문서 단위 리스너 하나).

function canScroll(el, vertical) {
  const style = getComputedStyle(el);
  const overflow = vertical ? style.overflowY : style.overflowX;
  if (overflow !== 'auto' && overflow !== 'scroll') return false;
  return vertical ? el.scrollHeight > el.clientHeight : el.scrollWidth > el.clientWidth;
}

// 휠이 향하는 쪽 끝에 이미 닿은 가장 가까운 스크롤 칸이 있으면 true. 스크롤 칸이 없으면 false.
export function atScrollEdge(target, deltaX, deltaY) {
  const vertical = Math.abs(deltaY) >= Math.abs(deltaX);
  const delta = vertical ? deltaY : deltaX;
  if (!delta) return false;
  for (let el = target; el && el !== document.documentElement; el = el.parentElement) {
    if (!canScroll(el, vertical)) continue;
    if (vertical) return delta > 0 ? el.scrollTop + el.clientHeight >= el.scrollHeight - 1 : el.scrollTop <= 0;
    return delta > 0 ? el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 : el.scrollLeft <= 0;
  }
  return false;
}

let installed = false;
export function installWheelGuard() {
  if (installed) return;
  installed = true;
  document.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey) return;
      if (atScrollEdge(event.target, event.deltaX, event.deltaY)) event.preventDefault();
    },
    { passive: false },
  );
}

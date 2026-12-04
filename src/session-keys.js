// 카드·퀴즈 세션의 키보드 단축키: 세션 칸이 보일 때만 키를 handler 에 넘긴다.
// 글을 쓰는 칸 (오답 메모 등) 에서 누른 키와 Ctrl·Alt·Meta 를 같이 누른 키는 넘기지 않는다.
// 버튼에 포커스가 있을 때의 Enter·Space 는 브라우저가 그 버튼을 누르므로 넘기지 않는다 (두 번 눌리지 않게).

const isTyping = (el) => Boolean(el?.closest?.('input, textarea, select, [contenteditable="true"]'));
const isButton = (el) => Boolean(el?.closest?.('button:not(:disabled), a[href]'));

// 세션은 한 번에 하나만 열린다. 새로 걸면 앞 세션의 단축키를 뗀다 (끝나는 길을 빠뜨려도 두 세션이 같이 키를 받지 않게).
let unbindLast = () => {};

// el 과 조상 중 hidden 인 것이 없고 문서에 붙어 있으면 보인다고 본다.
function isShown(el) {
  if (!el.isConnected) return false;
  for (let n = el; n; n = n.parentElement) if (n.hidden) return false;
  return true;
}

// handler(key) 가 true 를 돌려주면 그 키의 기본 동작 (Space 의 화면 내리기 등) 을 막는다. 돌려주는 함수를 부르면 단축키를 뗀다.
export function bindSessionKeys(container, handler) {
  const onKey = (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    if (isTyping(event.target) || !isShown(container)) return;
    if ((event.key === 'Enter' || event.key === ' ') && isButton(event.target)) return;
    if (handler(event.key)) event.preventDefault();
  };
  unbindLast();
  document.addEventListener('keydown', onKey);
  const unbind = () => document.removeEventListener('keydown', onKey);
  unbindLast = unbind;
  return unbind;
}

// 화면마다 바뀌는 단축키 표. set({ Enter, ArrowLeft, '1', … }) 로 바꾼다. Space 는 Enter 와 같게 본다.
// 돌려주는 것: set(map), unbind()
export function createKeyMap(container) {
  let map = {};
  const unbind = bindSessionKeys(container, (key) => {
    const run = map[key === ' ' ? 'Enter' : key];
    if (!run) return false;
    run();
    return true;
  });
  return {
    set(next) {
      map = next;
    },
    unbind,
  };
}

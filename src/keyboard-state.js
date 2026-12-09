// 화면 키보드가 올라와 있는지 재서 body 에 keyboard-open 클래스를 단다. style.css 가 이 클래스로 하단 탭을 숨긴다.
// ui.html 의 interactive-widget=resizes-content 때문에 키보드가 올라오면 window.innerHeight 가 키보드만큼 준다.
// 글 칸에 포커스가 있고 innerHeight 가 이 폭에서 본 가장 큰 높이의 KEYBOARD_RATIO 보다 작으면 올라와 있다고 본다.
// 포커스만 보지 않는 까닭: Android 는 뒤로 가기로 키보드를 내려도 글 칸의 포커스가 남는다.
const KEYBOARD_RATIO = 0.8;
const NOT_TEXT = ['checkbox', 'radio', 'range', 'file', 'button', 'submit', 'reset', 'color', 'image'];

function isTextField(el) {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName === 'INPUT') return !NOT_TEXT.includes(el.type);
  return el.isContentEditable === true;
}

export function watchKeyboard() {
  let width = 0;
  let fullHeight = 0;

  function update() {
    // 폭이 바뀌면 (화면을 돌리면) 높이를 처음부터 다시 잰다.
    if (window.innerWidth !== width) {
      width = window.innerWidth;
      fullHeight = 0;
    }
    fullHeight = Math.max(fullHeight, window.innerHeight);
    const open = isTextField(document.activeElement) && window.innerHeight < fullHeight * KEYBOARD_RATIO;
    document.body.classList.toggle('keyboard-open', open);
  }

  // focusout 이 불릴 때는 activeElement 가 아직 바뀌지 않았을 수 있어 한 번 미룬다.
  const later = () => setTimeout(update, 0);
  window.addEventListener('resize', update);
  document.addEventListener('focusin', later);
  document.addEventListener('focusout', later);
  update();
}

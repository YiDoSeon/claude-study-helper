// 좁은 화면에서 떠 있는 버튼 줄 (chat-nav.js 의 .chat-nav) 을 「⋯」 버튼 하나로 접는다. 버튼들이 본문을 가리지 않게 한다.
// 접고 펴는 상태는 .chat-nav 의 open 클래스다. 화면 폭에 따라 보일지는 style.css 가 정하므로 넓은 화면에서는 아무것도 바뀌지 않는다.
// 바깥을 누르거나, 뒤로 가기·앞으로 가기를 하거나, 열려 있던 창이 모두 닫히면 다시 접는다.
import { h } from './dom.js';

export function attachNavFold(nav) {
  const more = h('button', { type: 'button', class: 'chat-nav-more', title: '도구 펴기', 'aria-expanded': 'false', hidden: true, onclick: toggle }, '⋯');
  nav.append(more);

  function setOpen(open) {
    nav.classList.toggle('open', open);
    more.setAttribute('aria-expanded', String(open));
    more.title = open ? '도구 접기' : '도구 펴기';
  }

  function toggle() {
    setOpen(!nav.classList.contains('open'));
  }

  const buttons = () => [...nav.children].filter((el) => el.tagName === 'BUTTON' && el !== more);
  const panelOpen = () => [...nav.querySelectorAll('.chat-nav-panel')].some((panel) => !panel.hidden);

  // 다른 버튼이 하나도 보이지 않으면 「⋯」 도 숨긴다. 창이 열려 있다가 모두 닫히면 접는다.
  // hidden 은 바뀔 때만 넣는다. 같은 값을 넣어도 MutationObserver 가 다시 불려 끝없이 돈다.
  let wasPanelOpen = false;
  function update() {
    const hide = !buttons().some((button) => !button.hidden);
    if (more.hidden !== hide) more.hidden = hide;
    if (more.hidden) setOpen(false);
    const open = panelOpen();
    if (wasPanelOpen && !open) setOpen(false);
    wasPanelOpen = open;
  }

  new MutationObserver(update).observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('click', (event) => {
    if (!nav.contains(event.target)) setOpen(false);
  });
  window.addEventListener('popstate', () => setOpen(false));
  update();
}

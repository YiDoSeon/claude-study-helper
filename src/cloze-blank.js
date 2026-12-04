// 빈칸 문장의 빈칸 표시: renderMarkdown 으로 넣은 글에서 「＿」 가 이어진 곳을 길이가 일정한 밑줄 칸 하나로 바꾼다.
// 「＿＿」 를 글자로 두면 「_ _」 처럼 두 칸으로 보여 낱말이 둘 들어가는 것처럼 읽힌다. 칸 폭은 답 길이와 상관없이 같다.
import { h } from './dom.js';

const BLANK_RUN = /＿+/g;

// el 안의 글 노드를 돌며 빈칸을 바꾼다. 요소는 이 함수가 만든 것만 넣는다.
export function markBlanks(el) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const targets = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (BLANK_RUN.test(node.nodeValue)) targets.push(node);
    BLANK_RUN.lastIndex = 0;
  }
  for (const node of targets) {
    const parts = node.nodeValue.split(BLANK_RUN);
    const pieces = [];
    parts.forEach((text, i) => {
      if (i > 0) pieces.push(h('span', { class: 'cloze-blank', role: 'img', 'aria-label': '빈칸' }));
      if (text) pieces.push(document.createTextNode(text));
    });
    node.replaceWith(...pieces);
  }
  return el;
}

// 「단어」 화면의 카드로 외우기: 앞면은 낱말과 🔊, 「뜻 보기」 를 누르면 읽는 법·뜻·예문, 「알았어요 / 몰랐어요」 로 넘긴다.
// 몰랐던 카드는 이번 차례 끝에 한 번 더 나온다. 카드를 넘길 때는 API 를 부르지 않는다.
import { h } from './dom.js';
import { renderMarkdown } from './markdown.js';
import { canSpeak, speakButton } from './speech.js';
import { markKnown, markForgot } from './words.js';
import { get } from './store.js';

// 예문은 발음 표시로 감싸 🔊 를 붙인다 (speech.js).
function exampleBlock(word) {
  if (!word.example) return '';
  const el = h('div', { class: 'md word-example' });
  const safe = /[{}\n]/.test(word.example) ? word.example : `{{${word.lang}:${word.example}}}`;
  renderMarkdown(el, `${safe}${word.exampleMeaning ? `\n\n${word.exampleMeaning}` : ''}`);
  return el;
}

export function wordFront(word) {
  return h('div', { class: 'word-front' }, h('span', { class: 'word-text', lang: word.lang }, word.word), canSpeak() ? speakButton(word.word, word.lang) : '');
}

export function wordBack(word) {
  return h(
    'div',
    { class: 'word-back' },
    word.reading ? h('p', { class: 'word-reading' }, word.reading) : '',
    h('p', { class: 'word-meaning' }, word.meaning),
    exampleBlock(word),
  );
}

// container 에 카드를 하나씩 그린다. words 는 이번에 볼 낱말이다. onDone({ known, forgot }) 은 다 보거나 그만둘 때 부른다.
export function runCards(container, words, { onDone }) {
  const queue = [...words];
  const retried = new Set(); // 이번 차례에 한 번 더 넣은 낱말 id
  let known = 0;
  let forgot = 0;

  function finish() {
    container.replaceChildren(
      h('p', {}, `다 봤어요. 알았어요 ${known}개, 몰랐어요 ${forgot}개.`),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => onDone({ known, forgot }) }, '닫기')),
    );
  }

  function show() {
    const word = queue.shift();
    if (!word) {
      finish();
      return;
    }
    const answer = h('div', { class: 'word-answer-area' });
    const reveal = h('button', { type: 'button', class: 'primary word-reveal' }, '뜻 보기');
    const decide = (ok) => {
      // 한 번 더 나온 카드는 앞에서 「몰랐어요」 로 바뀐 값을 써야 하므로 저장소에서 다시 읽는다.
      const latest = get('words', word.id) ?? word;
      if (ok) {
        markKnown(latest);
        known += 1;
      } else {
        markForgot(latest);
        forgot += 1;
        if (!retried.has(word.id)) {
          retried.add(word.id);
          queue.push(word);
        }
      }
      show();
    };
    reveal.addEventListener('click', () => {
      answer.replaceChildren(
        wordBack(word),
        h(
          'div',
          { class: 'actions word-decide' },
          h('button', { type: 'button', onclick: () => decide(false) }, '몰랐어요'),
          h('button', { type: 'button', class: 'primary', onclick: () => decide(true) }, '알았어요'),
        ),
      );
    });
    answer.append(reveal);
    container.replaceChildren(
      h(
        'div',
        { class: 'word-session-head' },
        h('span', { class: 'muted small' }, `남은 카드 ${queue.length + 1}장`),
        h('button', { type: 'button', class: 'link', onclick: finish }, '그만하기'),
      ),
      h('div', { class: 'word-card' }, wordFront(word), answer),
    );
  }

  show();
}

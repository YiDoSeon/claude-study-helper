// 「단어」 화면의 카드로 외우기: 앞면은 낱말과 🔊, 「뜻 보기」 를 누르면 읽는 법·뜻·예문, 「알았어요 / 몰랐어요」 로 넘긴다.
// 몰랐던 카드는 이번 차례 끝에 한 번 더 나온다. 카드를 넘길 때는 API 를 부르지 않는다.
// 단계가 2 이상 짝수 (2, 4, 6) 인 낱말은 뒤 방향 카드다: 앞면에 뜻을 보이고, 「낱말 보기」 를 누르면 낱말·읽는 법·예문을 보인다.
import { h } from './dom.js';
import { renderMarkdown } from './markdown.js';
import { canSpeak, speakButton } from './speech.js';
import { markKnown, markForgot, progressOf } from './word-progress.js';
import { latestMnemonic } from './word-studies.js';

export const isReverseStep = (step) => step >= 2 && step % 2 === 0;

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

// 헷갈리는 말 줄 (국어 낱말, 값이 있을 때만).
const confusableLine = (word) => (word.confusable ? h('p', { class: 'word-confusable' }, `헷갈리는 말: ${word.confusable}`) : '');

// 기억 고리 줄 (가장 최근 기록이 있을 때만). 일반 글로 넣는다. 낱말 상세는 따로 칸이 있어 mnemonic: false 로 뺀다.
function mnemonicLine(word) {
  const latest = latestMnemonic(word.id);
  return latest ? h('p', { class: 'word-mnemonic' }, `기억 고리: ${latest.result.text}`) : '';
}

// 국어 낱말은 reading 칸에 한자가 들어 있고 exampleMeaning 이 빈 글이라 같은 코드로 그려진다.
export function wordBack(word, { mnemonic = true } = {}) {
  return h(
    'div',
    { class: 'word-back' },
    word.reading ? h('p', { class: 'word-reading' }, word.reading) : '',
    h('p', { class: 'word-meaning' }, word.meaning),
    exampleBlock(word),
    confusableLine(word),
    mnemonic ? mnemonicLine(word) : '',
  );
}

// 뒤 방향 카드의 앞면: 뜻.
function reverseFront(word) {
  return h('div', { class: 'word-front reverse-front' }, h('p', { class: 'muted small' }, '뜻을 보고 낱말을 떠올려 보세요'), h('span', { class: 'word-meaning-stem' }, word.meaning));
}

// 뒤 방향 카드의 뒷면: 낱말·🔊·읽는 법·예문.
function reverseBack(word) {
  return h('div', { class: 'word-back' }, wordFront(word), word.reading ? h('p', { class: 'word-reading' }, word.reading) : '', exampleBlock(word), confusableLine(word), mnemonicLine(word));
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
    const reverse = isReverseStep(progressOf(word).step);
    const reveal = h('button', { type: 'button', class: 'primary word-reveal' }, reverse ? '낱말 보기' : '뜻 보기');
    const decide = (ok) => {
      // 진도는 mark 함수가 저장소에서 읽으므로, 한 번 더 나온 카드도 앞에서 「몰랐어요」 로 바뀐 값에서 이어진다.
      if (ok) {
        markKnown(word);
        known += 1;
      } else {
        markForgot(word);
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
        reverse ? reverseBack(word) : wordBack(word),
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
      h('div', { class: reverse ? 'word-card word-card-reverse' : 'word-card' }, reverse ? reverseFront(word) : wordFront(word), answer),
    );
  }

  show();
}

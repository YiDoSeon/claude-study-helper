// 「단어」 화면의 「외우기」 탭: 오늘 외울 단어 수, 복습 예정일별 개수, 카드·퀴즈 시작, 오늘 본 낱말 다시 보기.
import { $, h } from '../dom.js';
import { progressOf, dueAmong, dueByDay, seenToday, dayStart } from '../word-progress.js';
import { wordsOfLangs } from '../word-langs.js';

const PREVIEW = 20;

// ctx: { langs(), busy(), openCards(words, note), openQuiz(words) }
export function createStudyPane(ctx) {
  const pick = () => wordsOfLangs(ctx.langs());

  function dayLabel(day, count, now) {
    if (day === dayStart(now)) return `오늘 차례 ${count}개`;
    const d = new Date(day);
    return `${d.getMonth() + 1}월 ${d.getDate()}일 차례 ${count}개`;
  }

  function startCards() {
    const all = pick();
    let words = dueAmong(all);
    let note = '';
    if (!words.length) {
      words = [...all].sort((a, b) => progressOf(a).step - progressOf(b).step).slice(0, PREVIEW);
      if (!words.length) return;
      note = '오늘 외울 단어는 다 외웠어요. 단계가 낮은 단어를 미리 보여 줘요. 미리 본 카드는 단계가 오르지 않아요.';
    }
    ctx.openCards(words, note);
  }

  function startQuiz() {
    ctx.openQuiz(pick());
  }

  function render() {
    const now = Date.now();
    const all = pick();
    const due = dueAmong(all, now);
    const busy = ctx.busy();
    $('#w-summary').textContent = `오늘 외울 단어 ${due.length}개 · 단어장 ${all.length}개`;
    $('#w-cards').disabled = busy || all.length === 0;
    $('#w-quiz').disabled = busy || all.length === 0;
    const days = dueByDay(all, now);
    const box = $('#w-due-days');
    box.hidden = days.length < 2;
    box.replaceChildren(
      ...(days.length < 2
        ? []
        : days.map((g) =>
            h(
              'li',
              { class: 'word-due-row', 'data-day': g.day },
              h('span', {}, dayLabel(g.day, g.words.length, now)),
              h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => ctx.openCards(g.words, '') }, '이것만 보기'),
            ),
          )),
    );
    const seen = seenToday(all, now);
    $('#w-seen').hidden = seen.length === 0;
    $('#w-seen-text').textContent = `오늘 본 낱말 ${seen.length}개`;
    $('#w-seen-btn').disabled = busy;
    $('#w-seen-btn').onclick = () => ctx.openCards(seenToday(pick()), '');
  }

  $('#w-cards').addEventListener('click', startCards);
  $('#w-quiz').addEventListener('click', startQuiz);
  return { render };
}

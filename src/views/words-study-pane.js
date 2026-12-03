// 「단어」 화면의 「외우기」 탭: 오늘 외울 단어 수, 새 낱말 줄과 복습 예정일별 개수, 카드·퀴즈 시작, 오늘 본 낱말 다시 보기.
// 오늘 외울 낱말은 하루 새 낱말 한도를 따른다 (word-daily.js).
import { $, h } from '../dom.js';
import { progressOf, dueByDay, seenToday, dayStart } from '../word-progress.js';
import { todayPlan } from '../word-daily.js';
import { wordsOfLangs } from '../word-langs.js';
import { createLimitField } from './words-limit-field.js';

const PREVIEW = 20;

// ctx: { langs(), busy(), openCards(words, note), openQuiz(words), onLimitChange() }
export function createStudyPane(ctx) {
  const pick = () => wordsOfLangs(ctx.langs());

  function dayLabel(day, count, now) {
    if (day === dayStart(now)) return `오늘 차례 ${count}개`;
    const d = new Date(day);
    return `${d.getMonth() + 1}월 ${d.getDate()}일 차례 ${count}개`;
  }

  function summaryText(plan, total) {
    const parts = [`오늘 외울 단어 ${plan.queue.length}개${plan.fresh.length ? ` (새 낱말 ${plan.fresh.length}개)` : ''}`];
    if (plan.waiting.length) parts.push(`기다리는 새 낱말 ${plan.waiting.length}개`);
    parts.push(`단어장 ${total}개`);
    return parts.join(' · ');
  }

  function startCards() {
    const all = pick();
    let words = todayPlan(all).queue;
    let note = '';
    if (!words.length) {
      words = [...all].sort((a, b) => progressOf(a).step - progressOf(b).step).slice(0, PREVIEW);
      if (!words.length) return;
      note = '오늘 외울 단어는 다 외웠어요. 단계가 낮은 단어를 미리 보여 줘요. 미리 본 카드는 단계가 오르지 않아요.';
    }
    ctx.openCards(words, note);
  }

  // 오늘 외울 낱말로 퀴즈를 낸다. 오늘 차례가 없으면 단계가 낮은 낱말부터 내도록 모든 낱말을 넘긴다.
  function startQuiz() {
    const all = pick();
    const queue = todayPlan(all).queue;
    ctx.openQuiz(queue.length ? queue : all);
  }

  function render() {
    const now = Date.now();
    const all = pick();
    const plan = todayPlan(all, now);
    const busy = ctx.busy();
    $('#w-summary').textContent = summaryText(plan, all.length);
    $('#w-cards').disabled = busy || all.length === 0;
    $('#w-quiz').disabled = busy || all.length === 0;
    // 날짜 줄은 새 낱말을 빼고 센다. 오늘 줄에 들어갈 새 낱말은 따로 「새 낱말 X개」 줄로 보인다.
    const days = dueByDay(all, now);
    const rows = days.map((g) => ({ attr: { 'data-day': g.day }, text: dayLabel(g.day, g.words.length, now), words: g.words }));
    if (plan.fresh.length) rows.push({ attr: { 'data-new': '1' }, text: `새 낱말 ${plan.fresh.length}개`, words: plan.fresh });
    const show = days.length >= 2 || (days.length >= 1 && plan.fresh.length > 0);
    const box = $('#w-due-days');
    box.hidden = !show;
    box.replaceChildren(
      ...(show
        ? rows.map((r) =>
            h(
              'li',
              { class: 'word-due-row', ...r.attr },
              h('span', {}, r.text),
              h('button', { type: 'button', class: 'link', disabled: busy, onclick: () => ctx.openCards(r.words, '') }, '이것만 보기'),
            ),
          )
        : []),
    );
    const seen = seenToday(all, now);
    $('#w-seen').hidden = seen.length === 0;
    $('#w-seen-text').textContent = `오늘 본 낱말 ${seen.length}개`;
    $('#w-seen-btn').disabled = busy;
    $('#w-seen-btn').onclick = () => ctx.openCards(seenToday(pick()), '');
  }

  $('#w-cards').addEventListener('click', startCards);
  $('#w-quiz').addEventListener('click', startQuiz);
  const limitField = createLimitField({ onChange: ctx.onLimitChange });
  return {
    render() {
      limitField.refresh();
      render();
    },
  };
}

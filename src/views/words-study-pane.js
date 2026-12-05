// 「단어」 화면의 「외우기」 탭: 오늘 외울 단어 수, 새 낱말 줄과 복습 예정일별 개수, 카드·퀴즈 시작, 오늘 본 낱말 다시 보기, 자주 잊는 낱말의 기억 고리 만들기, 일본어 한자 풀이 받기와 후리가나 설정, 듣기 훈련.
// 오늘 외울 낱말은 하루 새 낱말 한도를 따른다 (word-daily.js).
import { $, h } from '../dom.js';
import { progressOf, dueByDay, seenToday, dayStart } from '../word-progress.js';
import { todayPlan, todayQueue } from '../word-daily.js';
import { pickStudyWords } from '../word-pick-limit.js';
import { createSentenceBox } from './word-sentences.js';
import { wordsOfLangs } from '../word-langs.js';
import { createLimitField } from './words-limit-field.js';
import { describeError } from '../api.js';
import { forgetfulWithoutMnemonic, makeAndStoreMnemonics } from './word-mnemonic.js';
import { createKanjiCard } from './words-kanji-card.js';
import { createFuriganaToggle } from './words-furigana-toggle.js';
import { createListenCard } from './words-listen-card.js';
import { canSpeak } from '../speech.js';

const PREVIEW = 20;

// ctx: { langs(), busy(), openCards(words, note), openQuiz(words), openCloze(words), openListen(words), onLimitChange() }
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

  // 오늘 차례로 빈칸 퀴즈를 낸다. 오늘 차례가 없으면 단계가 낮은 낱말부터 낸다 (앞 10개를 고르는 것은 openCloze).
  function startCloze() {
    const all = pick();
    const queue = todayPlan(all).queue;
    ctx.openCloze(queue.length ? queue : [...all].sort((a, b) => progressOf(a).step - progressOf(b).step));
  }

  // 듣기 훈련: 오늘 차례를 먼저, 그 뒤에 단계가 낮은 낱말 순으로 넘긴다 (문장이 없는 낱말은 듣기 훈련이 건너뛴다).
  function startListen() {
    const all = pick();
    const queue = todayPlan(all).queue;
    const ids = new Set(queue.map((w) => w.id));
    ctx.openListen([...queue, ...all.filter((w) => !ids.has(w.id)).sort((a, b) => progressOf(a).step - progressOf(b).step)]);
  }

  // 자주 잊는 낱말 (lapses 3 이상) 중 기억 고리가 없는 것을 한꺼번에 만든다. 결과 글은 다시 그려도 남는다.
  let mnemonicBusy = false;
  let mnemonicMessage = { text: '', error: false };
  function renderMnemonic() {
    const targets = forgetfulWithoutMnemonic(pick());
    const box = $('#w-mnemonic');
    box.hidden = !targets.length && !mnemonicMessage.text && !mnemonicBusy;
    $('#w-mnemonic-btn').hidden = !targets.length;
    $('#w-mnemonic-btn').textContent = `자주 잊는 낱말 ${targets.length}개에 기억 고리 만들기`;
    $('#w-mnemonic-btn').disabled = mnemonicBusy;
    $('#w-mnemonic-status').textContent = mnemonicMessage.text;
    $('#w-mnemonic-status').classList.toggle('error', mnemonicMessage.error);
    $('#w-mnemonic-status').hidden = !mnemonicMessage.text;
  }
  async function makeMnemonicsNow() {
    const targets = forgetfulWithoutMnemonic(pick());
    if (!targets.length || mnemonicBusy) return;
    mnemonicBusy = true;
    mnemonicMessage = { text: '기억 고리를 만드는 중…', error: false };
    renderMnemonic();
    try {
      const made = await makeAndStoreMnemonics(targets);
      mnemonicMessage = { text: `${made}개에 기억 고리를 만들었어요.`, error: false };
    } catch (err) {
      mnemonicMessage = { text: describeError(err), error: true };
    } finally {
      mnemonicBusy = false;
    }
    renderMnemonic();
  }

  // 문장에 쓸 낱말: 오늘 차례, 없으면 오늘 본 낱말, 그것도 없으면 고른 언어의 단어장 전체. label 은 버튼 글이다.
  function sentenceSource(all, now = Date.now()) {
    const queue = todayQueue(all, now);
    if (queue.length) return { words: queue, label: '오늘 외울 낱말로 문장 만들기' };
    const seen = seenToday(all, now);
    if (seen.length) return { words: seen, label: '오늘 본 낱말로 문장 만들기' };
    return { words: all, label: '단어장 낱말로 문장 만들기' };
  }

  // 앞 10개로 문장을 만든다. 언어마다 따로 만들 수 없어 첫 낱말과 같은 언어의 낱말만 쓴다.
  const sentenceBox = createSentenceBox();
  $('#w-sentence-host').replaceChildren(sentenceBox.node);
  function startSentences() {
    const { words } = sentenceSource(pick());
    if (!words.length) return;
    sentenceBox.open(pickStudyWords(words.filter((w) => w.lang === words[0].lang)).words);
  }

  function render() {
    renderMnemonic();
    const now = Date.now();
    const all = pick();
    const plan = todayPlan(all, now);
    const busy = ctx.busy();
    $('#w-summary').textContent = summaryText(plan, all.length);
    $('#w-cards').disabled = busy || all.length === 0;
    $('#w-quiz').disabled = busy || all.length === 0;
    $('#w-cloze').disabled = busy || all.length === 0;
    $('#w-listen').disabled = busy || all.length === 0 || !canSpeak();
    const source = sentenceSource(all, now);
    $('#w-sentence-btn').textContent = source.label;
    $('#w-sentence-btn').disabled = source.words.length === 0;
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
  $('#w-cloze').addEventListener('click', startCloze);
  $('#w-listen').addEventListener('click', startListen);
  $('#w-mnemonic-btn').addEventListener('click', makeMnemonicsNow);
  $('#w-sentence-btn').addEventListener('click', startSentences);
  const limitField = createLimitField({ onChange: ctx.onLimitChange });
  const kanjiCard = createKanjiCard({ words: pick });
  const furiganaToggle = createFuriganaToggle({ langs: ctx.langs });
  const listenCard = createListenCard({ words: pick });
  return {
    render() {
      limitField.refresh();
      kanjiCard.render();
      furiganaToggle.render();
      listenCard.render();
      render();
    },
  };
}

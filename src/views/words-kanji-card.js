// 「외우기」 탭의 한자 풀이 한꺼번에 받기 칸: 오늘 외울 일본어 낱말 중 한자 풀이가 없는 것, 없으면 단어장의 일본어 낱말 중 없는 것을 MAX 개까지 받는다.
// 결과 글은 다시 그려도 남는다.
import { $ } from '../dom.js';
import { describeError } from '../api.js';
import { todayQueue } from '../word-daily.js';
import { makeAndStoreKanji, withoutKanji } from '../word-kanji-store.js';

const MAX = 40; // 한 번에 받는 낱말 수 (20개씩 두 요청)

// words(): 고른 언어의 단어장 낱말. 돌려주는 것: { render() }
export function createKanjiCard({ words }) {
  let busy = false;
  let message = { text: '', error: false };

  function targets(now = Date.now()) {
    const all = words();
    const today = withoutKanji(todayQueue(all, now));
    if (today.length) return { items: today.slice(0, MAX), label: `오늘 외울 일본어 낱말 ${Math.min(today.length, MAX)}개에 한자 풀이 받기` };
    const rest = withoutKanji(all);
    const n = Math.min(rest.length, MAX);
    return { items: rest.slice(0, MAX), label: rest.length > MAX ? `단어장의 일본어 낱말 ${n}개에 한자 풀이 받기 (남은 ${rest.length}개 중)` : `단어장의 일본어 낱말 ${n}개에 한자 풀이 받기` };
  }

  function render() {
    const { items, label } = targets();
    $('#w-kanji').hidden = !items.length && !message.text && !busy;
    $('#w-kanji-btn').hidden = !items.length;
    $('#w-kanji-btn').textContent = label;
    $('#w-kanji-btn').disabled = busy;
    $('#w-kanji-status').textContent = message.text;
    $('#w-kanji-status').classList.toggle('error', message.error);
    $('#w-kanji-status').hidden = !message.text;
  }

  async function makeNow() {
    const { items } = targets();
    if (!items.length || busy) return;
    busy = true;
    message = { text: '한자 풀이를 받는 중…', error: false };
    render();
    try {
      const made = await makeAndStoreKanji(items);
      message = { text: `${made}개의 한자 풀이를 받았어요.`, error: false };
    } catch (err) {
      message = { text: describeError(err), error: true };
    } finally {
      busy = false;
    }
    render();
  }

  $('#w-kanji-btn').addEventListener('click', makeNow);
  return { render };
}

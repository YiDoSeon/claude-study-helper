// 「외우기」 탭의 「듣기 훈련」 칸: 훈련 종류 (문장 듣고 뜻, 받아쓰기, 듣고 빈칸 낱말) 와 소리 속도 고르기, 듣기 문장 한꺼번에 받기.
// 고른 종류와 속도는 기기마다 기억한다 (remember 'listenKind', speech-rate.js). 훈련 시작 버튼 (#w-listen) 은 words-study-pane.js 가 잇는다.
import { $, h, remember } from '../dom.js';
import { describeError } from '../api.js';
import { canSpeak } from '../speech.js';
import { RATES, setSpeechRate, speechRateValue } from '../speech-rate.js';
import { todayQueue } from '../word-daily.js';
import { LISTEN_KINDS } from '../listen-quiz.js';
import { makeAndStoreListening, withoutListening } from '../listen-sentences.js';

const MAX = 40; // 한 번에 듣기 문장을 받는 낱말 수

export const listenKind = () => (LISTEN_KINDS.some((k) => k.value === remember('listenKind')) ? remember('listenKind') : 'meaning');

// 하나만 고르는 칩 줄.
function radioRow(name, label, options, current, onPick) {
  return h(
    'div',
    { class: 'lang-chips', role: 'radiogroup', 'aria-label': label },
    ...options.map((o) => {
      const input = h('input', { type: 'radio', name, value: o.value });
      input.checked = o.value === current;
      input.addEventListener('change', () => onPick(o.value));
      return h('label', { class: `lang-chip${input.checked ? ' on' : ''}` }, input, o.label);
    }),
  );
}

// words(): 고른 언어의 단어장 낱말. 돌려주는 것: { render() }
export function createListenCard({ words }) {
  let busy = false;
  let message = { text: '', error: false };

  function targets(now = Date.now()) {
    const all = words();
    const today = withoutListening(todayQueue(all, now));
    if (today.length) return { items: today.slice(0, MAX), label: `오늘 외울 낱말 ${Math.min(today.length, MAX)}개로 듣기 문장 받기` };
    const rest = withoutListening(all);
    const n = Math.min(rest.length, MAX);
    return { items: rest.slice(0, MAX), label: rest.length > MAX ? `단어장 낱말 ${n}개로 듣기 문장 받기 (남은 ${rest.length}개 중)` : `단어장 낱말 ${n}개로 듣기 문장 받기` };
  }

  async function makeNow() {
    const { items } = targets();
    if (!items.length || busy) return;
    busy = true;
    message = { text: '듣기 문장을 받는 중…', error: false };
    render();
    try {
      const made = await makeAndStoreListening(items);
      message = { text: `${made}개 낱말의 듣기 문장을 받았어요.`, error: false };
    } catch (err) {
      message = { text: describeError(err), error: true };
    } finally {
      busy = false;
    }
    render();
  }

  function render() {
    const { items, label } = targets();
    $('#w-listen-options').replaceChildren(
      radioRow('w-listen-kind', '듣기 훈련 종류', LISTEN_KINDS, listenKind(), (v) => {
        remember('listenKind', v);
        render();
      }),
      radioRow('w-listen-rate', '소리 빠르기', RATES, speechRateValue(), (v) => {
        setSpeechRate(v);
        render();
      }),
    );
    $('#w-listen-make').hidden = !items.length;
    $('#w-listen-make').textContent = label;
    $('#w-listen-make').disabled = busy;
    $('#w-listen-status').textContent = canSpeak() ? message.text : '이 브라우저는 소리를 낼 수 없어 듣기 훈련을 할 수 없어요.';
    $('#w-listen-status').classList.toggle('error', canSpeak() && message.error);
    $('#w-listen-status').hidden = canSpeak() && !message.text;
  }

  $('#w-listen-make').addEventListener('click', makeNow);
  return { render };
}

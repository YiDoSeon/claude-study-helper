// 「받기」 탭의 「직접 넣기」 폼: 줄마다 낱말 하나를 쓰면 모델이 읽는 법·뜻·예문·주제를 채워 후보 칸에 보인다. 넣을 언어는 받기 탭의 언어 칸이다.
import { $ } from '../dom.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { fillWords, myTopics } from '../word-prompts.js';

export const MANUAL_MAX = 30;

// 글 칸의 글을 낱말 줄로 나눈다. 빈 줄은 무시한다.
export const manualLines = (text) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

// showCandidates({ lang, items, source, setStatus }) 는 받기 탭이 후보 칸을 여는 함수다. setStatus(글, 오류) 는 이 폼의 상태 글을 바꾼다.
export function createManualForm({ lang, showCandidates }) {
  const setStatus = (text, isError = false) => {
    const el = $('#w-manual-status');
    el.textContent = text;
    el.classList.toggle('error', isError);
    el.hidden = !text;
  };
  $('#w-manual').addEventListener('submit', async (event) => {
    event.preventDefault();
    const lines = manualLines($('#w-manual-text').value);
    if (!lines.length) {
      setStatus('낱말을 한 줄에 하나씩 적어 주세요.', true);
      return;
    }
    if (lines.length > MANUAL_MAX) {
      setStatus(`한 번에 ${MANUAL_MAX}줄까지 넣을 수 있어요.`, true);
      return;
    }
    const code = lang();
    const button = $('#w-manual-btn');
    button.disabled = true;
    setStatus('낱말을 채우는 중…');
    try {
      const items = await fillWords({ lang: code, words: lines, topics: myTopics(code), choice: defaultChoice() });
      if (!items.length) {
        setStatus('채울 낱말이 없었어요.', true);
        return;
      }
      setStatus('');
      showCandidates({
        lang: code,
        items,
        source: '직접 넣기',
        setStatus: (text) => {
          if (text) $('#w-manual-text').value = '';
          setStatus(text);
        },
      });
    } catch (err) {
      setStatus(describeError(err), true);
    } finally {
      button.disabled = false;
    }
  });
}

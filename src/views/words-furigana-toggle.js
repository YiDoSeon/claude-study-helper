// 「외우기」 탭의 「일본어 한자 위에 읽는 법 늘 보이기」 칸: 일본어를 고른 때만 보이고, 바꾸면 기기에 기억한다 (word-reading-hint.js).
import { $ } from '../dom.js';
import { furiganaAlways, setFuriganaAlways } from '../word-reading-hint.js';

// langs(): 고른 언어들. 돌려주는 것: { render() }
export function createFuriganaToggle({ langs }) {
  $('#w-furigana-on').addEventListener('change', (event) => setFuriganaAlways(event.target.checked));
  return {
    render() {
      $('#w-furigana').hidden = !langs().includes('ja');
      $('#w-furigana-on').checked = furiganaAlways();
    },
  };
}

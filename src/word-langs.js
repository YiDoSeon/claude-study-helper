// 단어 화면의 언어 칸: 영어·일본어·중국어·국어를 여러 개 고르는 칩과, 고른 언어를 기기에 기억하기.
import { h, remember } from './dom.js';
import { list } from './store.js';

export const LANGS = [
  { value: 'en', label: '영어' },
  { value: 'ja', label: '일본어' },
  { value: 'zh', label: '중국어' },
  { value: 'ko', label: '국어' },
];
const VALUES = LANGS.map((l) => l.value);

// 기억해 둔 언어들. 없거나 모양이 틀리면 예전 wordsSetup.lang 하나, 그것도 없으면 영어.
export function loadLangs() {
  const saved = remember('wordLangs');
  if (Array.isArray(saved)) {
    const ok = VALUES.filter((v) => saved.includes(v));
    if (ok.length) return ok;
  }
  const old = remember('wordsSetup')?.lang;
  return VALUES.includes(old) ? [old] : ['en'];
}

// 고른 언어들의 낱말 전부.
export function wordsOfLangs(langs) {
  return list('words').filter((w) => langs.includes(w.lang));
}

// root 에 칩을 만든다. 마지막 하나는 끌 수 없다. 바뀌면 onChange(langs) 를 부른다.
// 돌려주는 것: get() 고른 언어들
export function createLangChips(root, { onChange }) {
  let langs = loadLangs();
  const inputs = LANGS.map((l) => {
    const input = h('input', { type: 'checkbox', value: l.value, name: 'w-lang' });
    return { input, label: h('label', { class: 'lang-chip' }, input, l.label), value: l.value };
  });
  function sync() {
    for (const x of inputs) {
      x.input.checked = langs.includes(x.value);
      x.label.classList.toggle('on', x.input.checked);
    }
  }
  for (const x of inputs) {
    x.input.addEventListener('change', () => {
      const next = inputs.filter((y) => y.input.checked).map((y) => y.value);
      if (!next.length) {
        sync(); // 마지막 하나는 끌 수 없다.
        return;
      }
      langs = next;
      remember('wordLangs', langs);
      sync();
      onChange(langs);
    });
  }
  root.replaceChildren(...inputs.map((x) => x.label));
  sync();
  return { get: () => [...langs] };
}

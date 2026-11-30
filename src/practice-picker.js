// 「대화」 화면의 연습 칸: 일반 대화, 회화 연습, 작문 첨삭 중 고르고, 연습이면 언어와 수준을 고른다.
// 마지막으로 고른 값은 기기마다 talkPractice 에 둔다. 대화를 시작하면 그 대화의 값으로 잠근다.
import { h, fillSelect, remember } from './dom.js';
import { DIFFICULTIES } from './topics.js';
import { PRACTICE_LANGUAGES, PRACTICE_KINDS } from './practice-prompts.js';

// 회화 연습에는 국어를 넣지 않는다.
const languagesFor = (kind) => Object.entries(PRACTICE_LANGUAGES).filter(([lang]) => kind === 'correction' || lang !== 'ko');

// container 에 칸을 채운다. onChange(practice) 는 값이 바뀔 때마다 부른다 (입력 칸 안내를 바꾸는 데 쓴다).
// 돌려주는 값: get() 은 일반 대화면 null, 연습이면 { kind, lang, level }. set(practice) 는 저장된 대화를 열 때,
// reset() 은 새 대화를 시작할 때 부른다. lock(true) 는 대화를 시작한 뒤 칸을 못 바꾸게 막는다.
export function attachPracticePicker(container, onChange = () => {}) {
  const kind = h('select', { id: 'g-practice-kind', 'aria-label': '대화 종류' });
  const lang = h('select', { id: 'g-practice-lang', 'aria-label': '연습 언어' });
  const level = h('select', { id: 'g-practice-level', 'aria-label': '연습 수준' });
  container.replaceChildren(kind, lang, level);
  fillSelect(kind, [{ value: '', label: '일반 대화' }, ...Object.entries(PRACTICE_KINDS).map(([value, label]) => ({ value, label }))], '');
  fillSelect(level, DIFFICULTIES.map((d) => ({ value: d, label: d })), '기초');

  function get() {
    return kind.value ? { kind: kind.value, lang: lang.value, level: level.value } : null;
  }

  // 종류에 맞춰 언어 목록을 다시 채운다. 고른 언어가 새 목록에 없으면 첫 언어가 골라진다.
  function show(practice) {
    kind.value = practice?.kind ?? '';
    fillSelect(lang, languagesFor(kind.value).map(([value, label]) => ({ value, label })), practice?.lang ?? lang.value);
    if (practice?.level) level.value = practice.level;
    lang.hidden = level.hidden = !kind.value;
    // 국어 첨삭은 수준을 쓰지 않는다.
    if (kind.value === 'correction' && lang.value === 'ko') level.hidden = true;
    onChange(get());
  }

  const changed = () => {
    show(get() ?? { kind: '' });
    remember('talkPractice', get());
  };
  for (const el of [kind, lang, level]) el.addEventListener('change', changed);
  show(remember('talkPractice'));

  return {
    get,
    set: (practice) => show(practice ?? null),
    reset: () => show(remember('talkPractice')),
    lock(locked) {
      for (const el of [kind, lang, level]) el.disabled = locked;
    },
  };
}

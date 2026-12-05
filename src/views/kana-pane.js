// 「단어」 화면의 「가나」 탭: 히라가나·가타카나 글자표 (누르면 소리), 발음 가리기, 글자별 진도 색, 가나 퀴즈 시작.
// 고른 글자 종류·무리·문제 종류·발음 가리기는 기기마다 기억한다 (remember 'kanaPane').
import { $, h, remember } from '../dom.js';
import { canSpeak, speak } from '../speech.js';
import { GROUPS, SCRIPTS, kanaItems, tableRows } from '../kana-table.js';
import { KNOWN_STREAK, kanaLevel } from '../kana-progress.js';
import { KANA_KINDS, KANA_QUIZ_SIZE, buildKanaQuiz, kanaLabel, runKanaQuiz } from '../kana-quiz.js';

const KEY = 'kanaPane';
const DEFAULTS = { scripts: ['h'], groups: ['basic'], kinds: KANA_KINDS.map((k) => k.value), hide: false };

const pickValid = (saved, options, fallback) => {
  const ok = Array.isArray(saved) ? options.filter((o) => saved.includes(o.value)).map((o) => o.value) : [];
  return ok.length ? ok : fallback;
};

function loadPrefs() {
  const saved = remember(KEY) ?? {};
  return {
    scripts: pickValid(saved.scripts, SCRIPTS, DEFAULTS.scripts),
    groups: pickValid(saved.groups, GROUPS, DEFAULTS.groups),
    kinds: pickValid(saved.kinds, KANA_KINDS, DEFAULTS.kinds),
    hide: saved.hide === true,
  };
}

const LEVEL_LABEL = { new: '안 봄', weak: '약함', learning: '익히는 중', known: '익힘' };

// ctx: { busy(), openSession(run) }. 돌려주는 것: { render() }
export function createKanaPane(ctx) {
  const root = $('#w-kana');
  let prefs = loadPrefs();
  const save = () => remember(KEY, prefs);
  const shown = new Set(); // 발음 가리기 중에 눌러서 펼친 칸 id

  // 여러 개 고르는 칩 줄. 마지막 하나는 끌 수 없다.
  function chipRow(name, options, key, label) {
    const row = h('div', { class: 'lang-chips', role: 'group', 'aria-label': label });
    for (const o of options) {
      const input = h('input', { type: 'checkbox', value: o.value, name });
      input.checked = prefs[key].includes(o.value);
      input.addEventListener('change', () => {
        const next = input.checked ? [...prefs[key], o.value] : prefs[key].filter((v) => v !== o.value);
        if (!next.length) {
          input.checked = true;
          return;
        }
        prefs = { ...prefs, [key]: options.map((x) => x.value).filter((v) => next.includes(v)) };
        save();
        render();
      });
      row.append(h('label', { class: `lang-chip${input.checked ? ' on' : ''}` }, input, o.label));
    }
    return row;
  }

  function cell(it) {
    if (!it) return h('span', { class: 'kana-cell empty' });
    const level = kanaLevel(it.id);
    const open = !prefs.hide || shown.has(it.id);
    const btn = h(
      'button',
      { type: 'button', class: `kana-cell ${level}${open ? '' : ' hidden-sound'}`, 'data-id': it.id, title: LEVEL_LABEL[level], 'aria-label': open ? `${it.text} ${kanaLabel(it)}` : it.text },
      h('span', { class: 'kana-char', lang: 'ja' }, it.text),
      h('span', { class: 'kana-sound small' }, open ? kanaLabel(it) : '·'),
    );
    btn.addEventListener('click', () => {
      if (canSpeak()) speak(it.text, 'ja');
      if (prefs.hide) {
        if (shown.has(it.id)) shown.delete(it.id);
        else shown.add(it.id);
        render();
      }
    });
    return btn;
  }

  function tables() {
    return prefs.scripts.flatMap((script) =>
      prefs.groups.map((group) =>
        h(
          'div',
          { class: 'card kana-table-card' },
          h('h3', {}, `${SCRIPTS.find((s) => s.value === script).label} · ${GROUPS.find((g) => g.value === group).label}`),
          h('div', { class: `kana-table cols-${group === 'yoon' ? 3 : 5}` }, ...tableRows(script, group).flat().map(cell)),
        ),
      ),
    );
  }

  // targets 를 문제로 내고 보기는 고른 글자 전체에서 뽑는다.
  function startQuiz(targets) {
    if (ctx.busy() || !targets.length) return;
    const questions = buildKanaQuiz(targets, prefs.kinds, { pool: kanaItems(prefs.scripts, prefs.groups) });
    ctx.openSession((box, close) => runKanaQuiz(box, questions, { onDone: close }));
  }

  function render() {
    const items = kanaItems(prefs.scripts, prefs.groups);
    const levels = items.map((it) => kanaLevel(it.id));
    const known = levels.filter((l) => l === 'known').length;
    const weak = items.filter((_, i) => levels[i] === 'weak');
    const hide = h('input', { type: 'checkbox', name: 'kana-hide' });
    hide.checked = prefs.hide;
    hide.addEventListener('change', () => {
      prefs = { ...prefs, hide: hide.checked };
      shown.clear();
      save();
      render();
    });
    const busy = ctx.busy();
    root.replaceChildren(
      h(
        'div',
        { class: 'card kana-controls' },
        chipRow('kana-script', SCRIPTS, 'scripts', '글자 종류'),
        chipRow('kana-group', GROUPS, 'groups', '글자 무리'),
        chipRow('kana-kind', KANA_KINDS, 'kinds', '문제 종류'),
        h('label', { class: 'word-limit-check' }, hide, '발음 가리기 (칸을 누르면 보여요)'),
        h('p', { class: 'kana-summary' }, `${items.length}글자 중 익힌 글자 ${known}개${weak.length ? ` · 약한 글자 ${weak.length}개` : ''}`),
        h('p', { class: 'muted small' }, `${KNOWN_STREAK}번 이어서 맞히면 익힌 글자예요. 칸 색: 초록 익힘, 빨강 약함.`),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', class: 'primary kana-quiz-btn', disabled: busy, onclick: () => startQuiz(items) }, `퀴즈 ${Math.min(KANA_QUIZ_SIZE, items.length)}문제`),
          weak.length ? h('button', { type: 'button', class: 'kana-weak-btn', disabled: busy, onclick: () => startQuiz(weak) }, `약한 글자 ${weak.length}개만`) : '',
        ),
      ),
      ...tables(),
    );
  }

  return { render };
}

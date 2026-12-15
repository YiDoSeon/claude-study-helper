// 「대화」 화면의 릴리스 고르기 칸: 대상과 버전을 골라 그 릴리스 링크가 든 질문을 만든다.
// 본문은 여기서 붙이지 않는다. 질문에 든 링크를 보고 보내는 쪽 (release-notes.js) 이 받아 붙인다.
import { h, fillSelect, remember } from './dom.js';
import { MODELS } from './api.js';
import { releaseTargets } from './release-targets.js';
import { listVersions, findVersion, versionSize } from './release-versions.js';
import { createTargetEditor } from './release-target-editor.js';

const LATEST = 'latest';
const MORE = 'more';
const DIRECT = 'direct';
const DEFAULT_QUESTION = '바뀐 점을 정리해 줘.';
const CHARS_PER_TOKEN = 3; // 영어 노트의 어림값. 적게 보이지 않게 낮게 잡았다.
const BIG_TOKENS = 50000; // 이보다 크면 안내 줄을 경고 색으로 보인다.

const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString('ko-KR', { year: '2-digit', month: 'numeric', day: 'numeric' }) : '');
const versionLabel = (v) => [v.version, v.label, shortDate(v.date)].filter(Boolean).join(' · ');

// 첫 줄은 대화 제목이 되므로 대상과 버전으로 시작한다.
export function releaseQuestion(target, version, question = '') {
  return `${target.name} ${version.version}: ${question.trim() || DEFAULT_QUESTION}\n${version.url}`;
}

// button 을 누르면 panel 을 열고 닫는다. 「물어보기」 를 누르면 onAsk(질문 글) 을 부른다.
// getQuestion() 은 입력 칸에 적어 둔 글, getModel() 은 고른 모델 id, isBusy() 는 답을 받는 중인지를 돌려준다.
export function attachReleasePicker(button, panel, { onAsk, getQuestion, getModel, isBusy }) {
  const targetSelect = h('select', { id: 'g-release-target' });
  const versionSelect = h('select', { id: 'g-release-version' });
  const direct = h('input', { id: 'g-release-direct', autocomplete: 'off', 'aria-label': '버전 직접 입력' });
  const prerelease = h('input', { type: 'checkbox', id: 'g-release-pre' });
  const status = h('p', { class: 'muted small release-status', role: 'status' });
  const ask = h('button', { type: 'button', id: 'g-release-ask', class: 'primary', onclick: submit }, '물어보기');
  const page = h('a', { class: 'button', target: '_blank', rel: 'noopener noreferrer' }, '원문');
  const editor = createTargetEditor((added) => {
    fillTargets(added?.id ?? targetSelect.value);
    load();
  });

  let versions = []; // versionSelect 에 보이는 버전
  let pages = 0; // 받은 쪽 수
  let more = false;
  let picked = null; // 물어볼 버전. 아직 정해지지 않았으면 null.
  let lookedUp = ''; // 마지막으로 찾은 글. Enter 뒤 칸을 벗어날 때 오는 change 로 다시 찾지 않게 한다.
  let turn = 0; // 대상이나 버전을 바꾸면 늘린다. 늦게 온 응답을 버리는 데 쓴다.

  const target = () => releaseTargets().find((t) => t.id === targetSelect.value) ?? releaseTargets()[0];

  function say(text, warn = false) {
    status.textContent = text;
    status.classList.toggle('warn', warn);
  }

  function setPicked(version) {
    picked = version;
    ask.disabled = !version;
    page.hidden = !version;
    if (version) page.href = version.url;
  }

  function fail(err) {
    say(/API|GitHub/.test(err?.message ?? '') ? err.message : '릴리스 정보를 받지 못했어요. 연결을 확인하고 다시 열어 주세요.', true);
  }

  function fillTargets(selected) {
    const targets = releaseTargets();
    fillSelect(targetSelect, targets.map((t) => ({ value: t.id, label: t.name })), targets.some((t) => t.id === selected) ? selected : targets[0].id);
  }

  function fillVersions(selected) {
    fillSelect(versionSelect, [
      ...(versions.length ? [{ value: LATEST, label: `최신 (${versions[0].version})` }] : []),
      ...versions.map((v) => ({ value: `v:${v.version}`, label: versionLabel(v) })),
      ...(more ? [{ value: MORE, label: '이전 버전 더 보기…' }] : []),
      { value: DIRECT, label: '직접 입력…' },
    ], selected);
    versionSelect.disabled = false;
  }

  // 고른 버전의 발행일과, 본문을 보낼 때 드는 입력 토큰의 어림값을 보인다.
  async function describe(version) {
    const mine = ++turn;
    setPicked(version);
    const head = versionLabel(version);
    say(`${head} · 본문 크기 확인 중…`);
    let size = null;
    try {
      size = await versionSize(target(), version);
    } catch {
      // 크기를 몰라도 물어볼 수 있다.
    }
    if (mine !== turn) return;
    if (size == null) {
      say(`${head} · 본문 크기를 알 수 없어요.`);
      return;
    }
    const tokens = Math.ceil(size / CHARS_PER_TOKEN);
    const cost = (tokens * (MODELS[getModel()]?.input ?? 0) * 1.25) / 1_000_000; // 대화는 캐시에 쓰므로 1.25배
    const big = tokens > BIG_TOKENS;
    say(`${head} · 본문 약 ${size.toLocaleString('en-US')}자 (입력 약 ${tokens.toLocaleString('en-US')}토큰, 약 $${cost.toFixed(2)})${big ? ' · 본문이 커서 비용이 많이 들어요.' : ''}`, big);
  }

  // 대상의 첫 쪽을 받아 최신 버전을 고른다.
  async function load() {
    const mine = ++turn;
    const current = target();
    remember('releaseTarget', current.id);
    versions = [];
    pages = 0;
    more = false;
    direct.hidden = true;
    direct.value = '';
    direct.placeholder = current.kind === 'unity' ? '예: 6000.3.30f1, 6000.3 (그 안의 최신)' : '예: v1.2.3';
    setPicked(null);
    versionSelect.replaceChildren(h('option', { value: '' }, '불러오는 중…'));
    versionSelect.disabled = true;
    say('');
    try {
      let result = await listVersions(current, { prerelease: prerelease.checked });
      // 첫 쪽이 모두 미리보기 버전이면 미리보기를 보인다.
      const onlyPre = !result.versions.length && !prerelease.checked;
      if (onlyPre) result = await listVersions(current, { prerelease: true });
      if (mine !== turn) return;
      ({ versions, more } = result);
      pages = 1;
      if (onlyPre) more = false;
      fillVersions(versions.length ? LATEST : DIRECT);
      if (versions.length) describe(versions[0]);
      else showDirect();
    } catch (err) {
      if (mine !== turn) return;
      fillVersions(DIRECT);
      showDirect();
      fail(err);
    }
  }

  async function loadMore() {
    const mine = ++turn;
    const current = target();
    setPicked(null);
    versionSelect.disabled = true;
    say('이전 버전을 불러오는 중…');
    try {
      const result = await listVersions(current, { page: pages, prerelease: prerelease.checked });
      if (mine !== turn) return;
      const first = result.versions[0];
      versions = [...versions, ...result.versions];
      more = result.more;
      pages += 1;
      fillVersions(first ? `v:${first.version}` : LATEST);
      describe(first ?? versions[0]);
    } catch (err) {
      if (mine !== turn) return;
      fillVersions(LATEST);
      setPicked(versions[0]);
      fail(err);
    }
  }

  function showDirect() {
    turn += 1;
    lookedUp = '';
    direct.hidden = false;
    setPicked(null);
    say('버전을 적고 Enter 를 누르면 찾아요.');
  }

  async function lookUp() {
    const text = direct.value.trim();
    if (!text || text === lookedUp) return;
    lookedUp = text;
    const mine = ++turn;
    setPicked(null);
    say(`${text} 찾는 중…`);
    try {
      const found = await findVersion(target(), text);
      if (mine !== turn) return;
      if (found) await describe(found);
      else say(`${target().name} 에서 ${text} 버전을 찾지 못했어요.`, true);
    } catch (err) {
      if (mine !== turn) return;
      lookedUp = '';
      fail(err);
    }
  }

  function versionChanged() {
    const value = versionSelect.value;
    direct.hidden = value !== DIRECT;
    if (value === DIRECT) {
      showDirect();
      direct.focus();
    } else if (value === MORE) loadMore();
    else describe(value === LATEST ? versions[0] : versions.find((v) => `v:${v.version}` === value));
  }

  function submit() {
    if (!picked) return;
    if (isBusy()) {
      say('지금 답을 받는 중이에요. 끝난 뒤에 물어봐 주세요.', true);
      return;
    }
    const text = releaseQuestion(target(), picked, getQuestion());
    close();
    onAsk(text);
  }

  function open() {
    editor.refresh();
    fillTargets(remember('releaseTarget'));
    prerelease.checked = remember('releasePrerelease') === true;
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    load();
  }

  function close() {
    turn += 1;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }

  panel.replaceChildren(
    h('label', {}, '대상 ', targetSelect),
    h('label', {}, '버전 ', versionSelect),
    direct,
    h('label', { class: 'check' }, prerelease, ' 미리보기 버전 (베타, nightly 등) 도 보기'),
    status,
    h('p', { class: 'muted small' }, '입력 칸에 글을 적어 두면 그 질문으로 묻고, 비워 두면 바뀐 점을 정리해 달라고 물어요.'),
    h('div', { class: 'quiz-options-buttons' }, ask, page, h('button', { type: 'button', onclick: close }, '닫기')),
    editor.element,
  );
  panel.hidden = true;
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => (panel.hidden ? open() : close()));
  targetSelect.addEventListener('change', load);
  versionSelect.addEventListener('change', versionChanged);
  prerelease.addEventListener('change', () => {
    remember('releasePrerelease', prerelease.checked);
    load();
  });
  direct.addEventListener('change', lookUp);
  direct.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    lookUp();
  });
  return { close };
}

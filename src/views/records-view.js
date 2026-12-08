// 「기록」 화면: 분야별 정답률, 최근에 푼 문제, 「묻기」 대화. 항목을 누르면 목록 대신 상세 화면을 보여 준다.
import { $, h, formatDate } from '../dom.js';
import { renderMarkdown } from '../markdown.js';
import { sourcesBlock, metaLine, chatContextBlock } from '../chat-ui.js';
import { attachChatNav } from '../chat-nav.js';
import { pairActions, appendQuestionActions, attachExport } from '../qa-export.js';
import { decoratePre } from '../code-block.js';
import { stripSpeech } from '../speech.js';
import { decoyLine } from '../word-order-decoys.js';
import { list, get } from '../store.js';
import { forkButton } from '../fork-dialog.js';
import { fileChips } from '../attach-chips.js';
import { forkOriginLine, summaryBlock, forkBadge } from '../fork-ui.js';
import { isTalk } from '../talk.js';
import { initRecordsTabs, selectRecordsTab } from '../records-tabs.js';
import { findItemForRecord, addFromRecord } from '../review.js';
import { isStarred } from '../favorites.js';
import { isArchived, toggleArchive } from '../archive.js';
import { deleteItem, isPendingDelete, onTrashChange } from '../trash.js';
import { tapConfirm } from '../tap-confirm.js';
import { getNote } from '../notes.js';
import { initDetailTools } from '../detail-tools.js';
import { splitTerms, recordFields, chatFields, searchFields, markParts } from '../list-search.js';
import { createFilterBar, periodRange, inPeriod, sortItems, isFiltered, inCategories, categoryOptions, pathText, toggleTopCategory, hasTopSelected } from '../list-filter.js';

const VERDICT_LABEL = { correct: '정답', partial: '부분', wrong: '오답' };
const PAGE = 30;
// 목록마다 보이는 개수. 상세에서 뒤로 가기로 돌아와도 같은 길이로 그리려고 모듈 상태로 둔다.
const shown = { record: PAGE, chat: PAGE, talk: PAGE };
// 목록 종류마다 더 보기 버튼 id.
const MORE_ID = { record: 's-recent-more', chat: 's-chats-more', talk: 's-talks-more' };
let filterBar = null;

let onResumeChat = () => {};
let onContinueRecord = () => {};
let onOpenDetail = () => {};
let onBackToList = () => {};
let onItemDeleted = () => {};
let onOpenChat = () => {};
// 상세 화면에 연 항목. { kind: 'record' | 'chat', id } 이고, 목록을 보고 있으면 null.
let opened = null;
// 상세 화면 옆의 즐겨찾기·메모 도구 (detail-tools.js). initRecordsView 가 만든다.
let detailTools = null;

// 상세 화면을 여닫는 것은 방문 기록에 남도록 main.js 가 router 로 처리한다.
// onOpen(target) 은 항목을 눌렀을 때, onBack() 은 「← 목록으로」 를 눌렀을 때 부른다.
// onDeleted(kind, id) 는 삭제해서 화면에서 숨긴 직후 부른다 (다른 화면이 그 항목을 비우게).
// onOpenChatById(id) 는 fork 한 대화의 「원래 대화 보기」 를 누르면 부른다.
export function initRecordsView({ onResume, onContinue, onOpen, onBack, onDeleted = () => {}, onOpenChatById = () => {} }) {
  onResumeChat = onResume;
  onOpenChat = onOpenChatById;
  onContinueRecord = onContinue;
  onOpenDetail = onOpen;
  onBackToList = onBack;
  onItemDeleted = onDeleted;
  // 삭제를 미뤄 두거나 되돌리면 목록과 상세를 다시 그린다.
  onTrashChange(() => renderRecordsView());
  $('#s-back').addEventListener('click', onBack);
  const nav = attachChatNav($('#s-detail-body'), { questionSelector: '.qa-q', dock: $('#s-detail-dock') });
  detailTools = initDetailTools(nav);
  attachExport(nav, $('#s-detail-body'), openedConv);
  // 필터 줄은 여기서 한 번만 만든다. 다시 그리면 검색칸의 포커스와 글자가 사라진다.
  filterBar = createFilterBar($('#s-filter'), {
    key: 'records.filter',
    onChange: () => {
      shown.record = PAGE;
      shown.chat = PAGE;
      shown.talk = PAGE;
      renderRecordsView();
    },
  });
  for (const kind of Object.keys(MORE_ID)) {
    $(`#${MORE_ID[kind]}`).addEventListener('click', () => {
      shown[kind] += PAGE;
      renderLists();
    });
  }
  initRecordsTabs();
}

function statsByCategory(records) {
  const byCat = new Map();
  for (const r of records) {
    const cat = r.topic.path[0] ?? '기타';
    const s = byCat.get(cat) ?? { cat, total: 0, correct: 0, partial: 0 };
    s.total += 1;
    if (r.verdict === 'correct') s.correct += 1;
    if (r.verdict === 'partial') s.partial += 1;
    byCat.set(cat, s);
  }
  return [...byCat.values()].sort((a, b) => b.total - a.total);
}

function mdBlock(text, visuals = false) {
  const el = h('div', { class: 'md' });
  renderMarkdown(el, text, { visuals });
  return el;
}

// 이 문제의 개념이 복습 목록에 없으면 넣는 버튼, 있으면 안내 글.
function reviewAction(r) {
  const item = findItemForRecord(r);
  if (item && !item.done) return h('span', { class: 'muted small' }, '복습 목록에 있어요');
  return h('button', { type: 'button', onclick: () => addFromRecord(r) }, item ? '복습에 다시 넣기' : '복습에 넣기');
}

// conv 는 내보내기 글의 { title, context? } 이다.
function qaBlock(t, conv) {
  // .qa-q 는 질문 글 (p.qa-q-text) 과 질문 쪽 버튼 줄을 감싼다. 답은 .qa-q 의 다음 요소다.
  const question = h('div', { class: 'qa-q' }, h('p', { class: 'qa-q-text' }, t.q), t.files?.length ? fileChips(t.files) : null);
  appendQuestionActions(question, conv, t);
  return h('div', { class: 'qa' }, question, mdBlock(t.a, true), sourcesBlock(t.sources), metaLine(t.meta), pairActions(conv, t));
}

const recordConv = (r) => ({ title: `문제: ${r.question.concept}` });
// 대화 상세의 쌍에는 fork 버튼을 더한다. 누를 때 저장된 대화를 다시 읽는다.
const chatConv = (c) => ({ title: c.title, context: c.context, actions: (pair) => [forkButton(() => get('chats', c.id), pair)] });

// 열린 상세의 대화를 내보내기 창에 준다. 문제 상세는 더 물어본 내용, 대화 상세는 그 대화다.
function openedConv() {
  if (!opened) return null;
  const item = list(opened.kind === 'record' ? 'records' : 'chats').find((x) => x.id === opened.id);
  if (!item) return null;
  return opened.kind === 'record' ? { ...recordConv(item), pairs: item.tutor ?? [] } : { ...chatConv(item), pairs: item.history };
}

// ── 목록 ──────────────────────────────────────────────

// 행 안에는 버튼을 넣을 수 없으므로 표시만 한다.
function starMark(kind, id) {
  return isStarred(kind, id) ? h('span', { class: 'row-star', title: '즐겨찾기' }, '★ ') : '';
}

function noteMark(kind, id) {
  return getNote(kind, id) ? h('span', { class: 'row-note' }, '메모') : '';
}

// 찾은 곳 한 줄. 찾은 단어는 mark 로 강조한다.
function hitLine(hit) {
  if (!hit) return '';
  return h('span', { class: 'row-hit muted small' }, `${hit.label}: `, hit.parts.map((p) => (p.mark ? h('mark', {}, p.text) : p.text)));
}

// 제목 글 안의 검색어를 mark 로 감싼 노드들.
// 대화 제목은 첫 질문의 앞 60자다 (ask-view.js). 잘렸으면 … 를 붙여 뒤가 더 있음을 보인다.
// 첫 질문 전체는 상세 화면의 첫 질문 줄에 있다.
function chatTitle(c) {
  const first = c.history[0]?.q ?? '';
  return first.length > c.title.length && first.startsWith(c.title) ? `${c.title}…` : c.title;
}

function titleNodes(text, terms) {
  return markParts(text, terms).map((p) => (p.mark ? h('mark', {}, p.text) : p.text));
}

function recordRow(r, hit, terms) {
  return h(
    'li',
    {},
    h(
      'button',
      { type: 'button', class: 'record-row', 'data-key': `record:${r.id}`, onclick: () => onOpenDetail({ kind: 'record', id: r.id }) },
      starMark('record', r.id),
      h('span', { class: `pill ${r.verdict}` }, VERDICT_LABEL[r.verdict]),
      ' ',
      h('strong', {}, ...titleNodes(r.question.concept, terms)),
      h('span', { class: 'muted small' }, ` · ${r.topic.path.join(' › ')} · ${formatDate(r.at)}`),
      noteMark('record', r.id),
      hitLine(hit),
    ),
  );
}

// 대화 목록 줄과 상세 머리의 한 줄: 분야 (범용 대화는 「대화」), 질문 개수, 시각. fork 는 제목 옆 배지로 따로 보인다.
function chatMeta(c) {
  const label = isTalk(c) ? '대화' : c.category || '자유 질문';
  return [label, `질문 ${c.history.length}개`, formatDate(c.updatedAt ?? c.at)].join(' · ');
}

function chatRow(c, hit, terms) {
  return h(
    'li',
    {},
    h(
      'button',
      { type: 'button', class: 'record-row', 'data-key': `chat:${c.id}`, onclick: () => onOpenDetail({ kind: 'chat', id: c.id }) },
      starMark('chat', c.id),
      h('strong', {}, ...titleNodes(chatTitle(c), terms)),
      c.forkOf ? forkBadge() : '',
      h('span', { class: 'muted small' }, ` · ${chatMeta(c)}`),
      noteMark('chat', c.id),
      hitLine(hit),
    ),
  );
}

// 항목의 분야 경로. 대화는 세부 분야 (chat.topic) 가 있으면 그 경로, 없으면 맨 위 분야 하나.
const recordPath = (r) => (r.topic.path.length ? r.topic.path : ['기타']);
const chatPath = (c) => (c.topic?.path?.length ? c.topic.path : [c.category || '자유 질문']);
const recordCat = (r) => pathText(recordPath(r));
const chatCat = (c) => pathText(chatPath(c));
const chatTime = (c) => c.updatedAt ?? c.at;

// 분야·결과·보관을 뺀 필터 (기간, 즐겨찾기, 메모, 검색) 를 통과한 항목을 { item, hit, archived } 로 준다.
function baseFilter(items, kind, f) {
  const range = periodRange(f);
  const terms = splitTerms(f.q);
  const out = [];
  for (const item of items) {
    if (!inPeriod(kind === 'record' ? item.at : chatTime(item), range)) continue;
    if (f.starred && !isStarred(kind, item.id)) continue;
    const note = getNote(kind, item.id);
    if (f.noted && note.trim() === '') continue;
    const found = searchFields(kind === 'record' ? recordFields(item, note) : chatFields(item, note), terms);
    if (found.matched) out.push({ item, hit: found.hit, archived: isArchived(kind, item.id) });
  }
  return out;
}

// 보관 칸이 꺼져 있으면 보관하지 않은 것만, 켜져 있으면 보관한 것만 남긴다.
const archiveView = (rows, f) => rows.filter((x) => x.archived === f.archived);

// total 은 보관을 뺀 개수이고, 「보관함」 을 켜면 보관한 개수다.
function countTitle(base, total, matched) {
  return isFiltered(filterBar.state) ? `${base} · ${total}개 중 ${matched}개` : `${base} · ${total}개`;
}

// 더 보기 버튼: 남은 개수를 적고, 다 보였으면 숨긴다.
function moreButton(el, kind, total) {
  el.hidden = shown[kind] >= total;
  el.textContent = `더 보기 (남은 ${Math.max(0, total - shown[kind])}개)`;
}

function renderStatsTable(rows, totalRecords, f) {
  const stats = statsByCategory(rows.map((x) => x.item));
  $('#s-empty').hidden = stats.length > 0;
  $('#s-empty').textContent = totalRecords === 0 ? '아직 푼 문제가 없어요.' : '조건에 맞는 푼 문제가 없어요.';
  $('#s-table').hidden = stats.length === 0;
  // 누른 분야를 고른 분야에 넣거나 뺀다.
  const toggle = (cat) => filterBar.patch({ cats: toggleTopCategory(filterBar.state.cats, cat) });
  $('#s-table tbody').replaceChildren(
    ...stats.map((s) =>
      h(
        'tr',
        {
          'data-cat': s.cat,
          class: hasTopSelected(f.cats, s.cat) ? 'selected' : '',
          tabindex: 0,
          'aria-pressed': hasTopSelected(f.cats, s.cat) ? 'true' : 'false',
          onclick: () => toggle(s.cat),
          onkeydown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggle(s.cat);
            }
          },
        },
        h('td', {}, s.cat),
        h('td', { class: 'num' }, s.total),
        h('td', { class: 'num' }, `${Math.round((s.correct / s.total) * 100)}%`),
        h('td', { class: 'num' }, s.partial),
      ),
    ),
  );
}

function renderLists() {
  const f = filterBar.state;
  const shownChats = list('chats').filter((c) => !isPendingDelete('chat', c.id));
  const allChats = shownChats.filter((c) => !isTalk(c));
  const allTalks = shownChats.filter(isTalk);
  const allRecords = list('records').filter((x) => !isPendingDelete('record', x.id));
  filterBar.setCategories(categoryOptions([...allRecords.map(recordPath), ...allChats.map(chatPath)]));
  const terms = splitTerms(f.q);

  // 푼 문제. 정답률 표는 분야·결과 필터를 뺀 나머지 필터로 계산한다.
  const recordBase = baseFilter(allRecords, 'record', f);
  renderStatsTable(recordBase, allRecords.length, f);
  const recordTotal = allRecords.filter((x) => isArchived('record', x.id) === f.archived).length;
  const chatTotal = allChats.filter((x) => isArchived('chat', x.id) === f.archived).length;
  const recordRows = sortItems(
    archiveView(recordBase, f).filter(({ item }) => inCategories(recordPath(item), f.cats) && (f.verdicts.length === 0 || f.verdicts.includes(item.verdict))),
    f.sort,
    (x) => x.item.at,
    (x) => recordCat(x.item),
  );
  $('#s-recent-title').textContent = countTitle('최근에 푼 문제', recordTotal, recordRows.length);
  $('#s-recent').replaceChildren(...recordRows.slice(0, shown.record).map((x) => recordRow(x.item, x.hit, terms)));
  moreButton($('#s-recent-more'), 'record', recordRows.length);

  // 대화. 결과 필터는 적용하지 않는다.
  const chatRows = sortItems(
    archiveView(baseFilter(allChats, 'chat', f), f).filter(({ item }) => inCategories(chatPath(item), f.cats)),
    f.sort,
    (x) => chatTime(x.item),
    (x) => chatCat(x.item),
  );
  $('#s-chats-card').hidden = allChats.length === 0;
  $('#s-chats-none').hidden = allChats.length > 0;
  $('#s-chats-title').textContent = countTitle('묻기 대화', chatTotal, chatRows.length);
  $('#s-chats').replaceChildren(...chatRows.slice(0, shown.chat).map((x) => chatRow(x.item, x.hit, terms)));
  moreButton($('#s-chats-more'), 'chat', chatRows.length);

  // 범용 대화. 분야가 없으므로 분야·결과 필터는 적용하지 않는다.
  const talkTotal = allTalks.filter((x) => isArchived('chat', x.id) === f.archived).length;
  const talkRows = sortItems(archiveView(baseFilter(allTalks, 'chat', f), f), f.sort, (x) => chatTime(x.item), () => '');
  $('#s-talks-card').hidden = allTalks.length === 0;
  $('#s-talks-none').hidden = allTalks.length > 0;
  $('#s-talks-title').textContent = countTitle('대화', talkTotal, talkRows.length);
  $('#s-talks').replaceChildren(...talkRows.slice(0, shown.talk).map((x) => chatRow(x.item, x.hit, terms)));
  moreButton($('#s-talks-more'), 'talk', talkRows.length);
}

// ── 상세 화면 ─────────────────────────────────────────

function recordDetail(r) {
  const q = r.question;
  return [
    h('h2', { class: 'detail-title' }, h('span', { class: `pill ${r.verdict}` }, VERDICT_LABEL[r.verdict]), ' ', q.concept),
    h('p', { class: 'muted small' }, `${r.topic.path.join(' › ')} · ${formatDate(r.at)}`),
    h('h4', {}, '문제'),
    mdBlock(q.prompt),
    q.code ? decoratePre(h('pre', {}, h('code', {}, q.code))) : '',
    q.choices.length ? h('ol', {}, q.choices.map((c) => h('li', {}, stripSpeech(c)))) : '',
    q.tiles?.length ? h('p', { class: 'muted small' }, `낱말 조각: ${q.tiles.map(stripSpeech).join(' / ')}`) : '',
    q.decoys?.length ? h('p', { class: 'muted small' }, decoyLine(q)) : '',
    h('h4', {}, '내 답'),
    h('p', {}, r.userAnswer || '(모르겠어요)'),
    r.feedback ? mdBlock(r.feedback) : '',
    h('h4', {}, '모범 답안'),
    mdBlock(q.choices.length ? `${q.answer_index + 1}\\. ${stripSpeech(q.choices[q.answer_index])}` : q.answer),
    h('h4', {}, '해설'),
    mdBlock(q.explanation),
    r.tutor?.length ? h('h4', {}, `더 물어본 내용 (${r.tutor.length}개)`) : '',
    ...(r.tutor ?? []).map((t) => qaBlock(t, recordConv(r))),
  ];
}

// 상세 아래에 고정된 버튼 줄 (#s-detail-dock).
function recordActions(r) {
  return h(
    'div',
    { class: 'actions' },
    h('button', { type: 'button', onclick: () => onContinueRecord(r) }, '이 문제로 묻기'),
    reviewAction(r),
    ...archiveDeleteButtons('record', r.id),
  );
}

// 「보관」 (보관한 항목이면 「보관 해제」) 과 두 번 눌러야 실행되는 「삭제」.
function archiveDeleteButtons(kind, id) {
  const del = h('button', { type: 'button' }, '삭제');
  tapConfirm(del, {
    confirmLabel: '한 번 더 누르면 삭제',
    onConfirm: () => deleteItem(kind, id, { onHide: () => { onItemDeleted(kind, id); onBackToList(); } }),
  });
  return [h('button', { type: 'button', onclick: () => toggleArchive(kind, id) }, isArchived(kind, id) ? '보관 해제' : '보관'), del];
}

// 「이어서 묻기」 (범용 대화는 「이어서 대화」). 어느 화면에서 열지는 onResume 을 받은 main.js 가 정한다.
function chatActions(c) {
  return h('div', { class: 'actions' }, h('button', { type: 'button', onclick: () => onResumeChat(c) }, isTalk(c) ? '이어서 대화' : '이어서 묻기'), ...archiveDeleteButtons('chat', c.id));
}

function chatDetail(c) {
  return [
    h('h2', { class: 'detail-title' }, chatTitle(c), c.forkOf ? forkBadge() : ''),
    h('p', { class: 'muted small' }, chatMeta(c)),
    forkOriginLine(c, onOpenChat) ?? '',
    c.context ? chatContextBlock(c) : '',
    summaryBlock(c) ?? '',
    ...c.history.map((t) => qaBlock(t, chatConv(c))),
  ];
}

// 열린 항목을 다시 그린다. 항목이 없어졌으면 목록으로 돌아간다.
function renderDetail() {
  const item = list(opened.kind === 'record' ? 'records' : 'chats').find((x) => x.id === opened.id);
  if (!item || isPendingDelete(opened.kind, opened.id)) {
    closeDetail();
    return;
  }
  const body = $('#s-detail-body');
  const nodes = opened.kind === 'record' ? recordDetail(item) : chatDetail(item);
  // 이미 열려 있는 상세를 다시 그릴 때는 스크롤 위치를 되돌린다.
  const y = $('#s-detail').hidden ? null : window.scrollY;
  body.replaceChildren(...nodes);
  $('#s-detail-dock').replaceChildren(opened.kind === 'record' ? recordActions(item) : chatActions(item));
  detailTools.setTarget(opened);
  if (y !== null && window.scrollY !== y) window.scrollTo(0, y);
}

function closeDetail() {
  opened = null;
  detailTools.setTarget(null);
  $('#s-detail').hidden = true;
  $('#s-detail-body').replaceChildren();
  $('#s-detail-dock').replaceChildren();
  $('#s-lists').hidden = false;
}

// 방문 기록의 상태대로 상세 화면을 열거나 닫는다. target 이 null 이면 목록을 보여 준다.
// 스크롤 위치는 router.js 가 맞춘다.
export function showRecordsDetail(target) {
  if (!target) {
    closeDetail();
    return;
  }
  opened = target;
  renderDetail();
  if (!opened) return; // 지워진 항목이면 renderDetail 이 목록으로 돌려놓았다.
  // 목록으로 돌아가면 이 항목이 있는 하위 탭이 보이게 한다.
  const item = target.kind === 'chat' ? list('chats').find((x) => x.id === target.id) : null;
  selectRecordsTab(target.kind === 'record' ? 'record' : isTalk(item) ? 'talk' : 'chat');
  $('#s-lists').hidden = true;
  $('#s-detail').hidden = false;
}

export function renderRecordsView() {
  renderLists();
  if (opened) renderDetail();
}

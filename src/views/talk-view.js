// 「대화」 화면: 공부와 상관없는 범용 대화. 기록은 chats 컬렉션에 mode: 'general' 로 저장한다 (talk.js).
import { $, remember } from '../dom.js';
import { appendBubble, appendSources, appendMeta, streamInto, showBubbleError } from '../chat-ui.js';
import { attachChatNav } from '../chat-nav.js';
import { attachDockToggle, expandDock } from '../dock-toggle.js';
import { appendPairActions, attachExport } from '../qa-export.js';
import { tapConfirm } from '../tap-confirm.js';
import { describeError } from '../api.js';
import { createChoicePicker, defaultChoice, resolveChoice } from '../chat-choice.js';
import { onModelHintUpdate } from '../model-hint.js';
import { collectSources, mergeSources, hasSearchBlocks, hasLink } from '../web-search.js';
import { fetchLinkedReleases } from '../release-notes.js';
import { attachReleasePicker } from '../release-picker.js';
import { put, get, newId } from '../store.js';
import { attachItemActions } from '../item-actions.js';
import { chatPreface } from '../chat-fork.js';
import { forkOriginLine, summaryBlock } from '../fork-ui.js';
import { withContext, textMessages, pairConv, FILE_ONLY_QUESTION } from '../chat-thread.js';
import { attachPicker } from '../attach-picker.js';
import { appendBubbleFiles } from '../attach-chips.js';
import { storeFiles, userContent } from '../attachments.js';
import { askGeneral, TALK_MODE } from '../talk.js';
import { attachMemoryFinder } from '../memory-finder.js';
import { attachPracticePicker } from '../practice-picker.js';
import { practiceLabel } from '../practice-prompts.js';
import { appendWordCollect } from '../word-collect.js';

// 연습 칸에서 고른 값마다의 안내 글과 입력 칸 예시. 일반 대화면 ui.html 에 적힌 글을 그대로 둔다.
const PRACTICE_HINTS = {
  conversation: {
    empty: '상황을 적어 대화를 시작하세요. 상대의 말에는 🔊 와 뜻이 붙고, 내가 쓴 말은 자연스럽게 고쳐 보여 줘요.',
    input: '예: 카페에서 주문하기. 그 언어로 써도 되고 한국어나 로마자로 써도 돼요',
  },
  correction: {
    empty: '고칠 글을 보내면 고친 글, 고친 곳과 이유를 나눠 보여 줘요.',
    input: '고칠 글을 적어 주세요. 한국어로 쓰고 옮겨 달라고 해도 돼요',
  },
};
let defaultHints = null; // ui.html 에 적힌 일반 대화 안내 글

// { id, at, title, mode: 'general', history: [{ q, a, at, meta, sources? }], messages: API 에 보낼 대화,
//   choice: 마지막으로 고른 { model, effort }, fork 로 만들었으면 forkOf 와 summary }
let chat = null;
let picker = null;
let idleTouched = false; // 대화가 없을 때 사용자가 칸을 바꿨는지. 바꿨으면 설정이 바뀌어도 덮어쓰지 않는다.
let onOpenChatCallback = () => {};
let itemActions = null; // 입력 영역의 즐겨찾기·보관·삭제 버튼 (item-actions.js)
let practicePicker = null; // 일반 대화·회화 연습·작문 첨삭 칸 (practice-picker.js)
let attachments = null; // 입력 칸의 붙일 파일 (attach-picker.js)

function renderChrome() {
  $('#g-empty').hidden = !!chat;
  $('#g-new').hidden = !chat;
  practicePicker?.lock(!!chat);
  itemActions?.refresh();
}

function showPracticeHints(practice) {
  const hints = PRACTICE_HINTS[practice?.kind] ?? defaultHints;
  $('#g-empty').textContent = hints.empty;
  $('#g-input').placeholder = hints.input;
}

function clearChat() {
  chat = null;
  idleTouched = false;
  picker.set(defaultChoice());
  practicePicker.reset();
  $('#g-log').replaceChildren();
  $('#g-input').value = '';
  renderChrome();
}

function newChat() {
  clearChat();
  attachments.clear();
  expandDock();
  $('#g-input').focus();
}

// 기록에서 지운 대화가 지금 열려 있으면 새 대화 상태로 비운다.
export function closeTalkIfOpen(id) {
  if (chat?.id === id) clearChat();
}

function saveChat() {
  const { messages, ...saved } = chat;
  put('chats', saved);
}

async function send(event) {
  event.preventDefault();
  const input = $('#g-input');
  if (attachments.reading) await attachments.ready();
  const files = attachments.files;
  const text = input.value.trim() || (files.length ? FILE_ONLY_QUESTION : '');
  if (!text) return;
  attachments.take();
  if (!chat) {
    // 연습 대화는 제목 앞에 종류와 언어를 붙이고, 그 값을 대화에 둔다.
    const practice = practicePicker.get();
    const title = (practice ? `${practiceLabel(practice)}: ${text}` : text).slice(0, 60);
    chat = { id: newId(), at: Date.now(), title, mode: TALK_MODE, category: '', history: [], messages: [], ...(practice && { practice }) };
  }
  // 질문에 링크가 있으면 체크하지 않았어도 그 페이지를 열 수 있게 웹 도구를 넣는다 (묻기와 같다).
  const webSearch = $('#g-web').checked || hasLink(text);
  const choice = picker.get();
  // 검색을 끈 채로 보내거나 모델이 바뀌면 이전 검색 블록이 거절되므로 저장된 글로 대화를 다시 만든다 (묻기와 같다).
  const prevModel = chat.history.at(-1)?.meta?.model ?? chat.choice?.model;
  const modelChanged = !!prevModel && prevModel !== choice.model;
  if ((!webSearch || modelChanged) && hasSearchBlocks(chat.messages)) chat.messages = textMessages(chat);
  input.value = '';
  renderChrome();
  appendBubbleFiles(appendBubble($('#g-log'), 'user', text), files);
  const body = appendBubble($('#g-log'), 'assistant', '…');
  const button = $('#g-form button[type="submit"]');
  button.disabled = true;
  // GitHub·Unity 릴리스 링크는 앱이 직접 받아 질문 뒤에 붙인다 (release-notes.js, 묻기와 같다).
  const release = await fetchLinkedReleases(text);
  const sent = text + release.note;
  chat.messages.push({ role: 'user', content: userContent(chat.messages.length ? sent : withContext(chatPreface(chat), sent), files) });

  try {
    const { message, text: answer } = await streamInto(body, (onText) =>
      askGeneral({ messages: chat.messages, webSearch, choice, onText, practice: chat.practice }),
    );
    chat.messages.push({ role: 'assistant', content: message.content });
    const sources = mergeSources(release.sources, collectSources(message.content));
    appendSources(body, sources);
    appendMeta(body, message.meta);
    // 붙인 파일은 답을 받은 뒤에 저장하고, 질문 기록에는 참조만 남긴다 (attachments.js).
    const refs = storeFiles(files);
    const pair = { q: text, a: answer, at: Date.now(), meta: message.meta, ...(sources.length && { sources }), ...(release.note && { linkNote: release.note }), ...(refs.length && { files: refs }) };
    chat.history.push(pair);
    chat.choice = choice;
    saveChat();
    appendPairActions(body, pairConv(chat), pair);
    appendWordCollect(body, { lang: chat.practice?.lang, text: answer, source: chat.title });
  } catch (err) {
    chat.messages.pop();
    attachments.restore(files);
    showBubbleError(body, describeError(err));
  } finally {
    button.disabled = false;
    renderChrome();
  }
}

// 저장된 범용 대화를 이어 간다. 저장된 글만으로 대화를 다시 만든다.
export function resumeTalk(saved) {
  chat = { ...saved, history: [...saved.history], messages: textMessages(saved) };
  picker.set(resolveChoice(saved.choice, saved.history));
  practicePicker.set(saved.practice ?? null);
  const log = $('#g-log');
  log.replaceChildren();
  const origin = forkOriginLine(saved, onOpenChatCallback);
  if (origin) log.append(origin);
  const summary = summaryBlock(saved);
  if (summary) log.append(summary);
  for (const t of saved.history) {
    appendBubbleFiles(appendBubble(log, 'user', t.q), t.files);
    const body = appendBubble(log, 'assistant', t.a);
    appendSources(body, t.sources);
    appendMeta(body, t.meta);
    appendPairActions(body, pairConv(saved), t);
    appendWordCollect(body, { lang: saved.practice?.lang, text: t.a, source: saved.title });
  }
  renderChrome();
}

// fork 로 만든 새 대화를 열어 바로 물을 수 있게 한다.
export function openForkedTalk(saved) {
  resumeTalk(saved);
  expandDock();
  $('#g-input').focus();
}

// onOpenChat(id) 는 fork 한 대화의 「원래 대화 보기」 를 누르면 부른다.
export function initTalkView({ onOpenChat }) {
  onOpenChatCallback = onOpenChat;
  picker = createChoicePicker($('#g-choice'), (choice) => {
    if (!chat) {
      idleTouched = true;
      return;
    }
    chat.choice = choice;
    if (chat.history.length) saveChat();
  });
  picker.set(defaultChoice());
  onModelHintUpdate(() => {
    if (!chat && !idleTouched) picker.set(defaultChoice());
  });
  defaultHints = { empty: $('#g-empty').textContent, input: $('#g-input').placeholder };
  practicePicker = attachPracticePicker($('#g-practice'), showPracticeHints);
  $('#g-web').checked = remember('talkWebSearch') === true;
  $('#g-web').addEventListener('change', () => remember('talkWebSearch', $('#g-web').checked));
  attachments = attachPicker($('#g-form'), $('#g-input'));
  $('#g-form').addEventListener('submit', send);
  $('#g-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) $('#g-form').requestSubmit();
  });
  tapConfirm($('#g-new'), { confirmLabel: '한 번 더 누르면 새 대화', onConfirm: newChat });
  attachReleasePicker($('#g-release'), $('#g-release-panel'), {
    onAsk: (text) => {
      $('#g-input').value = text;
      $('#g-form').requestSubmit();
    },
    getQuestion: () => $('#g-input').value,
    getModel: () => picker.get().model,
    isBusy: () => $('#g-form button[type="submit"]').disabled,
  });
  attachDockToggle($('#view-talk .chat-dock'));
  const nav = attachChatNav($('#g-log'), { questionSelector: '.bubble.user', bottom: $('#g-form'), dock: $('#view-talk .chat-dock') });
  attachExport(nav, $('#g-log'), () => chat && { title: chat.title, pairs: chat.history });
  attachMemoryFinder(nav, $('#g-log'), () => chat);
  itemActions = attachItemActions($('#g-item-actions'), {
    getTarget: () => (chat && get('chats', chat.id) ? { kind: 'chat', id: chat.id } : null),
    onDeleted: ({ id }) => closeTalkIfOpen(id),
    onRestored: ({ id }) => {
      const saved = get('chats', id);
      if (!chat && saved) resumeTalk(saved);
    },
  });
  renderChrome();
}

// 「풀기」 화면: 분야 고르기, 문제 풀기, 채점 결과, 튜터 대화.
import { $, h, fillSelect, remember } from '../dom.js';
import { renderMarkdown, renderCode } from '../markdown.js';
import { appendBubble, appendMeta, streamInto, showBubbleError } from '../chat-ui.js';
import { attachChatNav } from '../chat-nav.js';
import { attachDockToggle, expandDock } from '../dock-toggle.js';
import { appendPairActions, attachExport } from '../qa-export.js';
import { TOPICS, DIFFICULTIES, CUSTOM_CATEGORY_ID, CUSTOM_CATEGORY_LABEL } from '../topics.js';
import { questionTypesFor, detailPlaceholder, answerPlaceholder, languageOf, isForeign } from '../language.js';
import { createWordOrder, joinTiles, matchesTiles } from '../word-order.js';
import { stripSpeech, hasSpeech } from '../speech.js';
import { attachLessonPicker } from '../lesson-picker.js';
import { generateQuestion, gradeChoice, gradeAnswer, tutorContext, askTutor } from '../quiz.js';
import { describeError } from '../api.js';
import { createChoicePicker, resolveChoice } from '../chat-choice.js';
import { attachQuizChoice } from '../quiz-choice.js';
import { attachItemActions } from '../item-actions.js';
import { put, get, list, newId } from '../store.js';
import { inCategories, lastNode } from '../list-filter.js';
import { applyResult, dueItems, findItemForRecord, addFromRecord } from '../review.js';
import { reviewTypeOf } from '../review-type.js';
import { startQueue, clearQueue, queueActive, takeNext, queueProgress } from '../review-queue.js';
import { FILE_ONLY_QUESTION } from '../chat-thread.js';
import { attachPicker } from '../attach-picker.js';
import { appendBubbleFiles } from '../attach-chips.js';
import { storeFiles, userContent } from '../attachments.js';

const VERDICT_LABEL = { correct: '정답', partial: '부분 정답', wrong: '오답' };
const ADD_TOPIC = '__add__';

let current = null; // { topic, difficulty, type, question, review, context, record, chosen, tutor }
let requestSeq = 0;
let tutorPicker = null; // 더 물어보기 입력 영역의 모델·노력 칸
let tutorFiles = null; // 더 물어보기 입력 칸의 붙일 파일 (attach-picker.js)
let quizChoice = null; // 문제 출제·채점의 모델·노력 칸 (quiz-choice.js)
let wordOrder = null; // 낱말 배열 문제의 조각 칸 (word-order.js). 다른 형식이면 null.
// 즐겨찾기·보관·삭제 버튼 (item-actions.js). 채점 결과 위 (#q-item-actions) 와 더 물어보기 입력 영역 (#tutor-item-actions) 에 둔다.
let itemActions = [];
const refreshItemActions = () => itemActions.forEach((a) => a.refresh());
let deletedCurrent = null; // 삭제를 눌러 치운 문제의 current. 「되돌리기」 를 누르면 다시 보인다.
// 분야만 차례로 풀기의 범위 (분야 이름). 전체 추천 개념을 잇는 중이면 null.
let reviewCategories = null; // 「다음」 이 낼 추천 복습의 분야들 (경로 글자 배열). null 이면 범위가 없다.

function customTopics() {
  return list('topics')
    .filter((t) => !t.deleted)
    .sort((a, b) => a.label.localeCompare(b.label, 'ko'));
}

function fillCategories(selected) {
  const options = TOPICS.map((t) => ({ value: t.id, label: t.label }));
  options.push({ value: CUSTOM_CATEGORY_ID, label: CUSTOM_CATEGORY_LABEL });
  fillSelect($('#q-category'), options, selected ?? TOPICS[0].id);
}

function fillSubtopics(selected) {
  const cat = $('#q-category').value;
  let options;
  if (cat === CUSTOM_CATEGORY_ID) {
    options = customTopics().map((t) => ({ value: t.label, label: t.label }));
    options.push({ value: ADD_TOPIC, label: '+ 새 주제 추가…' });
  } else {
    const children = TOPICS.find((t) => t.id === cat).children;
    options = [{ value: '', label: '(전체)' }, ...children.map((c) => ({ value: c, label: c }))];
  }
  fillSelect($('#q-sub'), options, selected ?? options[0].value);
}

function categoryLabel() {
  const catId = $('#q-category').value;
  return catId === CUSTOM_CATEGORY_ID ? CUSTOM_CATEGORY_LABEL : TOPICS.find((t) => t.id === catId).label;
}

// 형식 목록과 세부 주제 예시를 고른 분야에 맞춘다. 고른 형식이 새 목록에 없으면 첫 항목 (자동) 이 골라진다.
function fillTypes(selected) {
  const label = categoryLabel();
  fillSelect($('#q-type'), questionTypesFor(label).map((t) => ({ value: t.id, label: t.label })), selected);
  $('#q-detail').placeholder = detailPlaceholder(label);
}

const isChoiceQuestion = (q) => q.type === 'multiple_choice' && q.choices.length > 0;
const isWordOrderQuestion = (q) => q.type === 'word_order' && q.tiles?.length > 0;

function readSetup() {
  const catLabel = categoryLabel();
  const sub = $('#q-sub').value;
  return {
    topic: { path: [catLabel, sub].filter((s) => s && s !== ADD_TOPIC), detail: $('#q-detail').value.trim() },
    difficulty: $('#q-difficulty').value,
    type: $('#q-type').value,
  };
}

function recentConcepts(topic, limit = 15) {
  const key = topic.path.join('>');
  return list('records')
    .filter((r) => r.topic.path.join('>') === key)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
    .map((r) => r.question.concept);
}

function setStatus(text, isError = false) {
  const el = $('#q-status');
  el.textContent = text;
  el.classList.toggle('error', isError);
  el.hidden = !text;
}

function showPanels({ setup, card, result, tutor }) {
  $('#quiz-setup').hidden = !setup;
  $('#q-card').hidden = !card;
  $('#q-result').hidden = !result;
  $('#tutor').hidden = !tutor;
  $('#tutor-dock').hidden = !tutor;
  refreshItemActions();
}

async function startQuestion(opts) {
  const seq = ++requestSeq;
  current = { ...opts, question: null, record: null, chosen: null, tutor: null, choice: quizChoice.get() };
  $('#tutor-log').replaceChildren();
  tutorFiles.clear();
  showPanels({ setup: !opts.review, card: false, result: false, tutor: false });
  setStatus(opts.review ? `복습 문제를 만드는 중… (${opts.review.concept})` : '문제를 만드는 중…');
  $('#q-get').disabled = true;
  try {
    const question = await generateQuestion({
      topic: opts.topic,
      difficulty: opts.difficulty,
      type: opts.type,
      avoidConcepts: opts.review ? [] : recentConcepts(opts.topic),
      review: opts.review,
      chatContext: opts.context,
      choice: current.choice,
    });
    if (seq !== requestSeq) return; // 그사이 다른 문제를 요청했다.
    current.question = question;
    renderQuestion();
    setStatus('');
  } catch (err) {
    if (seq !== requestSeq) return;
    setStatus(describeError(err), true);
    showPanels({ setup: true, card: false, result: false, tutor: false });
  } finally {
    $('#q-get').disabled = false;
  }
}

function renderQuestion() {
  const q = current.question;
  $('#q-badge').textContent = current.review ? reviewBadge() : current.difficulty;
  $('#q-concept').textContent = q.concept;
  $('#q-topic').textContent = [...current.topic.path, current.topic.detail].filter(Boolean).join(' › ');
  renderMarkdown($('#q-prompt'), q.prompt);
  renderCode($('#q-code'), q.code, q.code_language);

  const isChoice = isChoiceQuestion(q);
  const isWordOrder = isWordOrderQuestion(q);
  // 보기는 Markdown 을 거치지 않으므로 발음 표시가 섞여 있으면 벗긴다.
  $('#q-choices').replaceChildren(
    ...(isChoice
      ? q.choices.map((c, i) =>
          h('button', { type: 'button', class: 'choice', 'data-index': i, onclick: () => choose(i) }, `${i + 1}. ${stripSpeech(c)}`),
        )
      : []),
  );
  $('#q-tiles').hidden = !isWordOrder;
  wordOrder = isWordOrder
    ? createWordOrder($('#q-tiles'), q.tiles.map(stripSpeech), {
        decoys: (q.decoys ?? []).map(stripSpeech),
        initial: current.pieces ?? [],
        onChange: (complete) => ($('#q-submit').disabled = !complete),
      })
    : null;
  if (!isWordOrder) $('#q-tiles').replaceChildren();
  $('#q-answer').hidden = isChoice || isWordOrder;
  $('#q-answer').value = '';
  $('#q-answer').placeholder = answerPlaceholder(languageOf(current.topic));
  $('#q-submit').disabled = isChoice || isWordOrder;
  $('#q-submit').textContent = '제출';
  showPanels({ setup: false, card: true, result: false, tutor: false });
  $('#q-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function choose(index) {
  current.chosen = index;
  for (const btn of $('#q-choices').children) btn.classList.toggle('selected', Number(btn.dataset.index) === index);
  $('#q-submit').disabled = false;
}

async function submit(giveUp = false) {
  const q = current.question;
  const isChoice = isChoiceQuestion(q);
  let userAnswer = '';
  let grade;
  $('#q-submit').disabled = true;
  $('#q-giveup').disabled = true;
  try {
    if (giveUp) {
      grade = { verdict: 'wrong', feedback: '' };
    } else if (isChoice) {
      userAnswer = q.choices[current.chosen];
      grade = gradeChoice(q, current.chosen);
    } else if (wordOrder) {
      // 정답 순서와 같으면 바로 맞고, 다르면 다른 순서도 맞을 수 있어 모델이 채점한다.
      const pieces = wordOrder.pieces();
      current.pieces = pieces;
      userAnswer = joinTiles(pieces, languageOf(current.topic));
      if (matchesTiles({ tiles: q.tiles.map(stripSpeech) }, pieces)) {
        grade = { verdict: 'correct', feedback: '' };
      } else {
        $('#q-submit').textContent = '채점 중…';
        grade = await gradeAnswer(q, userAnswer, quizChoice.get(), current.topic);
      }
    } else {
      userAnswer = $('#q-answer').value;
      $('#q-submit').textContent = '채점 중…';
      grade = await gradeAnswer(q, userAnswer, quizChoice.get(), current.topic);
    }
  } catch (err) {
    setStatus(describeError(err), true);
    $('#q-submit').disabled = false;
    $('#q-submit').textContent = '제출';
    return;
  } finally {
    $('#q-giveup').disabled = false;
  }

  const record = put('records', {
    id: newId(),
    at: Date.now(),
    topic: current.topic,
    difficulty: current.difficulty,
    question: q,
    userAnswer,
    verdict: grade.verdict,
    feedback: grade.feedback,
    model: current.choice.model,
    reviewId: current.review?.id ?? null,
  });
  applyResult(record);
  current.record = record;
  renderResult(isChoice);
}

function renderResult(isChoice) {
  const { question: q, record } = current;
  const verdict = $('#q-verdict');
  verdict.textContent = VERDICT_LABEL[record.verdict];
  verdict.className = `verdict ${record.verdict}`;
  renderMarkdown($('#q-feedback'), record.feedback);
  renderMarkdown($('#q-reference'), referenceText(q, current.topic));
  renderMarkdown($('#q-explanation'), q.explanation);
  wordOrder?.lock();
  if (isChoice) {
    for (const btn of $('#q-choices').children) {
      const i = Number(btn.dataset.index);
      btn.disabled = true;
      btn.classList.toggle('right', i === q.answer_index);
      btn.classList.toggle('wrong', i === current.chosen && i !== q.answer_index);
    }
  }
  $('#q-submit').hidden = true;
  $('#q-giveup').hidden = true;
  $('#q-answer').readOnly = true;
  $('#q-again').hidden = !current.review;
  renderAddReviewButton();
  showPanels({ setup: false, card: true, result: true, tutor: false });
  $('#q-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// 모범 답안 칸의 글. 객관식은 정답 보기를, 외국어 낱말 배열은 완성 문장을 발음 듣기 표시로 감싸 보인다.
function referenceText(q, topic) {
  // 「2. …」 가 번호 목록으로 렌더링되지 않게 마침표를 이스케이프한다.
  if (isChoiceQuestion(q)) return `${q.answer_index + 1}\\. ${stripSpeech(q.choices[q.answer_index])}`;
  const lang = languageOf(topic);
  if (isWordOrderQuestion(q) && isForeign(lang) && !hasSpeech(q.answer) && !/[{}\n]/.test(q.answer)) return `{{${lang}:${q.answer}}}`;
  return q.answer;
}

// 복습 문제가 아니면 「복습에 넣기」 를 보인다. 이미 목록에 있으면 누를 수 없게 한다.
function renderAddReviewButton() {
  const button = $('#q-add-review');
  const item = findItemForRecord(current.record);
  const inList = !!item && !item.done;
  button.hidden = !!current.review;
  button.disabled = inList;
  button.textContent = inList ? '복습 목록에 있어요' : '복습에 넣기';
}

function resetCardButtons() {
  $('#q-submit').hidden = false;
  $('#q-giveup').hidden = false;
  $('#q-answer').readOnly = false;
}

function next() {
  resetCardButtons();
  if (current.review && queueActive()) {
    const total = queueProgress().total;
    const item = takeNext();
    if (item) {
      askReview(item);
    } else {
      current = null;
      showPanels({ setup: true, card: false, result: false, tutor: false });
      setStatus(`고른 목록의 개념 ${total}개를 다 풀었어요.`);
    }
    return;
  }
  if (current.review) {
    const categories = reviewCategories;
    const [item] = dueItems().filter((r) => categories === null || inCategories(r.topic.path, categories));
    if (item) {
      startReview(item, categories === null ? undefined : { categories });
    } else {
      current = null;
      reviewCategories = null;
      showPanels({ setup: true, card: false, result: false, tutor: false });
      const scope = categories === null ? '' : categories.length === 1 ? `${lastNode(categories[0])} 분야의 ` : '고른 분야의 ';
      setStatus(`${scope}추천 복습을 다 풀었어요. 복습 탭에서 다른 개념도 골라 풀 수 있어요.`);
    }
    return;
  }
  startQuestion({
    topic: current.topic,
    difficulty: current.difficulty,
    type: current.type,
    review: null,
    context: current.context,
  });
}

// opts.categories (경로 글자 배열) 가 있으면 「다음」 이 그 분야들의 추천 개념만 낸다. 없으면 범위를 지운다.
// opts.queue (복습 id 배열) 가 있으면 그 목록을 차례로 낸다 (review-queue.js). 첫 개념은 목록의 맨 앞이다.
export function startReview(item, opts = {}) {
  reviewCategories = opts.categories ?? null;
  if (opts.queue) {
    startQueue(opts.queue);
    item = takeNext() ?? item;
  } else {
    clearQueue();
  }
  askReview(item);
}

// 범위 (분야, 대기열) 는 건드리지 않고 복습 문제 하나를 낸다. 「한 번 더」 도 이것을 쓴다.
function askReview(item) {
  resetCardButtons();
  startQuestion({ topic: item.topic, difficulty: item.difficulty, type: reviewTypeOf(item), review: item });
}

function reviewBadge() {
  const progress = queueProgress();
  return progress ? `복습 ${progress.at}/${progress.total}` : '복습';
}

// 「묻기」 대화에서 다룬 개념으로 문제를 낸다. 난이도와 형식은 묻기 화면에서 고른 값을 쓰고, 없으면 풀기 화면에 고른 값을 쓴다.
export function startFromChat({ topic, context, difficulty, type }) {
  reviewCategories = null;
  clearQueue();
  resetCardButtons();
  startQuestion({
    topic,
    difficulty: difficulty ?? $('#q-difficulty').value,
    type: type ?? $('#q-type').value,
    review: null,
    context,
  });
}

// ── 튜터 ──────────────────────────────────────────────

function openTutor() {
  if (!current.tutor) {
    current.tutor = { messages: [] };
    // 이 문제에서 마지막으로 고른 값, 없으면 마지막 답의 meta, 그래도 없으면 설정 기본값으로 칸을 맞춘다.
    tutorPicker.set(resolveChoice(current.record?.tutorChoice, current.record?.tutor));
  }
  $('#tutor').hidden = false;
  $('#tutor-dock').hidden = false;
  refreshItemActions();
  expandDock();
  $('#tutor-input').focus();
  $('#tutor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// 더 물어보기 내보내기 글의 대화 제목.
const tutorTitle = (record) => `문제: ${record.question.concept}`;

async function sendTutor(event) {
  event.preventDefault();
  const input = $('#tutor-input');
  if (tutorFiles.reading) await tutorFiles.ready();
  const files = tutorFiles.files;
  const text = input.value.trim() || (files.length ? FILE_ONLY_QUESTION : '');
  if (!text || !current?.record) return;
  tutorFiles.take();
  const tutor = current.tutor;
  const choice = tutorPicker.get();
  const content = tutor.messages.length === 0 ? `${tutorContext(current.record)}\n\n## 질문\n${text}` : text;
  tutor.messages.push({ role: 'user', content: userContent(content, files) });
  input.value = '';
  appendBubbleFiles(appendBubble($('#tutor-log'), 'user', text), files);
  const body = appendBubble($('#tutor-log'), 'assistant', '…');
  const button = $('#tutor-form button[type="submit"]');
  button.disabled = true;

  try {
    const { message, text: answer } = await streamInto(body, (onText) =>
      askTutor({ messages: tutor.messages, choice, onText, topic: current.record.topic }),
    );
    // thinking 블록까지 포함한 content 전체를 그대로 이어 붙인다.
    tutor.messages.push({ role: 'assistant', content: message.content });
    appendMeta(body, message.meta);
    // 기록에는 화면에 보인 질문과 답 글, 사용량, 붙인 파일의 참조만 남긴다. 파일은 attachments 에 따로 저장한다.
    const refs = storeFiles(files);
    current.record = put('records', {
      ...current.record,
      tutorChoice: choice,
      tutor: [...(current.record.tutor ?? []), { q: text, a: answer, at: Date.now(), meta: message.meta, ...(refs.length && { files: refs }) }],
    });
    appendPairActions(body, { title: tutorTitle(current.record) }, { q: text, a: answer });
  } catch (err) {
    tutor.messages.pop();
    tutorFiles.restore(files);
    showBubbleError(body, describeError(err));
  } finally {
    button.disabled = false;
  }
}

// ── 삭제와 되돌리기 ───────────────────────────────────

// 채점 결과에서 삭제를 누르면 문제를 치우고 분야 고르기로 돌아간다. 더 물어보기가 기록을 다시 저장하지 않게 current 를 비운다.
function removeCurrentRecord() {
  deletedCurrent = current;
  requestSeq++;
  current = null;
  resetCardButtons();
  setStatus('');
  showPanels({ setup: true, card: false, result: false, tutor: false });
}

// 「되돌리기」 를 누르면 치운 문제를 채점 결과 그대로 다시 보인다. 그사이 다른 문제를 받았으면 그대로 둔다.
function restoreDeletedRecord() {
  const saved = deletedCurrent;
  deletedCurrent = null;
  if (!saved || current) return;
  current = saved;
  renderQuestion();
  $('#q-answer').value = saved.record.userAnswer ?? '';
  renderResult(isChoiceQuestion(saved.question));
  if (current.tutor) {
    $('#tutor').hidden = false;
    $('#tutor-dock').hidden = false;
    refreshItemActions();
  }
}

// ── 초기화 ────────────────────────────────────────────

// onLesson({ category, lang, stageId }) 은 「배우기」 를 누르면 부른다. 수업은 묻기 화면에서 열린다.
export function initQuizView({ onContinueInAsk, onLesson }) {
  const saved = remember('quizSetup') ?? {};
  quizChoice = attachQuizChoice($('#q-choice'));
  fillCategories(saved.category);
  fillSubtopics(saved.sub);
  $('#q-detail').value = saved.detail ?? '';
  fillSelect($('#q-difficulty'), DIFFICULTIES.map((d) => ({ value: d, label: d })), saved.difficulty ?? '기초');
  fillTypes(saved.type ?? 'auto');
  const lessonPicker = attachLessonPicker($('#q-learn'), {
    select: $('#q-stage'),
    button: $('#q-learn-start'),
    goal: $('#q-stage-goal'),
    getCategory: categoryLabel,
    onStart: onLesson,
  });

  $('#q-category').addEventListener('change', () => {
    fillSubtopics();
    fillTypes($('#q-type').value);
    lessonPicker.refresh();
  });
  $('#q-sub').addEventListener('change', () => {
    if ($('#q-sub').value !== ADD_TOPIC) return;
    const label = (prompt('새 주제 이름') ?? '').trim();
    if (label && !customTopics().some((t) => t.label === label)) put('topics', { id: newId(), label });
    fillSubtopics(label || undefined);
  });

  $('#quiz-setup').addEventListener('submit', (event) => {
    event.preventDefault();
    remember('quizSetup', {
      category: $('#q-category').value,
      sub: $('#q-sub').value,
      detail: $('#q-detail').value,
      difficulty: $('#q-difficulty').value,
      type: $('#q-type').value,
    });
    reviewCategories = null;
    clearQueue();
    resetCardButtons();
    startQuestion({ ...readSetup(), review: null });
  });
  $('#q-submit').addEventListener('click', () => submit(false));
  $('#q-giveup').addEventListener('click', () => submit(true));
  $('#q-next').addEventListener('click', next);
  $('#q-again').addEventListener('click', () => askReview(get('reviews', current.review.id) ?? current.review));
  $('#q-add-review').addEventListener('click', () => {
    addFromRecord(current.record);
    renderAddReviewButton();
  });
  $('#q-change').addEventListener('click', () => {
    requestSeq++;
    current = null;
    resetCardButtons();
    setStatus('');
    showPanels({ setup: true, card: false, result: false, tutor: false });
  });
  // 두 곳 모두 같은 기록을 가리킨다. 패널이 보일 때만 버튼을 보인다. 채점 전에는 기록이 없고, 기록 화면에서 지운 기록이면 숨긴다.
  const recordTarget = (panel) => () =>
    current?.record && !$(panel).hidden && get('records', current.record.id) ? { kind: 'record', id: current.record.id } : null;
  itemActions = ['#q-result', '#tutor-dock'].map((panel) =>
    attachItemActions($(panel === '#q-result' ? '#q-item-actions' : '#tutor-item-actions'), {
      getTarget: recordTarget(panel),
      onDeleted: removeCurrentRecord,
      onRestored: restoreDeletedRecord,
    }),
  );
  tutorPicker = createChoicePicker($('#tutor-choice')); // 칸만 바꿀 때는 기록을 저장하지 않는다 (보낼 때 함께 저장).
  $('#q-ask').addEventListener('click', openTutor);
  tutorFiles = attachPicker($('#tutor-form'), $('#tutor-input'));
  $('#tutor-form').addEventListener('submit', sendTutor);
  $('#tutor-to-ask').addEventListener('click', () => {
    if (current?.record) onContinueInAsk(current.record);
  });
  $('#tutor-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) $('#tutor-form').requestSubmit();
  });
  attachDockToggle($('#tutor-dock'));
  const nav = attachChatNav($('#tutor-log'), { questionSelector: '.bubble.user', bottom: $('#tutor-form'), dock: $('#tutor-dock') });
  attachExport(nav, $('#tutor-log'), () => (current?.record?.tutor?.length ? { title: tutorTitle(current.record), pairs: current.record.tutor } : null));
}

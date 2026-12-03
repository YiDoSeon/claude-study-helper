// 「단어」 화면의 「단어장」 탭: 전체, 일반, 조건 세 무리와 새 단어장·새 조건 만들기. 줄을 누르면 「목록」 탭에서 그 단어장을 연다.
import { $, h } from '../dom.js';
import { todayQueue } from '../word-daily.js';
import { wordsOfLangs } from '../word-langs.js';
import { listDecks, createDeck, createRuleDeck, wordIdsInDeck } from '../word-decks.js';
import { outOfRuleIds, ruleSentence } from '../word-rule-decks.js';

const DEFAULT_DAYS = 30;
const DEFAULT_COUNT = 2;
const isPositiveInt = (text) => /^\d+$/.test(text.trim()) && Number(text) >= 1;

// ctx: { langs(), openDeck(deckId | null) }  deckId 가 null 이면 단어장 필터를 비운 목록이다.
export function createDecksPane(ctx) {
  const root = $('#w-decks');

  // 새 단어장 form
  const manualName = h('input', { type: 'text', name: 'deck-name', placeholder: '단어장 이름', autocomplete: 'off', 'aria-label': '단어장 이름' });
  const manualMsg = h('span', { class: 'status error', hidden: true });
  const manualForm = h('div', { class: 'deck-form', 'data-form': 'manual', hidden: true }, manualName, h('button', { type: 'button', class: 'primary deck-create' }, '만들기'), manualMsg);
  const manualOpen = h('button', { type: 'button', class: 'link deck-new' }, '새 단어장');

  // 새 조건 form: 종류 (「최근 [30]일에 [2]번 이상 틀린 낱말」 또는 「메모를 남긴 낱말」)
  const kind = h(
    'select',
    { name: 'rule-kind', 'aria-label': '조건 종류' },
    h('option', { value: 'mistakes' }, '최근 N일에 M번 이상 틀린 낱말'),
    h('option', { value: 'commented' }, '메모를 남긴 낱말'),
    h('option', { value: 'confused' }, '헷갈림 짝이 있는 낱말'),
  );
  const days = h('input', { type: 'number', name: 'rule-days', min: '1', step: '1', value: String(DEFAULT_DAYS), 'aria-label': '기간 (일)' });
  const count = h('input', { type: 'number', name: 'rule-count', min: '1', step: '1', value: String(DEFAULT_COUNT), 'aria-label': '틀린 횟수' });
  const ruleName = h('input', { type: 'text', name: 'rule-name', placeholder: '이름 (비우면 조건 문장)', autocomplete: 'off', 'aria-label': '조건 단어장 이름' });
  const ruleMsg = h('span', { class: 'status error', hidden: true });
  const sentence = h('div', { class: 'deck-rule-sentence' }, '최근 ', days, '일에 ', count, '번 이상 틀린 낱말');
  kind.addEventListener('change', () => {
    sentence.hidden = kind.value !== 'mistakes';
  });
  const ruleForm = h(
    'div',
    { class: 'deck-form', 'data-form': 'rule', hidden: true },
    kind,
    sentence,
    ruleName,
    h('button', { type: 'button', class: 'primary deck-create' }, '만들기'),
    ruleMsg,
  );
  const ruleOpen = h('button', { type: 'button', class: 'link deck-new' }, '새 조건');

  const allRow = h('button', { type: 'button', class: 'deck-row deck-all' });
  const manualList = h('ul', { class: 'list deck-list', 'data-group': 'manual' });
  const ruleList = h('ul', { class: 'list deck-list', 'data-group': 'rule' });

  root.replaceChildren(
    h('div', { class: 'card' }, h('h3', {}, '전체'), allRow),
    h('div', { class: 'card' }, h('div', { class: 'deck-group-head' }, h('h3', {}, '일반'), manualOpen), manualForm, manualList),
    h('div', { class: 'card' }, h('div', { class: 'deck-group-head' }, h('h3', {}, '조건'), ruleOpen), ruleForm, ruleList),
  );

  manualOpen.addEventListener('click', () => {
    manualForm.hidden = !manualForm.hidden;
    manualMsg.hidden = true;
    if (!manualForm.hidden) manualName.focus();
  });
  ruleOpen.addEventListener('click', () => {
    ruleForm.hidden = !ruleForm.hidden;
    ruleMsg.hidden = true;
    if (!ruleForm.hidden) ruleName.focus();
  });

  const createManual = () => {
    if (!manualName.value.trim()) {
      manualMsg.textContent = '이름을 입력하세요.';
      manualMsg.hidden = false;
      return;
    }
    createDeck(manualName.value);
    manualName.value = '';
    manualMsg.hidden = true;
    manualForm.hidden = true;
  };
  manualForm.querySelector('.deck-create').addEventListener('click', createManual);
  manualName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') createManual();
  });
  ruleForm.querySelector('.deck-create').addEventListener('click', () => {
    const counted = kind.value === 'mistakes';
    if (counted && (!isPositiveInt(days.value) || !isPositiveInt(count.value))) {
      ruleMsg.textContent = '기간과 횟수는 1 이상의 정수로 쓰세요.';
      ruleMsg.hidden = false;
      return;
    }
    const rule = counted ? { type: 'mistakes', days: Number(days.value), count: Number(count.value) } : { type: kind.value };
    createRuleDeck(ruleName.value.trim() || ruleSentence(rule), rule);
    ruleName.value = '';
    kind.value = 'mistakes';
    sentence.hidden = false;
    days.value = String(DEFAULT_DAYS);
    count.value = String(DEFAULT_COUNT);
    ruleMsg.hidden = true;
    ruleForm.hidden = true;
  });

  allRow.addEventListener('click', () => ctx.openDeck(null));

  function deckRow(deck, langWords, now) {
    const inLang = new Set(langWords.map((w) => w.id));
    const members = wordIdsInDeck(deck.id).filter((id) => inLang.has(id));
    // 「오늘」 은 외우기 탭과 같은 오늘 외울 차례 (하루 새 낱말 한도 포함) 중 이 단어장 낱말 수.
    const today = new Set(todayQueue(langWords, now).map((w) => w.id));
    const due = members.filter((id) => today.has(id)).length;
    const out = deck.kind === 'rule' ? outOfRuleIds(deck, now).filter((id) => inLang.has(id)).length : 0;
    const text = `${deck.name} ${members.length}개 · 오늘 ${due}${out ? ` · 벗어남 ${out}` : ''}`;
    const row = h('button', { type: 'button', class: 'deck-row' }, text);
    row.addEventListener('click', () => ctx.openDeck(deck.id));
    return h('li', { 'data-deck': deck.id }, row);
  }

  function render() {
    const now = Date.now();
    const langWords = wordsOfLangs(ctx.langs());
    allRow.textContent = `모든 낱말 ${langWords.length}개 · 오늘 ${todayQueue(langWords, now).length}`;
    const decks = listDecks();
    const fill = (ul, kind, empty) => {
      const mine = decks.filter((d) => d.kind === kind);
      ul.replaceChildren(...(mine.length ? mine.map((d) => deckRow(d, langWords, now)) : [h('li', { class: 'muted small' }, empty)]));
    };
    fill(manualList, 'manual', '아직 단어장이 없어요.');
    fill(ruleList, 'rule', '아직 조건 단어장이 없어요.');
  }

  return { render };
}

// 「단어」 화면의 「받기」 탭: 주제별 단어 받기 (넣을 언어 하나, 주제, 수준, 개수) 와 직접 넣기. 설정은 wordsSetup 에 기억한다.
// 받은 낱말은 바로 넣지 않고 후보 칸 (word-candidates.js) 에서 고른 것만 넣는다.
import { $, h, fillSelect, remember } from '../dom.js';
import { DIFFICULTIES } from '../topics.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { list } from '../store.js';
import { knownWordTexts } from '../words.js';
import { createCandidates } from './word-candidates.js';
import { createManualForm } from './words-manual-form.js';
import { CUSTOM_WORD_TOPIC, topicGroups } from '../word-topics.js';
import { fetchTopicWords } from '../word-prompts.js';
import { LANGS } from '../word-langs.js';

function setStatus(text, isError = false) {
  const el = $('#w-fetch-status');
  el.textContent = text;
  el.classList.toggle('error', isError);
  el.hidden = !text;
}

function topicOptionNodes(groups) {
  const opts = (items) => items.map((o) => h('option', { value: o.value }, o.label));
  return [
    groups.mine.length ? h('optgroup', { label: '내 주제' }, ...opts(groups.mine)) : '',
    groups.base.length ? h('optgroup', { label: '기본 주제' }, ...opts(groups.base)) : '',
    h('option', { value: CUSTOM_WORD_TOPIC }, '직접 쓰기…'),
  ];
}

// onAdded() 는 낱말을 넣은 뒤 부른다. firstLang() 은 언어 칸에서 고른 첫 언어다.
export function createFetchPane({ firstLang, onAdded }) {
  const saved = remember('wordsSetup') ?? {};
  const langValues = LANGS.map((l) => l.value);
  fillSelect($('#w-fetch-lang'), LANGS, langValues.includes(saved.lang) ? saved.lang : firstLang());
  fillSelect($('#w-level'), DIFFICULTIES.map((d) => ({ value: d, label: d })), saved.level ?? '입문');
  let wantTopic = saved.topic;
  const MIN_COUNT = 1;
  const MAX_COUNT = 30;
  $('#w-fetch-count').value = Number.isInteger(saved.count) && saved.count >= MIN_COUNT && saved.count <= MAX_COUNT ? saved.count : 10;
  // 칸의 값이 1~30 정수면 그 수, 아니면 null.
  const countValue = () => {
    const text = $('#w-fetch-count').value.trim();
    const n = Number(text);
    return text !== '' && Number.isInteger(n) && n >= MIN_COUNT && n <= MAX_COUNT ? n : null;
  };
  const showCount = () => ($('#w-fetch-btn').textContent = `단어 ${countValue() ?? $('#w-fetch-count').value.trim()}개 받기`);
  showCount();

  const save = () => remember('wordsSetup', { lang: $('#w-fetch-lang').value, topic: $('#w-topic').value, level: $('#w-level').value, count: countValue() ?? 10 });

  // 후보 칸은 하나만 열어 둔다. 새로 열면 앞의 것은 조용히 닫는다.
  let candidates = null;
  function showCandidates({ lang, items, source, setStatus }) {
    candidates?.close();
    candidates = createCandidates($('#w-candidates'), {
      lang,
      items,
      source,
      onClose: (text) => {
        setStatus(text);
        if (text) onAdded();
      },
    });
  }
  const showCustom = () => ($('#w-topic-custom-field').hidden = $('#w-topic').value !== CUSTOM_WORD_TOPIC);

  // 주제 칸을 다시 채운다. 고른 값이 아직 있으면 유지한다.
  function render() {
    const select = $('#w-topic');
    const keep = select.options.length ? select.value : wantTopic;
    const groups = topicGroups(list('words'), $('#w-fetch-lang').value);
    select.replaceChildren(...topicOptionNodes(groups));
    const has = [...select.options].some((o) => o.value === keep);
    select.value = has ? keep : (select.options[0]?.value ?? '');
    showCustom();
  }

  async function fetchWords(event) {
    event.preventDefault();
    const lang = $('#w-fetch-lang').value;
    const custom = $('#w-topic').value === CUSTOM_WORD_TOPIC;
    const topic = custom ? $('#w-topic-custom').value.trim() : $('#w-topic').value;
    if (!topic) {
      setStatus('주제를 적어 주세요.', true);
      return;
    }
    const count = countValue();
    if (count === null) {
      setStatus(`개수는 ${MIN_COUNT}~${MAX_COUNT} 사이로 적어 주세요.`, true);
      return;
    }
    const button = $('#w-fetch-btn');
    button.disabled = true;
    setStatus('단어를 받는 중…');
    try {
      const items = await fetchTopicWords({ lang, topic, level: $('#w-level').value, count, known: knownWordTexts(lang), choice: defaultChoice() });
      if (!items.length) {
        setStatus('새로 넣을 단어가 없었어요. 다른 주제나 수준을 골라 보세요.');
        return;
      }
      setStatus('');
      showCandidates({ lang, items, source: `주제: ${topic}`, setStatus });
    } catch (err) {
      setStatus(describeError(err), true);
    } finally {
      button.disabled = false;
    }
  }

  $('#w-fetch-lang').addEventListener('change', () => {
    save();
    setStatus('');
    render();
  });
  $('#w-topic').addEventListener('change', () => {
    save();
    showCustom();
  });
  $('#w-level').addEventListener('change', save);
  $('#w-fetch-count').addEventListener('input', () => {
    showCount();
    save();
  });
  $('#w-fetch').addEventListener('submit', fetchWords);
  createManualForm({ lang: () => $('#w-fetch-lang').value, showCandidates });
  render();
  return { render };
}

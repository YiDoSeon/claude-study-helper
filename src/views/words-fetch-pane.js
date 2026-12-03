// 「단어」 화면의 「받기」 탭: 주제별 단어 받기 (넣을 언어 하나, 주제, 수준). 설정은 wordsSetup 에 기억한다.
import { $, h, fillSelect, remember } from '../dom.js';
import { DIFFICULTIES } from '../topics.js';
import { describeError } from '../api.js';
import { defaultChoice } from '../chat-choice.js';
import { list } from '../store.js';
import { addWords, knownWordTexts } from '../words.js';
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

  const save = () => remember('wordsSetup', { lang: $('#w-fetch-lang').value, topic: $('#w-topic').value, level: $('#w-level').value });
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
    const button = $('#w-fetch-btn');
    button.disabled = true;
    setStatus('단어를 받는 중…');
    try {
      const items = await fetchTopicWords({ lang, topic, level: $('#w-level').value, known: knownWordTexts(lang), choice: defaultChoice() });
      const { added, skipped } = addWords(lang, items, { topic, source: `주제: ${topic}` });
      setStatus(added.length ? `${added.length}개 넣었어요.${skipped ? ` ${skipped}개는 이미 있어서 뺐어요.` : ''} 카드로 외워 보세요.` : '새로 넣을 단어가 없었어요. 다른 주제나 수준을 골라 보세요.');
      onAdded();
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
  $('#w-fetch').addEventListener('submit', fetchWords);
  render();
  return { render };
}

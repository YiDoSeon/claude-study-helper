// 풀기 화면의 「배우기」 칸: 외국어 분야를 고르면 단계 목록과 「배우기」 버튼을 보인다. 배운 단계에는 ✓ 를 붙인다.
import { fillSelect } from './dom.js';
import { onChange } from './store.js';
import { languageCategory, isForeign } from './language.js';
import { stagesOf, findStage } from './curriculum.js';
import { learnedStages, nextStage } from './lesson.js';

// box 안의 select 와 button 을 쓴다. goal 에는 고른 단계에서 배우는 것을 한국어로 보인다. getCategory() 는 풀기 화면에서 고른 분야 이름이다.
// 「배우기」 를 누르면 onStart({ category, lang, stageId }) 를 부른다. 돌려주는 refresh() 는 분야가 바뀔 때 부른다.
export function attachLessonPicker(box, { select, button, goal, getCategory, onStart }) {
  let shownLang = null;
  let userPicked = false; // 지금 언어에서 사용자가 단계를 직접 골랐는지

  function showGoal() {
    goal.textContent = findStage(shownLang, select.value)?.goal ?? '';
  }

  // 사용자가 직접 고른 단계는 유지하고, 아니면 아직 배우지 않은 첫 단계를 고른다.
  function refresh() {
    const category = getCategory();
    const lang = languageCategory(category)?.lang;
    box.hidden = !isForeign(lang);
    if (lang !== shownLang) userPicked = false;
    if (box.hidden) {
      shownLang = null;
      return;
    }
    const learned = learnedStages(lang);
    const selected = userPicked && select.value ? select.value : nextStage(lang)?.id;
    fillSelect(
      select,
      stagesOf(lang).map((s, i) => ({ value: s.id, label: `${learned.has(s.id) ? '✓ ' : ''}${i + 1}. ${s.title}` })),
      selected,
    );
    shownLang = lang;
    showGoal();
  }

  button.addEventListener('click', () => {
    const category = getCategory();
    const lang = languageCategory(category)?.lang;
    if (!isForeign(lang) || !select.value) return;
    // 수업을 받은 뒤 다시 그릴 때 다음 단계가 골라지게 한다.
    userPicked = false;
    onStart({ category, lang, stageId: select.value });
  });
  select.addEventListener('change', () => {
    userPicked = true;
    showGoal();
  });
  // 다른 기기에서 받아 오거나 수업 대화를 지우면 ✓ 가 바뀐다.
  onChange(() => {
    if (!box.hidden) refresh();
  });
  refresh();
  return { refresh };
}

// 「배우기」 수업: 수업 대화를 만드는 값과 배운 단계 표시.
// 수업은 「묻기」 대화 (chats 컬렉션) 에 lesson: { lang, stageId } 를 붙여 둔다. 첫 답을 받아 저장된 수업 대화가 있으면 그 단계를 배운 것으로 본다.
// 그래서 따로 컬렉션을 두지 않고, 수업 대화를 지우면 배운 표시도 사라진다.
import { list, newId } from './store.js';
import { stagesOf, findStage } from './curriculum.js';

// lang 에서 배운 단계 id 의 Set.
export function learnedStages(lang) {
  return new Set(list('chats').filter((c) => c.lesson?.lang === lang).map((c) => c.lesson.stageId));
}

// 아직 배우지 않은 첫 단계. 다 배웠으면 마지막 단계.
export function nextStage(lang) {
  const learned = learnedStages(lang);
  const stages = stagesOf(lang);
  return stages.find((s) => !learned.has(s.id)) ?? stages.at(-1) ?? null;
}

// 새 수업 대화. category 는 분야 이름 (일본어 등) 이다. 저장은 첫 답을 받을 때 묻기 화면이 한다.
export function lessonChat({ category, lang, stageId }) {
  const stage = findStage(lang, stageId);
  return {
    id: newId(),
    at: Date.now(),
    title: `수업: ${stage.title}`,
    category,
    topic: { path: [category, stage.title], detail: '' },
    lesson: { lang, stageId },
    history: [],
    messages: [],
  };
}

// 수업을 여는 첫 질문. 화면에 학습자 질문으로 보인다.
export function lessonRequest(lang, stageId) {
  return `「${findStage(lang, stageId).title}」 수업을 해 주세요.`;
}

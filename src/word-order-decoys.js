// 낱말 배열 문제의 함정 조각 (question.decoys): 중급과 심화에서 정답 조각 사이에 섞는, 문장에 쓰지 않는 조각.
// 함정이 없으면 남은 조각만 보고 순서를 짐작할 수 있다. 함정이 생기기 전에 저장한 기록에는 decoys 가 없다.
import { stripSpeech } from './speech.js';

const DECOY_COUNTS = { 중급: 2, 심화: 3 };

// 출제 프롬프트의 필드 규칙.
export const DECOY_RULES = `- decoys: word_order 에서 문장에 쓰지 않는 함정 조각. 난이도가 중급이면 ${DECOY_COUNTS.중급}개, 심화면 ${DECOY_COUNTS.심화}개 적는다. 입문과 기초, word_order 가 아닌 문제는 빈 배열.
  - tiles 의 조각 하나와 헷갈릴 만한 것으로 만든다. 조사, 활용형, 시제, 전치사, 양사, 뜻이 비슷한 낱말만 다르게 한다. 문장과 상관없는 낱말은 쓰지 않는다.
  - 함정 조각을 넣거나 정답 조각과 바꾸면 문법이 틀리거나 prompt 의 뜻과 달라져야 한다. 바꿔도 맞는 문장이 되는 조각은 쓰지 않는다.
  - tiles 와 같은 크기로 나눈다. 문장의 첫 조각이나 마지막 조각과 헷갈리게 만든 함정은 대문자와 문장 부호도 그 조각과 똑같이 맞춘다.
  - prompt 에는 함정 조각이 무엇인지 쓰지 않는다. explanation 에는 함정 조각마다 왜 맞지 않는지 한 줄씩 쓴다.`;

// 채점 프롬프트의 규칙.
export const DECOY_GRADE_RULES = `- 낱말 배열에 쓰지 않는 조각이 섞여 있을 수 있다. 학습자가 그 조각을 썼거나 필요한 조각을 빠뜨렸어도 문법에 맞고 뜻이 같으면 맞다. 문법이 틀리거나 뜻이 달라지면 correct 가 아니고, feedback 에 어느 조각 때문인지 쓴다.`;

// 양 끝의 문장 부호와 대소문자만 다른 조각은 같은 조각으로 본다. 안쪽 부호는 남긴다 (its 와 it's 는 다르다).
const keyOf = (text) => stripSpeech(text).replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '').toLowerCase();

// 이 난이도에서 쓸 함정 조각. 빈 조각, 정답 조각과 같은 조각, 겹치는 조각은 뺀다.
export function pickDecoys(question, difficulty) {
  const seen = new Set(question.tiles.map(keyOf));
  const decoys = (question.decoys ?? []).filter((text) => {
    const key = keyOf(text);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return decoys.slice(0, DECOY_COUNTS[difficulty] ?? 0);
}

// 함정 조각이 있어야 하는 문제인데 쓸 것이 없으면 그 점을 문장으로 돌려준다. 맞으면 null.
export function decoyProblem(question, difficulty) {
  const count = DECOY_COUNTS[difficulty];
  if (question.type !== 'word_order' || !count || pickDecoys(question, difficulty).length) return null;
  return `${difficulty} word_order 인데 쓸 수 있는 함정 조각이 없다. decoys 에 tiles 와 겹치지 않는 조각을 ${count}개 넣어라.`;
}

// 채점 요청, 튜터 첫 메시지, 기록 상세에 적는 줄. 함정 조각이 없으면 빈 글.
export const decoyLine = (question) =>
  question.decoys?.length ? `쓰지 않는 조각: ${question.decoys.map(stripSpeech).join(' / ')}` : '';

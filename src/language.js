// 언어 공부 분야 (topics.js 에서 lang 이 있는 분야): 주제가 어느 언어인지, 그 분야에서 고를 문제 형식.
import { TOPICS, QUESTION_TYPES } from './topics.js';

// 외국어 분야의 형식. 학습자가 그 언어를 치지 않아도 풀 수 있는 형식을 앞에 둔다.
const FOREIGN_TYPES = [
  { id: 'auto', label: '자동' },
  { id: 'multiple_choice', label: '객관식' },
  { id: 'word_order', label: '낱말 배열' },
  { id: 'translate', label: '번역' },
  { id: 'short_answer', label: '단답형' },
];

// 국어 분야의 형식. 코드 읽기만 뺀다.
const KOREAN_TYPES = QUESTION_TYPES.filter((t) => t.id !== 'code_reading');

// 분야 이름 (주제 경로의 첫 칸) 으로 언어 분야를 찾는다. 언어 분야가 아니면 null.
export function languageCategory(label) {
  return TOPICS.find((t) => t.lang && t.label === label) ?? null;
}

// 주제 ({ path, detail }) 의 언어 코드 (en, ja, zh, ko). 언어 분야가 아니면 null.
export function languageOf(topic) {
  return languageCategory(topic?.path?.[0])?.lang ?? null;
}

export const isForeign = (lang) => !!lang && lang !== 'ko';

// 분야 이름에 맞는 문제 형식 목록.
export function questionTypesFor(label) {
  const lang = languageCategory(label)?.lang;
  if (!lang) return QUESTION_TYPES;
  return isForeign(lang) ? FOREIGN_TYPES : KOREAN_TYPES;
}

// 분야 이름에 맞는 세부 주제 칸의 예시.
export function detailPlaceholder(label) {
  const lang = languageCategory(label)?.lang;
  if (!lang) return '예: 클로저, 해시 충돌 처리';
  return isForeign(lang) ? '예: 과거형, 음식 주문하기' : '예: 사이시옷, -던/-든';
}

// 답 칸의 안내 글. 일본어와 중국어는 로마자와 병음으로 써도 된다.
export function answerPlaceholder(lang) {
  if (lang === 'ja') return '답을 적어 주세요 (한국어나 로마자로 써도 돼요)';
  if (lang === 'zh') return '답을 적어 주세요 (한국어나 병음으로 써도 돼요)';
  return '답을 적어 주세요';
}

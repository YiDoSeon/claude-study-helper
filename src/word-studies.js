// AI 결과 기록: store 의 wordStudies 컬렉션. 화면을 모르는 함수만 둔다.
// 항목: { id, kind, wordIds, lang, input, result, note, at }. note 는 사용자 메모, 기억 고리 글 고치기는 result 를 고쳐 같은 항목에 put 한다.
import { list, get, put, remove, newId } from './store.js';

// 종류 이름 표. 6b~6d 의 종류는 여기에 더한다 (기록 탭의 종류 칩과 줄의 종류 이름이 이 표를 쓴다).
export const STUDY_KINDS = {
  contrast: '헷갈림 구별',
  mnemonic: '기억 고리',
  sentences: '문장 만들기',
  correction: '내 문장 첨삭',
  expand: '낱말 넓히기',
  cloze: '빈칸 문제',
  analysis: '오답 분석',
  kanji: '한자 풀이',
  listening: '듣기 문장',
};

export function addStudy({ kind, wordIds, lang, input, result }, now = Date.now()) {
  return put('wordStudies', { id: newId(), kind, wordIds, lang, input, result, note: '', at: now });
}

// 최근 것부터. 같은 시각이면 나중에 넣은 것이 먼저다.
function newestFirst(items) {
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => b.item.at - a.item.at || b.i - a.i)
    .map((x) => x.item);
}

export function listStudies() {
  return newestFirst(list('wordStudies'));
}

export function studiesOf(wordId) {
  return newestFirst(list('wordStudies').filter((s) => s.wordIds?.includes(wordId)));
}

export function setStudyNote(id, note) {
  const item = get('wordStudies', id);
  return item ? put('wordStudies', { ...item, note }) : undefined;
}

export function updateStudyResult(id, result) {
  const item = get('wordStudies', id);
  return item ? put('wordStudies', { ...item, result }) : undefined;
}

export function removeStudy(id) {
  remove('wordStudies', id);
}

// 가장 최근 기억 고리 기록 (result.text 가 글). 없으면 undefined.
export function latestMnemonic(wordId) {
  return studiesOf(wordId).find((s) => s.kind === 'mnemonic' && typeof s.result?.text === 'string' && s.result.text !== '');
}

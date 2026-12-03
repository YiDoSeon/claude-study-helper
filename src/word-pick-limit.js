// 문장 만들기와 내 문장 첨삭에 넘길 낱말 고르기: 한 언어만, 최대 10개. 화면을 모르는 함수만 둔다.
export const MAX_STUDY_WORDS = 10;

// words 는 낱말 항목들. 돌려주는 값: { error } (언어가 섞임) 또는 { lang, words (앞 10개), trimmed (10개를 넘어 잘랐는지) }.
export function pickStudyWords(words) {
  if (new Set(words.map((w) => w.lang)).size > 1) return { error: '한 언어 낱말만 골라 주세요.' };
  return { lang: words[0]?.lang, words: words.slice(0, MAX_STUDY_WORDS), trimmed: words.length > MAX_STUDY_WORDS };
}

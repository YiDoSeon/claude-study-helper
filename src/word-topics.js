// 「단어」 화면의 주제별 단어 받기에서 고를 주제. 외국어는 WORD_TOPICS, 국어는 KO_WORD_TOPICS 를 기본 목록으로 쓰고, 직접 쓸 수도 있다.
export const WORD_TOPICS = [
  '인사와 기본 표현',
  '숫자와 세는 말',
  '시간과 날짜',
  '가족과 사람',
  '음식과 음료',
  '쇼핑과 돈',
  '교통과 길 찾기',
  '날씨와 계절',
  '감정과 성격',
  '집과 생활',
  '학교와 직장',
  '여행',
  '건강과 몸',
  '자주 쓰는 동사',
  '자주 쓰는 형용사',
  '개발과 컴퓨터',
];

// 받을 언어가 국어일 때의 기본 주제.
export const KO_WORD_TOPICS = ['한자어', '고유어', '헷갈리는 맞춤법', '관용구', '사자성어', '속담', '업무 문서 어휘'];

export const CUSTOM_WORD_TOPIC = '__custom__';

// 받기 화면의 주제 칸 목록 (화면을 모르는 순수 함수).
// words 는 모든 낱말, lang 은 받을 언어. 돌려주는 값: { mine, base }, 항목은 { value, label }.
// mine: 낱말에 붙은 모든 주제 (빈 것 제외), 라벨은 「음식과 음료 (24)」 꼴로 lang 낱말 수를 붙이고 수가 많은 순.
// base: 기본 주제 (lang 이 ko 면 KO_WORD_TOPICS, 아니면 WORD_TOPICS) 중 mine 에 없는 것.
export function topicGroups(words, lang) {
  const counts = new Map();
  for (const w of words) {
    if (!w.topic) continue;
    counts.set(w.topic, (counts.get(w.topic) ?? 0) + (w.lang === lang ? 1 : 0));
  }
  const mine = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([topic, n]) => ({ value: topic, label: `${topic} (${n})` }));
  const base = (lang === 'ko' ? KO_WORD_TOPICS : WORD_TOPICS).filter((t) => !counts.has(t)).map((t) => ({ value: t, label: t }));
  return { mine, base };
}

// 가나 글자표: 히라가나 기본 (50음)·탁음과 반탁음·요음의 글자, 로마자 (헵번식), 한글 발음, 표의 줄 배치, 모양이 비슷한 글자 묶음.
// 가타카나는 히라가나 글자 코드에 0x60 을 더해 만든다.

// 줄마다 [히라가나, 로마자, 한글] 다섯 칸. null 은 빈칸이다.
const BASIC = [
  [['あ', 'a', '아'], ['い', 'i', '이'], ['う', 'u', '우'], ['え', 'e', '에'], ['お', 'o', '오']],
  [['か', 'ka', '카'], ['き', 'ki', '키'], ['く', 'ku', '쿠'], ['け', 'ke', '케'], ['こ', 'ko', '코']],
  [['さ', 'sa', '사'], ['し', 'shi', '시'], ['す', 'su', '스'], ['せ', 'se', '세'], ['そ', 'so', '소']],
  [['た', 'ta', '타'], ['ち', 'chi', '치'], ['つ', 'tsu', '츠'], ['て', 'te', '테'], ['と', 'to', '토']],
  [['な', 'na', '나'], ['に', 'ni', '니'], ['ぬ', 'nu', '누'], ['ね', 'ne', '네'], ['の', 'no', '노']],
  [['は', 'ha', '하'], ['ひ', 'hi', '히'], ['ふ', 'fu', '후'], ['へ', 'he', '헤'], ['ほ', 'ho', '호']],
  [['ま', 'ma', '마'], ['み', 'mi', '미'], ['む', 'mu', '무'], ['め', 'me', '메'], ['も', 'mo', '모']],
  [['や', 'ya', '야'], null, ['ゆ', 'yu', '유'], null, ['よ', 'yo', '요']],
  [['ら', 'ra', '라'], ['り', 'ri', '리'], ['る', 'ru', '루'], ['れ', 're', '레'], ['ろ', 'ro', '로']],
  [['わ', 'wa', '와'], null, null, null, ['を', 'wo', '오']],
  [['ん', 'n', '응'], null, null, null, null],
];

const DAKUTEN = [
  [['が', 'ga', '가'], ['ぎ', 'gi', '기'], ['ぐ', 'gu', '구'], ['げ', 'ge', '게'], ['ご', 'go', '고']],
  [['ざ', 'za', '자'], ['じ', 'ji', '지'], ['ず', 'zu', '즈'], ['ぜ', 'ze', '제'], ['ぞ', 'zo', '조']],
  [['だ', 'da', '다'], ['ぢ', 'ji', '지'], ['づ', 'zu', '즈'], ['で', 'de', '데'], ['ど', 'do', '도']],
  [['ば', 'ba', '바'], ['び', 'bi', '비'], ['ぶ', 'bu', '부'], ['べ', 'be', '베'], ['ぼ', 'bo', '보']],
  [['ぱ', 'pa', '파'], ['ぴ', 'pi', '피'], ['ぷ', 'pu', '푸'], ['ぺ', 'pe', '페'], ['ぽ', 'po', '포']],
];

// 요음은 세 칸 (ゃ ゅ ょ).
const YOON = [
  [['きゃ', 'kya', '캬'], ['きゅ', 'kyu', '큐'], ['きょ', 'kyo', '쿄']],
  [['しゃ', 'sha', '샤'], ['しゅ', 'shu', '슈'], ['しょ', 'sho', '쇼']],
  [['ちゃ', 'cha', '차'], ['ちゅ', 'chu', '추'], ['ちょ', 'cho', '초']],
  [['にゃ', 'nya', '냐'], ['にゅ', 'nyu', '뉴'], ['にょ', 'nyo', '뇨']],
  [['ひゃ', 'hya', '햐'], ['ひゅ', 'hyu', '휴'], ['ひょ', 'hyo', '효']],
  [['みゃ', 'mya', '먀'], ['みゅ', 'myu', '뮤'], ['みょ', 'myo', '묘']],
  [['りゃ', 'rya', '랴'], ['りゅ', 'ryu', '류'], ['りょ', 'ryo', '료']],
  [['ぎゃ', 'gya', '갸'], ['ぎゅ', 'gyu', '규'], ['ぎょ', 'gyo', '교']],
  [['じゃ', 'ja', '자'], ['じゅ', 'ju', '주'], ['じょ', 'jo', '조']],
  [['びゃ', 'bya', '뱌'], ['びゅ', 'byu', '뷰'], ['びょ', 'byo', '뵤']],
  [['ぴゃ', 'pya', '퍄'], ['ぴゅ', 'pyu', '퓨'], ['ぴょ', 'pyo', '표']],
];

export const GROUPS = [
  { value: 'basic', label: '기본', rows: BASIC },
  { value: 'dakuten', label: '탁음·반탁음', rows: DAKUTEN },
  { value: 'yoon', label: '요음', rows: YOON },
];

export const SCRIPTS = [
  { value: 'h', label: '히라가나' },
  { value: 'k', label: '가타카나' },
];

export const toKatakana = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

// 글자 하나: { id ('h:あ' 꼴, 진도 기록의 id), script, text (그 글자), hira, romaji, hangul, group, sound }.
// sound 는 들어서 구별되지 않는 글자를 같게 본 값이다 (じ·ぢ, ず·づ, お·を).
function item(script, [hira, romaji, hangul], group) {
  const text = script === 'k' ? toKatakana(hira) : hira;
  return { id: `${script}:${text}`, script, text, hira, romaji, hangul, group, sound: romaji === 'wo' ? 'o' : romaji };
}

// 그 글자 무리의 표: 줄마다 칸 배열 (빈칸은 null).
export const tableRows = (script, group) => GROUPS.find((g) => g.value === group).rows.map((row) => row.map((cell) => (cell ? item(script, cell, group) : null)));

// 고른 글자 종류와 무리의 글자 전부.
export const kanaItems = (scripts, groups) => scripts.flatMap((s) => groups.flatMap((g) => tableRows(s, g).flat().filter(Boolean)));

// 모양이 비슷한 글자 묶음. 퀴즈 오답 보기를 먼저 여기서 뽑는다.
const LOOKALIKE = [
  'さちき', 'ぬめ', 'ねれわ', 'るろ', 'はほけ', 'いり', 'こにた', 'うつら', 'あおめ', 'まも', 'そて', 'くへ', 'ばぱ', 'びぴ', 'ぶぷ', 'べぺ', 'ぼぽ',
  'シツンソ', 'クケタワウフ', 'スヌフ', 'チテナメ', 'コユロ', 'アマ', 'ノメソ', 'ハル', 'カヤ', 'エニ', 'オホ', 'セヒ', 'レル', 'バパ', 'ビピ', 'ブプ', 'ベペ', 'ボポ',
];

// 글자와 모양이 비슷한 글자들 (요음은 앞 글자로 본다).
export function lookalikesOf(text) {
  const head = [...text][0];
  const out = new Set();
  for (const g of LOOKALIKE) if (g.includes(head)) for (const c of g) if (c !== head) out.add(c + text.slice(1));
  return [...out];
}

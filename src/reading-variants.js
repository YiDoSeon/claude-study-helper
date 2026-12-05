// 「읽는 법 고르기」 퀴즈의 헷갈리는 오답 읽기 만들기: 히라가나 읽기에서 장음, 작은 っ, 탁음, 요음 (ゃゅょ) 중 하나만 바꾼 읽기.
// 예: がっこう → がこう, がっこ, かっこう. 앱이 만드는 글이고 모델을 부르지 않는다.

const DAKU = { か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ', た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' };
const UNDAKU = Object.fromEntries(Object.entries(DAKU).map(([a, b]) => [b, a]));
const SMALL = { ゃ: 'や', ゅ: 'ゆ', ょ: 'よ' };
const O_ROW = 'おこそとのほもよろごぞどぼぽょ';
const U_ROW = 'うくすつぬふむゆるぐずづぶぷゅ';
const E_ROW = 'えけせてねへめれげぜでべぺ';
const GEMINATE_NEXT = 'かきくけこさしすせそたちつてとぱぴぷぺぽ';

const swapAt = (s, i, c) => s.slice(0, i) + c + s.slice(i + 1);

// kana 를 한 군데만 바꾼 읽기들 (kana 와 다르고 서로 겹치지 않는다).
export function readingVariants(kana) {
  const s = String(kana ?? '');
  const out = new Set();
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const prev = s[i - 1] ?? '';
    // 장음 빼기 (こう → こ, けい → け) 와 늘리기 (こ → こう)
    if (i > 0 && ((c === 'う' && (O_ROW.includes(prev) || U_ROW.includes(prev))) || (c === 'い' && E_ROW.includes(prev)))) out.add(s.slice(0, i) + s.slice(i + 1));
    if (O_ROW.includes(c) && s[i + 1] !== 'う') out.add(s.slice(0, i + 1) + 'う' + s.slice(i + 1));
    // 작은 っ 빼기와 넣기
    if (c === 'っ') out.add(s.slice(0, i) + s.slice(i + 1));
    if (i > 0 && GEMINATE_NEXT.includes(c) && prev !== 'っ' && prev !== 'ん') out.add(s.slice(0, i) + 'っ' + s.slice(i));
    // 탁음 붙이기·떼기
    if (DAKU[c]) out.add(swapAt(s, i, DAKU[c]));
    if (UNDAKU[c]) out.add(swapAt(s, i, UNDAKU[c]));
    // 요음을 큰 글자로
    if (SMALL[c]) out.add(swapAt(s, i, SMALL[c]));
  }
  out.delete(s);
  return [...out].filter((v) => v.length > 0);
}

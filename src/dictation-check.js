// 받아쓰기 채점: 쓴 글과 정답 글을 대소문자·문장 부호·띄어쓰기를 빼고 맞춰 보고, 정답에서 놓친 부분을 표시할 조각으로 나눈다.
// 띄어 쓰는 언어 (영어·국어) 는 낱말 단위로, 일본어·중국어는 글자 단위로 맞춘다. 일본어는 가타카나를 히라가나로 바꿔 맞춘다. 화면을 모른다.

const NO_SPACES = new Set(['ja', 'zh']);
const toHiragana = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

// 비교에 쓰는 글: NFKC, 소문자, 문장 부호와 기호를 뺀다. 일본어는 히라가나로.
function keyOf(text, lang) {
  const k = String(text).normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}]/gu, '');
  return lang === 'ja' ? toHiragana(k) : k;
}

// 글을 조각으로: [{ text, key }]. key 가 빈 조각 (띄어쓰기·문장 부호) 은 채점에서 뺀다.
// 반각 가타카나의 탁점처럼 글자를 나누면 따로 떨어지는 것이 있어, 나누기 전에 글 전체를 NFKC 로 맞춘다.
function tokens(text, lang) {
  const whole = String(text).normalize('NFKC');
  const parts = NO_SPACES.has(lang) ? [...whole] : whole.split(/(\s+)/);
  return parts.filter((p) => p !== '').map((p) => ({ text: p, key: /^\s+$/.test(p) ? '' : keyOf(p, lang) }));
}

// a, b 의 최장 공통 부분열에서 a 쪽의 맞은 자리.
function matchedIndexes(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hit = new Set();
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      hit.add(i);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i += 1;
    else j += 1;
  }
  return hit;
}

// input 을 accepts (맞다고 볼 글들) 와 맞춘다.
// 돌려주는 값: { ok, score (0~1, 정답 조각 중 맞힌 몫), answer (가장 가까운 정답 글), parts: [{ text, missed }] (정답 글을 놓친 조각 표시와 함께) }.
export function checkDictation(input, accepts, lang) {
  const typedKeys = tokens(input, lang).filter((t) => t.key).map((t) => t.key);
  let best = null;
  for (const answer of accepts) {
    const toks = tokens(answer, lang);
    const scored = toks.map((t, i) => ({ ...t, i })).filter((t) => t.key);
    const hit = matchedIndexes(scored.map((t) => t.key), typedKeys);
    const hitIdx = new Set([...hit].map((n) => scored[n].i));
    const score = scored.length ? hit.size / scored.length : 0;
    const ok = scored.map((t) => t.key).join('') === typedKeys.join('');
    const parts = toks.map((t, i) => ({ text: t.text, missed: Boolean(t.key) && !hitIdx.has(i) }));
    const cand = { ok, score, answer, parts };
    if (!best || cand.ok > best.ok || (cand.ok === best.ok && cand.score > best.score)) best = cand;
  }
  return best ?? { ok: false, score: 0, answer: '', parts: [] };
}

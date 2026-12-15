// 릴리스 정보를 받는 GET 요청: 시간 제한을 두고 { status, data } 또는 { status, text } 로 돌려준다.
// 토큰은 보내지 않는다 (동기화 토큰이 다른 저장소나 다른 서비스로 나가지 않게).
const JSON_TIMEOUT_MS = 8000;
const TEXT_TIMEOUT_MS = 30000; // Unity x.y.0f1 노트는 약 670KB 다.

async function get(url, timeout, headers, read) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    return { status: res.status, body: res.ok ? await read(res) : null };
  } finally {
    clearTimeout(timer);
  }
}

// 성공이 아니면 data 는 null. 연결하지 못하거나 시간이 지나면 예외를 던진다.
export async function getJson(url, headers = {}) {
  const { status, body } = await get(url, JSON_TIMEOUT_MS, headers, (res) => res.json());
  return { status, data: body };
}

// 성공이 아니면 text 는 null.
export async function getText(url) {
  const { status, body } = await get(url, TEXT_TIMEOUT_MS, {}, (res) => res.text());
  return { status, text: body };
}

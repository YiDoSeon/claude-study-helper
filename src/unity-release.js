// Unity 에디터 릴리스를 Unity 릴리스 API 로 받는다: 버전 목록, 버전 하나 찾기, 질문 속 Unity 릴리스 링크를 모델에게만 보내는 글로 만들기.
// Unity 는 GitHub 릴리스로 배포하지 않는다. services.api.unity.com 은 브라우저에서 바로 부를 수 있다 (2026-12-15, Access-Control-Allow-Origin: *).
import { getJson, getText } from './release-http.js';

const API = 'https://services.api.unity.com/unity/editor/release/v1/releases';
const PAGE_SIZE = 25; // API 가 받는 최댓값
const STABLE_STREAMS = ['LTS', 'SUPPORTED', 'TECH'];
const MAX_LINKS = 2; // 질문 하나에서 받아 오는 링크 수
// /releases/editor/whats-new/6000.3.30f1, /releases/editor/beta/7000.0.0b1, /releases/editor/alpha/7000.0.0a23
const UNITY_LINK = /https?:\/\/unity\.com\/(?:[a-z-]+\/)?releases\/editor\/(?:whats-new|beta|alpha)\/(\d+\.\d+\.\d+(?:[a-z]\d+)?)/gi;

const PAGE_PATHS = { BETA: 'beta', ALPHA: 'alpha' };
const pageUrl = ({ version, stream }) => `https://unity.com/releases/editor/${PAGE_PATHS[stream] ?? 'whats-new'}/${version}`;

// 노트 파일이 있는 storage.googleapis.com/<버킷>/<경로> 는 다른 출처의 요청을 허용하지 않는다.
// 같은 파일을 Cloud Storage JSON API 주소로 부르면 허용한다 (2026-12-15).
export function storageApiUrl(url) {
  const m = /^https:\/\/storage\.googleapis\.com\/([^/]+)\/(.+)$/.exec(url ?? '');
  return m ? `https://storage.googleapis.com/storage/v1/b/${m[1]}/o/${encodeURIComponent(decodeURIComponent(m[2]))}` : null;
}

const toVersion = (r) => ({
  version: r.version,
  date: r.releaseDate,
  prerelease: !STABLE_STREAMS.includes(r.stream),
  label: r.stream,
  url: pageUrl(r),
  notesUrl: r.releaseNotes?.url,
});

async function query(params) {
  const { status, data } = await getJson(`${API}?${new URLSearchParams([...params, ['limit', PAGE_SIZE], ['order', 'RELEASE_DATE_DESC']])}`);
  if (!data) throw new Error(`Unity API 오류 ${status}`);
  return data;
}

// 최근 버전부터 { versions, more: 다음 쪽이 있는지 }. page 는 0 부터.
export async function listUnityVersions({ page = 0, prerelease = false } = {}) {
  const streams = prerelease ? [] : STABLE_STREAMS.map((s) => ['stream', s]);
  const data = await query([...streams, ['offset', page * PAGE_SIZE]]);
  return { versions: data.results.map(toVersion), more: (page + 1) * PAGE_SIZE < data.total };
}

// 6000.3.30f1 처럼 다 적으면 그 버전, 6000.3 처럼 앞부분만 적으면 그 안에서 가장 최근 버전. 없으면 null.
export async function findUnityVersion(text) {
  const wanted = text.trim();
  if (!/^\d+(\.\d+)*([a-z]\d+)?$/i.test(wanted)) return null;
  const { results } = await query([['version', wanted]]);
  const found =
    results.find((r) => r.version === wanted) ??
    // 2022.3.1 이 2022.3.10f1 을 고르지 않게 숫자가 이어지는 버전은 뺀다.
    results.find((r) => r.version.startsWith(wanted) && !/^\d/.test(r.version.slice(wanted.length)));
  return found ? toVersion(found) : null;
}

// 이슈 번호마다 붙은 이슈 트래커 주소를 빼고 번호만 남긴다. 항목 글은 빼지 않는다. 주소가 전체 글의 약 20% 다.
export const stripIssueLinks = (text) => text.replace(/\[(UUM-\d+)\]\(https?:\/\/issuetracker\.unity[^)]*\)/g, '$1');

// 받은 노트 본문. 고르기 칸에서 길이를 재려고 받은 것을 질문을 보낼 때 다시 쓴다.
const notesCache = new Map();

// { status, text }. text 는 모델에게 보낼 모양이고, 받지 못했으면 null.
async function loadNotes({ notesUrl }) {
  const url = storageApiUrl(notesUrl);
  if (!url) return { status: '노트 주소 없음', text: null };
  if (notesCache.has(url)) return { status: 200, text: notesCache.get(url) };
  const { status, text } = await getText(`${url}?alt=media`);
  if (text == null) return { status, text };
  notesCache.set(url, stripIssueLinks(text).trim());
  return { status, text: notesCache.get(url) };
}

// 보낼 본문의 글자 수. 파일 정보의 size 는 gzip 으로 줄인 크기라 (2026-12-15) 본문을 받아서 잰다. 알 수 없으면 null.
export async function unityNotesSize(version) {
  return (await loadNotes(version)).text?.length ?? null;
}

export function findUnityLinks(text) {
  return [...new Set([...text.matchAll(UNITY_LINK)].map(([, version]) => version))];
}

// github-release.js 의 fetchReleaseNotes 와 같은 모양 { note, sources } 을 돌려준다.
export async function fetchUnityNotes(text) {
  const wanted = findUnityLinks(text).slice(0, MAX_LINKS);
  if (!wanted.length) return { note: '', sources: [] };
  const retrievedAt = new Date().toISOString();
  const parts = [];
  const sources = [];
  for (const name of wanted) {
    try {
      const found = await findUnityVersion(name);
      if (!found) {
        parts.push(`- Unity ${name}: Unity 릴리스 API 에 이 버전이 없다.`);
        continue;
      }
      const { status, text: body } = await loadNotes(found);
      if (body == null) {
        parts.push(`- Unity ${found.version}: 릴리스 노트를 받지 못했다 (${status}). 필요하면 web_fetch 로 ${found.url} 을 연다.`);
        continue;
      }
      parts.push([`### Unity ${found.version} (${found.label})`, `발행: ${found.date}`, `주소: ${found.url}`, '', body || '(본문 없음)'].join('\n'));
      sources.push({ url: found.url, title: `Unity ${found.version}`, retrievedAt });
    } catch {
      parts.push(`- Unity ${name}: Unity 릴리스 API 에 연결하지 못했다. 필요하면 web_fetch 로 연다.`);
    }
  }
  const note = [
    '',
    '',
    `<unity_releases retrieved_at="${retrievedAt}">`,
    '앱이 Unity 릴리스 API 로 방금 받아 온 릴리스 노트다. web_fetch 가 주는 사본보다 새 내용이다.',
    '',
    parts.join('\n\n'),
    '</unity_releases>',
  ].join('\n');
  return { note, sources };
}

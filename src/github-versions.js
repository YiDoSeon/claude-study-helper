// GitHub 저장소의 릴리스 버전 목록과 버전 하나 찾기. 릴리스 고르기 칸 (release-picker.js) 이 쓴다.
// 질문 속 링크의 본문을 받는 일은 github-release.js 가 맡는다.
import { getJson } from './release-http.js';

const PAGE_SIZE = 30;
const HEADERS = { Accept: 'application/vnd.github+json' };

const toVersion = (r) => ({
  version: r.tag_name,
  date: r.published_at,
  prerelease: r.prerelease,
  label: r.prerelease ? '미리보기' : '',
  url: r.html_url,
  size: (r.body ?? '').length,
});

function problem(status) {
  if (status === 404) return 'GitHub 에 이 저장소가 없거나 비공개예요.';
  if (status === 403 || status === 429) return 'GitHub 호출 한도 (시간당 60회) 를 넘었어요. 잠시 뒤에 다시 열어 주세요.';
  return `GitHub API 오류 ${status}`;
}

// 최근 버전부터 { versions, more: 다음 쪽이 있을 수 있는지 }. page 는 0 부터.
// API 는 만든 순서로 주므로 발행 시각으로 다시 정렬한다.
export async function listGithubVersions(repo, { page = 0, prerelease = false } = {}) {
  const { status, data } = await getJson(`https://api.github.com/repos/${repo}/releases?per_page=${PAGE_SIZE}&page=${page + 1}`, HEADERS);
  if (!data) throw new Error(problem(status));
  const versions = data
    .filter((r) => !r.draft && (prerelease || !r.prerelease))
    .map(toVersion)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return { versions, more: data.length === PAGE_SIZE };
}

// 적은 태그 그대로 찾고, 없으면 앞의 v 를 붙이거나 떼어 한 번 더 찾는다. 없으면 null.
export async function findGithubVersion(repo, text) {
  const tag = text.trim();
  if (!tag) return null;
  for (const name of [tag, /^v/i.test(tag) ? tag.slice(1) : `v${tag}`]) {
    const { status, data } = await getJson(`https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(name)}`, HEADERS);
    if (data) return toVersion(data);
    if (status !== 404) throw new Error(problem(status));
  }
  return null;
}

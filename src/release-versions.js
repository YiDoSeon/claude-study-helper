// 대상 (release-targets.js) 의 종류에 맞는 API 로 버전 목록, 버전 하나, 본문 크기를 받는다.
// 버전: { version, date, prerelease, label, url: 릴리스 페이지, size?: 본문 글자 수 }
import { listGithubVersions, findGithubVersion } from './github-versions.js';
import { listUnityVersions, findUnityVersion, unityNotesSize } from './unity-release.js';

const CACHE_MS = 5 * 60 * 1000; // 같은 목록을 다시 받지 않는 시간. GitHub 는 시간당 60회까지만 받는다.
const cache = new Map();

export async function listVersions(target, options = {}) {
  const key = `${target.id}/${options.page ?? 0}/${!!options.prerelease}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.result;
  const result = target.kind === 'unity' ? await listUnityVersions(options) : await listGithubVersions(target.repo, options);
  cache.set(key, { at: Date.now(), result });
  return result;
}

export const findVersion = (target, text) =>
  target.kind === 'unity' ? findUnityVersion(text) : findGithubVersion(target.repo, text);

// 본문 크기. Unity 는 노트 본문을 받아야 안다. 알 수 없으면 null.
export async function versionSize(target, version) {
  if (version.size != null) return version.size;
  if (target.kind !== 'unity') return null;
  version.size = await unityNotesSize(version);
  return version.size;
}

// 릴리스를 물어볼 대상 목록: 기본 대상과 사용자가 더한 GitHub 저장소 (store 의 releaseTargets 컬렉션, 동기화된다).
// 더한 대상의 항목: { id, repo: 'owner/name' }. 삭제 표시는 되돌릴 수 없으므로 id 를 저장소 이름으로 하지 않는다 (지운 저장소를 다시 더할 수 있게).
import { list, put, remove, newId } from './store.js';

// kind 가 'github' 면 repo 의 릴리스, 'unity' 면 Unity 릴리스 API 를 쓴다 (release-versions.js).
const DEFAULT_TARGETS = [
  { id: 'claude-code', name: 'Claude Code', kind: 'github', repo: 'anthropics/claude-code' },
  { id: 'unity', name: 'Unity', kind: 'unity' },
  { id: 'photocraft', name: 'PhotoCraft', kind: 'github', repo: 'storytold/photocraft' },
];

const sameRepo = (a, b) => a?.toLowerCase() === b?.toLowerCase();

// [{ id, name, kind, repo?, custom? }]. 두 기기에서 같은 저장소를 따로 더했으면 하나만 보인다.
export function releaseTargets() {
  const targets = [...DEFAULT_TARGETS];
  for (const { id, repo } of list('releaseTargets').sort((a, b) => a.id.localeCompare(b.id))) {
    if (!targets.some((t) => sameRepo(t.repo, repo))) targets.push({ id, name: repo.split('/')[1], kind: 'github', repo, custom: true });
  }
  return targets;
}

// GitHub 주소나 owner/name 에서 'owner/name' 을 꺼낸다. 아니면 null.
export function parseRepo(text) {
  const m = /^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(text.trim());
  return m ? `${m[1]}/${m[2]}` : null;
}

export const findTarget = (repo) => releaseTargets().find((t) => sameRepo(t.repo, repo));

// 더한 대상을 돌려준다. 이미 있으면 그 대상을 돌려준다.
export function addTarget(repo) {
  if (!findTarget(repo)) put('releaseTargets', { id: newId(), repo });
  return findTarget(repo);
}

// 같은 저장소가 다른 기기에서도 더해져 항목이 둘일 수 있으므로 모두 지운다.
export function removeTarget(repo) {
  for (const item of list('releaseTargets')) if (sameRepo(item.repo, repo)) remove('releaseTargets', item.id);
}

// 질문 속 릴리스 링크 (GitHub, Unity) 의 본문을 받아, 질문 뒤에 붙여 모델에게만 보낼 글 하나로 모은다.
import { fetchReleaseNotes } from './github-release.js';
import { fetchUnityNotes } from './unity-release.js';

// { note: 링크가 없으면 '', sources: 출처 목록에 더할 [{ url, title, retrievedAt }] }
export async function fetchLinkedReleases(text) {
  const results = await Promise.all([fetchReleaseNotes(text), fetchUnityNotes(text)]);
  return { note: results.map((r) => r.note).join(''), sources: results.flatMap((r) => r.sources) };
}

// 원격에는 있는데 이 기기에 항목이 하나도 없는 동기화 파일 찾기.
// 마지막으로 맞춘 sha 가 원격과 같아도 이런 파일은 다시 받아야 한다. 새 컬렉션을 모르는 옛 버전 앱은 파일을 받아 내용을 버리고
// sha 만 적어 둔다. 그 기기가 새 버전이 되면 이미 받은 파일로 보여 끝까지 받지 않았다 (2026-12-09, PC 에 단어가 0개로 보임).
import { COLLECTIONS } from './store.js';

// localFiles 는 partitionData 의 결과다. 삭제한 항목도 삭제 표시로 파일에 남으므로, 파일이 없으면 받은 적이 없는 것이다.
// 이 버전이 모르는 컬렉션의 파일은 받아도 버리게 되므로 뺀다.
export function missingPaths(remotePaths, localFiles, folder) {
  return [...remotePaths].filter((path) => {
    const collection = path.slice(folder.length + 1).split('/')[0].replace(/\.json$/, '');
    return COLLECTIONS.includes(collection) && !localFiles.has(path);
  });
}

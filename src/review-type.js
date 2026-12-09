// 복습 문제의 형식: 그 개념을 마지막으로 푼 문제와 같은 형식 (객관식, 단답형 등) 으로 낸다.
// 복습 항목에는 형식을 따로 두지 않고 lastRecordId, 없으면 sourceRecordId 의 기록에서 읽는다. 두 기록이 모두 지워졌으면 'auto' 다.
import { get } from './store.js';

export function reviewTypeOf(item) {
  for (const id of [item.lastRecordId, item.sourceRecordId]) {
    const type = id && get('records', id)?.question?.type;
    if (type) return type;
  }
  return 'auto';
}

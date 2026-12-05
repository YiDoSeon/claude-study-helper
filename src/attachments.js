// 질문에 붙인 파일 (사진·PDF·글 파일): 저장소의 attachments 컬렉션에 두는 항목, 질문 기록에 남기는 짧은 참조, API 에 보낼 블록.
// 항목: { id, at, name, kind: 'image' | 'pdf' | 'text', mediaType, size (바이트), data (사진·PDF 는 base64, 글 파일은 글) }.
// 질문 기록 (chats.history[], records.tutor[]) 에는 { id, name, kind, size } 참조만 남기고, 내용은 attachments 에서 찾는다.
import { get, put } from './store.js';

export const COLLECTION = 'attachments';
export const MAX_FILES = 5; // 질문 하나에 붙일 수 있는 파일 수

// 질문 기록에 남기는 참조.
export const refOf = (file) => ({ id: file.id, name: file.name, kind: file.kind, size: file.size });

// 참조나 항목으로 내용이 있는 항목을 찾는다. 이 기기에 없으면 null.
export function resolveFile(file) {
  if (file?.data != null) return file;
  return (file?.id && get(COLLECTION, file.id)) || null;
}

// 받은 답과 함께 질문을 저장할 때 파일도 저장한다. 돌려주는 값은 질문 기록에 남길 참조들.
export function storeFiles(files) {
  return files.map((f) => refOf(put(COLLECTION, f)));
}

// 파일 하나를 API 블록 하나로. 이 기기에 없는 파일은 없다는 글로 대신한다.
function blockOf(file) {
  const full = resolveFile(file);
  if (!full) return { type: 'text', text: `(첨부 파일 「${file.name}」 은 이 기기에 없어 함께 보내지 못했다.)` };
  if (full.kind === 'image') return { type: 'image', source: { type: 'base64', media_type: full.mediaType, data: full.data } };
  if (full.kind === 'pdf') return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: full.data }, title: full.name };
  return { type: 'document', source: { type: 'text', media_type: 'text/plain', data: full.data }, title: full.name };
}

// 사용자 차례의 content. 파일이 없으면 글 그대로, 있으면 파일 블록들 뒤에 글 블록을 둔다.
export function userContent(text, files) {
  if (!files?.length) return text;
  return [...files.map(blockOf), { type: 'text', text }];
}

// 파일 크기를 사람이 읽는 꼴로.
export function sizeLabel(bytes) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

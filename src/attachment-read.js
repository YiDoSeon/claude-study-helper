// 고른 파일 (File) 을 첨부 항목 (attachments.js) 으로 읽는다. 종류를 가리고, 크기를 재고, 큰 사진은 줄인다.
import { newId } from './store.js';
import { sizeLabel } from './attachments.js';

// 파일 고르기 칸의 accept.
export const ACCEPT = 'image/jpeg,image/png,image/gif,image/webp,application/pdf,.pdf,text/*,.txt,.md,.csv,.tsv,.json,.log';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|log|xml|html?|ya?ml|js|ts|py|cs|java|c|cpp|h|sql)$/i;

const IMAGE_SIDE = 1568; // 이보다 긴 변은 줄인다. 모델이 더 크게 보지 않으므로 줄여도 덜 보이지 않는다.
const IMAGE_SHRINK_OVER = 1.5 * 1024 * 1024; // 변이 작아도 이보다 크면 JPEG 로 다시 저장한다
const LIMITS = {
  image: 3.5 * 1024 * 1024, // 줄인 뒤 크기. API 는 사진 하나에 base64 5MB 까지 받는다.
  pdf: 10 * 1024 * 1024,
  text: 300 * 1024,
};
const KIND_NAMES = { image: '사진', pdf: 'PDF', text: '글 파일' };

// 파일 종류: 'image' | 'pdf' | 'text' | null (받지 않는 파일).
export function kindOf(file) {
  const type = (file.type || '').toLowerCase();
  if (IMAGE_TYPES.includes(type)) return 'image';
  if (type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (type.startsWith('text/') || type === 'application/json' || TEXT_EXT.test(file.name)) return 'text';
  return null;
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// 긴 변이 IMAGE_SIDE 를 넘거나 파일이 크면 줄여 JPEG Blob 으로. 줄일 수 없는 환경이거나 줄일 필요가 없으면 null.
async function shrinkImage(file) {
  if (typeof createImageBitmap !== 'function') return null;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const side = Math.max(bitmap.width, bitmap.height);
  if (side <= IMAGE_SIDE && file.size <= IMAGE_SHRINK_OVER) return null;
  const scale = Math.min(1, IMAGE_SIDE / side);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // 투명한 곳이 검게 되지 않게 흰 바탕을 먼저 칠한다.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob((blob) => done(blob), 'image/jpeg', 0.88));
}

// 돌려주는 값: { file: 첨부 항목 } 또는 { error: 받지 못한 이유 }.
export async function readAttachment(file) {
  const kind = kindOf(file);
  if (!kind) return { error: `「${file.name}」: 사진·PDF·글 파일만 붙일 수 있어요.` };
  const base = { id: newId(), at: Date.now(), name: file.name || KIND_NAMES[kind], kind };
  if (kind === 'text') {
    if (file.size > LIMITS.text) return { error: `「${file.name}」: 글 파일은 ${sizeLabel(LIMITS.text)} 까지예요.` };
    return { file: { ...base, mediaType: 'text/plain', size: file.size, data: await file.text() } };
  }
  if (kind === 'pdf') {
    if (file.size > LIMITS.pdf) return { error: `「${file.name}」: PDF 는 ${sizeLabel(LIMITS.pdf)} 까지예요.` };
    return { file: { ...base, mediaType: 'application/pdf', size: file.size, data: toBase64(await file.arrayBuffer()) } };
  }
  const shrunk = await shrinkImage(file);
  const blob = shrunk ?? file;
  if (blob.size > LIMITS.image) return { error: `「${file.name}」: 사진이 너무 커요 (${sizeLabel(LIMITS.image)} 까지).` };
  const mediaType = shrunk ? 'image/jpeg' : file.type.toLowerCase();
  return { file: { ...base, mediaType, size: blob.size, data: toBase64(await blob.arrayBuffer()) } };
}

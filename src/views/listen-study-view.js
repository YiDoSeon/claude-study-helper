// 학습 기록 탭의 「듣기 문장」 (kind listening) 줄 요약과 펼친 결과: 문장마다 🔊, 뜻, 일본어는 히라가나 읽기. 모델이 쓴 글은 글 노드로만 넣는다.
import { h } from '../dom.js';
import { canSpeak, speakButton } from '../speech.js';

export const listeningSummary = (study) => (study.result?.sentences ?? []).map((s) => s.sentence).join(' / ');

export function renderListeningResult(study) {
  const lang = study.lang;
  return h(
    'ul',
    { class: 'study-result listen-sentences' },
    ...(study.result?.sentences ?? []).map((s) =>
      h(
        'li',
        {},
        h('span', { lang }, s.sentence),
        canSpeak() ? speakButton(s.sentence, lang) : '',
        s.kana ? h('div', { class: 'muted small', lang }, s.kana) : '',
        h('div', { class: 'muted small' }, s.meaning),
      ),
    ),
  );
}

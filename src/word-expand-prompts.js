// 낱말 넓히기 요청: 낱말 카드 하나를 보내고 활용형, 파생어, 비슷한 말, 반대말, 자주 같이 쓰는 말, 같은 한자 낱말을 무리지어 받는다.
import { z } from 'zod';
import { callJson, FormatError } from './api.js';
import { LANGUAGE_NAMES, fieldRules } from './word-prompts.js';

// 무리 이름. 국어는 활용형이 없다. 모델이 이 밖의 이름을 써도 앱은 그대로 보인다.
export const EXPAND_KINDS = ['활용형', '파생어', '비슷한 말', '반대말', '자주 같이 쓰는 말', '같은 한자 낱말'];
const KO_KINDS = EXPAND_KINDS.filter((k) => k !== '활용형');

const ExpandSchema = z.object({
  groups: z.array(
    z.object({
      kind: z.string(),
      items: z.array(z.object({ word: z.string(), reading: z.string(), meaning: z.string(), note: z.string() })),
    }),
  ),
});

// 받기와 같은 reading 규칙 한 줄.
const readingRule = (lang) => fieldRules(lang).split('\n').find((l) => l.startsWith('- reading')) ?? '- reading: 빈 문자열.';

const systemPrompt = (lang) => {
  const name = LANGUAGE_NAMES[lang];
  const kinds = lang === 'ko' ? KO_KINDS : EXPAND_KINDS;
  return `너는 ${name} 어휘 선생님이다. 학습자는 한국어를 쓰는 성인이다. 받은 낱말 카드 하나를 보고, 학습자가 어휘를 넓힐 수 있게 관련 낱말을 무리지어 알려 준다.

- 무리 (kind) 는 「${kinds.join('」, 「')}」 중에서 이 낱말에 맞는 것만 고른다. 맞는 것이 없는 무리는 만들지 않는다.
- 무리마다 낱말 2~5개를 쓴다. 받은 낱말 자신은 넣지 않는다.
${lang === 'ko' ? '' : '- 활용형 무리는 활용된 꼴 그대로 쓰고, 나머지 무리는 사전에 실리는 기본형으로 쓴다.\n'}- word: ${name} 낱말이다.
${readingRule(lang)}
- meaning: 한국어 뜻이다. 짧게 쓴다.
- note: 한국어 한 줄이다. 비슷한 말이면 받은 낱말과의 뉘앙스 차이, 자주 같이 쓰는 말이면 쓰임을 쓴다. 그 밖의 무리는 짧은 설명이나 빈 문자열이다.`;
};

const card = (w) => ({ word: w.word, reading: w.reading ?? '', meaning: w.meaning ?? '', example: w.example ?? '' });

// word 는 낱말 항목, choice 는 { model, effort } 다 (chat-choice.js).
// 돌려주는 값: groups 배열 [{ kind, items: [{ word, reading, meaning, note }] }]. 낱말이 빈 줄과 줄이 없는 무리는 뺀다. 무리가 하나도 없으면 FormatError.
export async function expandWord({ lang, word, choice }) {
  const user = `<card>\n${JSON.stringify(card(word))}\n</card>`;
  const { groups } = await callJson({ system: systemPrompt(lang), user, schema: ExpandSchema, effort: 'medium', choice });
  const out = groups
    .map((g) => ({
      kind: g.kind.trim(),
      items: g.items
        .map((it) => ({ word: it.word.trim(), reading: it.reading.trim(), meaning: it.meaning.trim(), note: it.note.trim() }))
        .filter((it) => it.word !== ''),
    }))
    .filter((g) => g.kind !== '' && g.items.length);
  if (!out.length) throw new FormatError();
  return out;
}

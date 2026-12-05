// 학습 기록 종류별 그리기 표: 종류마다 { summary(study) (줄 요약 글), result(study) (펼친 전체 결과 노드) }.
// 학습 기록 탭과 낱말 상세의 「이 낱말이 나온 기록」 이 같은 표를 쓴다. 새 종류는 여기에 한 줄 더한다. 모델이 쓴 글은 renderMarkdown 으로만 넣는다.
import { h } from '../dom.js';
import { renderMarkdown } from '../markdown.js';
import { renderContrastResult } from './word-contrast-view.js';
import { renderSentenceResult, sentenceSummary } from './word-sentences.js';
import { renderCorrectionResult, correctionSummary } from './word-correction.js';
import { renderExpandResult, expandSummary } from './word-expand.js';
import { renderClozeResult, clozeSummary } from '../word-cloze-quiz.js';
import { renderAnalysisResult, analysisSummary } from './word-analysis.js';
import { renderKanjiResult, kanjiSummary } from './word-kanji-view.js';
import { renderListeningResult, listeningSummary } from './listen-study-view.js';

// result.text 하나가 글인 기록 (기억 고리, 알 수 없는 종류).
const textRenderer = {
  summary: (study) => String(study.result?.text ?? ''),
  result(study) {
    const box = h('div', { class: 'md study-result' });
    renderMarkdown(box, study.result?.text ?? '');
    return box;
  },
};

export const STUDY_RENDERERS = {
  contrast: { summary: (study) => String(study.result?.tip ?? ''), result: renderContrastResult },
  mnemonic: textRenderer,
  sentences: { summary: sentenceSummary, result: renderSentenceResult },
  correction: { summary: correctionSummary, result: renderCorrectionResult },
  expand: { summary: expandSummary, result: renderExpandResult },
  cloze: { summary: clozeSummary, result: renderClozeResult },
  analysis: { summary: analysisSummary, result: renderAnalysisResult },
  kanji: { summary: kanjiSummary, result: renderKanjiResult },
  listening: { summary: listeningSummary, result: renderListeningResult },
};

const rendererOf = (study) => STUDY_RENDERERS[study.kind] ?? textRenderer;

export const studySummary = (study) => rendererOf(study).summary(study);
export const studyResult = (study) => rendererOf(study).result(study);

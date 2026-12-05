// 발음 듣기 속도: 느리게·보통·빠르게 중 고른 값을 기기마다 기억한다 (remember 'speechRate'). speech.js 의 speak 가 쓴다.
import { remember } from './dom.js';

export const RATES = [
  { value: 'slow', label: '느리게', rate: 0.7 },
  { value: 'normal', label: '보통', rate: 0.9 },
  { value: 'fast', label: '빠르게', rate: 1.1 },
];
export const SLOW_REPLAY_RATE = 0.55; // 「느리게 다시 듣기」 의 속도

export const speechRateValue = () => (RATES.some((r) => r.value === remember('speechRate')) ? remember('speechRate') : 'normal');
export const speechRate = () => RATES.find((r) => r.value === speechRateValue()).rate;
export const setSpeechRate = (value) => remember('speechRate', value);

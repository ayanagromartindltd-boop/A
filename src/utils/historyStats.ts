import { toLocaleDigits } from '../i18n/translations';
import type { Language } from '../types/market';

export interface HistoryPoint {
  index: number;
  dateLabel: string;
  fullDateLabel: string;
  price: number;
  delta: number;
  deltaPct: number;
  comparePrice?: number;
}

export type VolatilityLevel = 'low' | 'moderate' | 'high';

export interface HistoryStats {
  points: HistoryPoint[];
  min: number;
  max: number;
  avg: number;
  spread: number;
  stdDev: number;
  volatilityPct: number;
  volatilityLevel: VolatilityLevel;
  netChange: number;
  netChangePct: number;
  upMoves: number;
  downMoves: number;
  steadyMoves: number;
  largestSwing: number;
}

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BN_MONTHS = [
  'জানু',
  'ফেব',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

function formatShortDate(date: Date, lang: Language): string {
  const day = date.getDate();
  const month = lang === 'bn' ? BN_MONTHS[date.getMonth()] : EN_MONTHS[date.getMonth()];
  if (lang === 'bn') {
    return `${toLocaleDigits(String(day), 'bn')} ${month}`;
  }
  return `${month} ${day}`;
}

export function buildHistoryStats(
  values: number[],
  totalDays: 7 | 30,
  lang: Language,
  compareValues?: number[]
): HistoryStats {
  const safeValues = values.length > 0 ? values : [0];
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const count = safeValues.length;

  let upMoves = 0;
  let downMoves = 0;
  let steadyMoves = 0;
  let largestSwing = 0;

  const points: HistoryPoint[] = safeValues.map((price, idx) => {
    const daysAgo =
      count <= 1 ? 0 : Math.round(((count - 1 - idx) / (count - 1)) * (totalDays - 1));
    const date = new Date(today);
    date.setDate(today.getDate() - daysAgo);

    const prev = idx > 0 ? safeValues[idx - 1] : price;
    const delta = idx > 0 ? price - prev : 0;
    const deltaPct = idx > 0 && prev > 0 ? (delta / prev) * 100 : 0;

    if (idx > 0) {
      if (delta > 0) upMoves += 1;
      else if (delta < 0) downMoves += 1;
      else steadyMoves += 1;
      if (Math.abs(delta) > Math.abs(largestSwing)) {
        largestSwing = delta;
      }
    }

    const shortDate = formatShortDate(date, lang);
    const isLast = idx === count - 1;
    const dateLabel = isLast ? (lang === 'bn' ? 'আজ' : 'Today') : shortDate;
    const fullDateLabel = isLast
      ? `${lang === 'bn' ? 'আজ' : 'Today'} (${shortDate})`
      : shortDate;

    const comparePrice =
      compareValues && compareValues.length > 0
        ? compareValues[
            Math.min(
              compareValues.length - 1,
              Math.round((idx / Math.max(1, count - 1)) * (compareValues.length - 1))
            )
          ]
        : undefined;

    return {
      index: idx,
      dateLabel,
      fullDateLabel,
      price,
      delta,
      deltaPct,
      comparePrice,
    };
  });

  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const sum = safeValues.reduce((acc, v) => acc + v, 0);
  const avg = sum / count;
  const variance = safeValues.reduce((acc, v) => acc + (v - avg) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);
  const volatilityPct = avg > 0 ? (stdDev / avg) * 100 : 0;

  let volatilityLevel: VolatilityLevel = 'low';
  if (volatilityPct >= 6) volatilityLevel = 'high';
  else if (volatilityPct >= 2.5) volatilityLevel = 'moderate';

  const first = safeValues[0];
  const last = safeValues[count - 1];
  const netChange = last - first;
  const netChangePct = first > 0 ? (netChange / first) * 100 : 0;

  return {
    points,
    min,
    max,
    avg,
    spread: max - min,
    stdDev,
    volatilityPct,
    volatilityLevel,
    netChange,
    netChangePct,
    upMoves,
    downMoves,
    steadyMoves,
    largestSwing,
  };
}

export function getVolatilityLabel(level: VolatilityLevel, lang: Language): string {
  if (level === 'high') return lang === 'bn' ? 'বেশি অস্থির' : 'High';
  if (level === 'moderate') return lang === 'bn' ? 'মাঝারি' : 'Moderate';
  return lang === 'bn' ? 'স্থিতিশীল' : 'Low';
}

import { toLocaleDigits } from '../i18n/translations';
import type { Language, MarketRate, PriceDirection } from '../types/market';

export function formatTaka(
  value: number,
  options?: { decimals?: number; lang?: Language }
): string {
  const decimals = options?.decimals ?? 0;
  const lang = options?.lang ?? 'en';
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
  return `৳${toLocaleDigits(formatted, lang)}`;
}

export function formatNumber(value: number, lang: Language = 'en', decimals = 0): string {
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
  return toLocaleDigits(formatted, lang);
}

export function getPriceDelta(rate: Pick<MarketRate, 'price' | 'previousPrice'>): {
  diff: number;
  percent: number;
  direction: PriceDirection;
} {
  const diff = rate.price - rate.previousPrice;
  const percent = rate.previousPrice > 0 ? (diff / rate.previousPrice) * 100 : 0;
  if (diff < 0) return { diff, percent, direction: 'down' };
  if (diff > 0) return { diff, percent, direction: 'up' };
  return { diff: 0, percent: 0, direction: 'steady' };
}

export function formatSignedTaka(diff: number, lang: Language = 'en'): string {
  if (diff === 0) return toLocaleDigits('৳0', lang);
  const sign = diff > 0 ? '+' : '−';
  const num = Math.abs(diff).toLocaleString('en-IN');
  return `${sign}৳${toLocaleDigits(num, lang)}`;
}

export function getTrendLabel(direction: PriceDirection, lang: Language = 'en'): string {
  if (direction === 'down') return lang === 'bn' ? 'কমেছে' : 'Down';
  if (direction === 'up') return lang === 'bn' ? 'বেড়েছে' : 'Up';
  return lang === 'bn' ? 'স্থিতিশীল' : 'Steady';
}

export function formatQuantityLabel(
  unitShort: string,
  multiplier: number,
  lang: Language = 'en'
): string {
  if (multiplier === 1) return `${toLocaleDigits('1', lang)} ${unitShort}`;
  if (multiplier === 0.5) return `${lang === 'bn' ? '০.৫' : '½'} ${unitShort}`;
  if (multiplier === 0.25) return `${lang === 'bn' ? '০.২৫' : '¼'} ${unitShort}`;
  return `${toLocaleDigits(String(multiplier), lang)} ${unitShort}`;
}

export function getCheapestMarket(rate: MarketRate) {
  return rate.marketPrices.reduce(
    (best, curr) => (curr.price < best.price ? curr : best),
    rate.marketPrices[0]
  );
}

export function formatRelativeTime(timestampMs: number, lang: Language = 'en'): string {
  const diffMs = Math.max(0, Date.now() - timestampMs);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return lang === 'bn' ? 'এইমাত্র' : 'Just now';
  if (mins < 60) {
    return lang === 'bn'
      ? `${toLocaleDigits(String(mins), 'bn')} মিনিট আগে`
      : `${mins}m ago`;
  }
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) {
    return lang === 'bn'
      ? `${toLocaleDigits(String(hrs), 'bn')} ঘণ্টা আগে`
      : `${hrs}h ago`;
  }
  const days = Math.floor(hrs / 24);
  return lang === 'bn'
    ? `${toLocaleDigits(String(days), 'bn')} দিন আগে`
    : `${days}d ago`;
}

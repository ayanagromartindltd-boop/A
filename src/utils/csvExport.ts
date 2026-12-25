import { getCityById } from '../data/cities';
import type { CityId, Language, MarketRate } from '../types/market';
import { getCheapestMarket, getPriceDelta } from './format';
import { buildHistoryStats } from './historyStats';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Neutralize spreadsheet formula injection on string cells starting with risky prefixes
  const safe =
    typeof value === 'string' && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function slugifyPart(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface ExportMarketRatesOptions {
  cityId: CityId;
  lang: Language;
  categoryFilter?: string;
  filtered?: boolean;
}

export function buildMarketRatesCsv(
  rates: MarketRate[],
  cityId: CityId,
  lang: Language
): string {
  const city = getCityById(cityId);
  const cityLabel = lang === 'bn' ? city.banglaName : city.name;

  const headers =
    lang === 'bn'
      ? [
          'পণ্য (English)',
          'বাংলা নাম',
          'ধরন/গ্রেড',
          'ক্যাটাগরি',
          'উৎস',
          'একক',
          'শহর',
          'বর্তমান দর (৳)',
          'আগের দর (৳)',
          'পরিবর্তন (৳)',
          'পরিবর্তন (%)',
          'প্রবণতা',
          'সর্বনিম্ন দর (৳)',
          'সর্বোচ্চ দর (৳)',
          'সবচেয়ে সাশ্রয়ী বাজার',
          '৩০ দিনের সর্বনিম্ন (৳)',
          '৩০ দিনের সর্বোচ্চ (৳)',
          '৩০ দিনের গড় (৳)',
          '৩০ দিনের অস্থিরতা (%)',
          'তথ্যের উৎস',
          'লাইভ রিপোর্ট সংখ্যা',
        ]
      : [
          'Product',
          'Bangla Name',
          'Variety',
          'Category',
          'Origin',
          'Unit',
          'City',
          'Current Price (BDT)',
          'Previous Price (BDT)',
          'Change (BDT)',
          'Change (%)',
          'Trend',
          'Lowest Price (BDT)',
          'Highest Price (BDT)',
          'Cheapest Market',
          '30-Day Low (BDT)',
          '30-Day High (BDT)',
          '30-Day Avg (BDT)',
          '30-Day Volatility (%)',
          'Data Source',
          'Live Reports',
        ];

  const rows = rates.map((rate) => {
    const { diff, percent, direction } = getPriceDelta(rate);
    const cheapest = getCheapestMarket(rate);
    const stats30d = buildHistoryStats(rate.history30d, 30, lang);

    const trendLabel =
      direction === 'down'
        ? lang === 'bn'
          ? 'কমেছে'
          : 'Down'
        : direction === 'up'
          ? lang === 'bn'
            ? 'বেড়েছে'
            : 'Up'
          : lang === 'bn'
            ? 'স্থিতিশীল'
            : 'Steady';

    const originLabel =
      rate.origin === 'imported'
        ? lang === 'bn'
          ? 'আমদানিকৃত'
          : 'Imported'
        : lang === 'bn'
          ? 'দেশি'
          : 'Local';

    const liveCount = rate.liveReportCount ?? 0;
    const sourceLabel =
      liveCount > 0
        ? lang === 'bn'
          ? 'লাইভ রিপোর্ট'
          : 'Live report'
        : lang === 'bn'
          ? 'রেফারেন্স দর'
          : 'Reference rate';

    return [
      rate.product,
      rate.banglaName,
      lang === 'bn' ? rate.varietyBn : rate.variety,
      rate.category,
      originLabel,
      lang === 'bn' ? rate.unitBn : rate.unit,
      cityLabel,
      rate.price,
      rate.previousPrice,
      diff,
      Number(percent.toFixed(1)),
      trendLabel,
      rate.minPrice,
      rate.maxPrice,
      lang === 'bn' ? cheapest.marketBanglaName : cheapest.marketName,
      stats30d.min,
      stats30d.max,
      Math.round(stats30d.avg),
      Number(stats30d.volatilityPct.toFixed(1)),
      sourceLabel,
      liveCount,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  // Prefix UTF-8 BOM so Bangla text opens accurately in Excel and Google Sheets
  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export function downloadMarketRatesCsv(
  rates: MarketRate[],
  options: ExportMarketRatesOptions
): string {
  const { cityId, lang, categoryFilter, filtered } = options;
  const csv = buildMarketRatesCsv(rates, cityId, lang);

  const now = new Date();
  const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const categorySlug =
    categoryFilter && categoryFilter !== 'All' ? slugifyPart(categoryFilter) : '';
  const suffix = categorySlug || (filtered ? 'filtered' : 'all');
  const filename = `market-rates-${cityId}-${suffix}-${dateStamp}.csv`;

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}

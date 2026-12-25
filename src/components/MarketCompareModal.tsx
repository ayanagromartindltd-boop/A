import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  MapPin,
  X,
} from 'lucide-react';
import { BANGLADESH_CITIES, getCityById } from '../data/cities';
import { buildRatesForCity } from '../data/marketRates';
import { CATEGORY_LABELS, TRANSLATIONS, toLocaleDigits } from '../i18n/translations';
import type {
  CatalogProductOverride,
  CityId,
  DailyPriceHistoryPoint,
  Language,
  MarketRate,
  PriceReport,
  PublishedPriceSheet,
  RateSnapshot,
} from '../types/market';
import { formatSignedTaka, formatTaka, getCheapestMarket } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface MarketCompareModalProps {
  open: boolean;
  initialProductId: string;
  activeCityId: CityId;
  lang: Language;
  reports: PriceReport[];
  pinnedMarketIds?: string[];
  rateSnapshot: RateSnapshot | null;
  publishedSheet?: PublishedPriceSheet | null;
  catalogOverrides?: CatalogProductOverride[] | null;
  publishedHistory?: DailyPriceHistoryPoint[] | null;
  onClose: () => void;
  onToast: (message: string) => void;
}

interface CityComparisonRow {
  cityId: CityId;
  cityName: string;
  cityBanglaName: string;
  rate: MarketRate;
  cheapestMarketName: string;
  cheapestMarketBanglaName: string;
  cheapestPrice: number;
  cheapestIsLive: boolean;
  avgPrice: number;
  diffVsDhaka: number;
  pctVsDhaka: number;
}

const REGIONAL_CITIES = BANGLADESH_CITIES.filter((c) => c.id !== 'dhaka');

export function MarketCompareModal({
  open,
  initialProductId,
  activeCityId,
  lang,
  reports,
  pinnedMarketIds = [],
  rateSnapshot,
  publishedSheet = null,
  catalogOverrides = null,
  publishedHistory = null,
  onClose,
  onToast,
}: MarketCompareModalProps) {
  const t = TRANSLATIONS[lang];
  const [productId, setProductId] = useState(initialProductId);
  const [compareCityId, setCompareCityId] = useState<CityId>(
    activeCityId !== 'dhaka' ? activeCityId : 'chattogram'
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setProductId(initialProductId);
      setCompareCityId(activeCityId !== 'dhaka' ? activeCityId : 'chattogram');
      setCopied(false);
    }
  }, [open, initialProductId, activeCityId]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const dhakaCatalog = useMemo(
    () => buildRatesForCity('dhaka', reports, rateSnapshot, publishedSheet, catalogOverrides, publishedHistory),
    [reports, rateSnapshot, publishedSheet, catalogOverrides, publishedHistory]
  );

  const allCityRows = useMemo<CityComparisonRow[]>(() => {
    const dhakaRate =
      dhakaCatalog.find((item) => item.id === productId) ?? dhakaCatalog[0];
    const dhakaCheapest = getCheapestMarket(dhakaRate);

    return BANGLADESH_CITIES.map((city) => {
      const rates =
        city.id === 'dhaka'
          ? dhakaCatalog
          : buildRatesForCity(city.id, reports, rateSnapshot, publishedSheet, catalogOverrides, publishedHistory);
      const rate = rates.find((item) => item.id === dhakaRate.id) ?? dhakaRate;
      const cheapest = getCheapestMarket(rate);
      const diffVsDhaka = cheapest.price - dhakaCheapest.price;
      const pctVsDhaka =
        dhakaCheapest.price > 0 ? (diffVsDhaka / dhakaCheapest.price) * 100 : 0;

      return {
        cityId: city.id,
        cityName: city.name,
        cityBanglaName: city.banglaName,
        rate,
        cheapestMarketName: cheapest.marketName,
        cheapestMarketBanglaName: cheapest.marketBanglaName,
        cheapestPrice: cheapest.price,
        cheapestIsLive: Boolean(cheapest.isLive),
        avgPrice: rate.price,
        diffVsDhaka,
        pctVsDhaka,
      };
    });
  }, [dhakaCatalog, productId, reports, rateSnapshot, publishedSheet, catalogOverrides, publishedHistory]);

  if (!open || allCityRows.length === 0) return null;

  const dhakaRow = allCityRows.find((r) => r.cityId === 'dhaka') ?? allCityRows[0];
  const regionalRow =
    allCityRows.find((r) => r.cityId === compareCityId) ?? allCityRows[1] ?? dhakaRow;
  const activeRate = dhakaRow.rate;
  const regionalCityInfo = getCityById(regionalRow.cityId);

  const sortedByCheapest = [...allCityRows].sort(
    (a, b) => a.cheapestPrice - b.cheapestPrice
  );
  const lowestOverall = sortedByCheapest[0];
  const highestOverall = sortedByCheapest[sortedByCheapest.length - 1];
  const maxSavings = Math.max(0, highestOverall.cheapestPrice - lowestOverall.cheapestPrice);
  const span = maxSavings || 1;

  const dhakaSortedMarkets = [...dhakaRow.rate.marketPrices].sort((a, b) => {
    const aPinned = pinnedMarketIds.includes(a.marketId) ? 1 : 0;
    const bPinned = pinnedMarketIds.includes(b.marketId) ? 1 : 0;
    if (bPinned !== aPinned) return bPinned - aPinned;
    return a.price - b.price;
  });
  const regionalSortedMarkets = [...regionalRow.rate.marketPrices].sort((a, b) => {
    const aPinned = pinnedMarketIds.includes(a.marketId) ? 1 : 0;
    const bPinned = pinnedMarketIds.includes(b.marketId) ? 1 : 0;
    if (bPinned !== aPinned) return bPinned - aPinned;
    return a.price - b.price;
  });

  const primaryTitle = lang === 'bn' ? activeRate.banglaName : activeRate.product;
  const unitLabel = lang === 'bn' ? activeRate.unitBn : activeRate.unit;

  const diff = regionalRow.diffVsDhaka;
  const TrendIcon = diff < 0 ? ArrowDownRight : diff > 0 ? ArrowUpRight : ArrowRight;
  const diffColor = diff < 0 ? 'text-down' : diff > 0 ? 'text-up' : 'text-ink-muted';

  const handleCopyComparison = async () => {
    const lines = sortedByCheapest.map((row) => {
      const cName = lang === 'bn' ? row.cityBanglaName : row.cityName;
      const mName = lang === 'bn' ? row.cheapestMarketBanglaName : row.cheapestMarketName;
      const diffText =
        row.cityId === 'dhaka'
          ? lang === 'bn'
            ? '(মূল)'
            : '(baseline)'
          : `(${formatSignedTaka(row.diffVsDhaka, lang)})`;
      return `${cName} — ${mName}: ${formatTaka(row.cheapestPrice, { lang })} ${diffText}`;
    });
    const text = `${primaryTitle} (${unitLabel})\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onToast(
        lang === 'bn'
          ? `${primaryTitle}-এর বাজার তুলনা কপি হয়েছে।`
          : `Copied ${primaryTitle} city comparison.`
      );
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast(t.errorPrefix);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
    >
      <button
        type="button"
        aria-label={t.close}
        onClick={onClose}
        className="animate-fade-in absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      <div className="animate-sheet-in relative z-10 flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-2xl">
        {/* Modal Header */}
        <div className="flex flex-col gap-3 border-b border-line bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <CategoryIcon category={activeRate.category} className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'bn'
                    ? 'ঢাকা ও আঞ্চলিক পাইকারি বাজার তুলনা'
                    : 'Dhaka vs Regional Wholesale Comparison'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{CATEGORY_LABELS[activeRate.category][lang]}</span>
                {activeRate.origin === 'imported' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-ink">{t.importedLabel}</span>
                  </>
                )}
              </p>
              <h2
                id="compare-modal-title"
                className="truncate font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl"
              >
                {primaryTitle}{' '}
                <span className="font-sans text-sm font-normal text-ink-muted">
                  ({unitLabel})
                </span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="compare-product-select" className="sr-only">
              {lang === 'bn' ? 'পণ্য নির্বাচন করুন' : 'Select product to compare'}
            </label>
            <select
              id="compare-product-select"
              value={activeRate.id}
              onChange={(e) => setProductId(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface-subtle/60 px-3 text-xs font-medium text-ink focus:border-accent focus:outline-none sm:flex-none"
            >
              {dhakaCatalog.map((item) => (
                <option key={item.id} value={item.id}>
                  {lang === 'bn' ? item.banglaName : item.product}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface-subtle/50 p-3.5">
              <p className="text-xs text-ink-muted">
                {lang === 'bn' ? 'সর্বনিম্ন পাইকারি দর' : 'Lowest across 8 regions'}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-down">
                {formatTaka(lowestOverall.cheapestPrice, { lang })}
              </p>
              <p className="mt-0.5 truncate text-xs text-ink-muted">
                {lang === 'bn'
                  ? `${lowestOverall.cheapestMarketBanglaName} · ${lowestOverall.cityBanglaName}`
                  : `${lowestOverall.cheapestMarketName} · ${lowestOverall.cityName}`}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-subtle/50 p-3.5">
              <p className="text-xs text-ink-muted">
                {lang === 'bn' ? 'ঢাকা বনাম নির্বাচিত শহর' : `${regionalRow.cityName} vs Dhaka`}
              </p>
              <p
                className={`mt-1 inline-flex items-center gap-1 font-mono text-xl font-semibold tabular-nums ${diffColor}`}
              >
                <TrendIcon className="h-4 w-4" aria-hidden="true" />
                {diff === 0
                  ? t.trendSteady
                  : `${formatSignedTaka(diff, lang)}`}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                {diff === 0
                  ? lang === 'bn'
                    ? 'সর্বনিম্ন দর সমান'
                    : 'Same lowest market rate'
                  : `${toLocaleDigits(Math.abs(regionalRow.pctVsDhaka).toFixed(1), lang)}% ${
                      diff < 0
                        ? lang === 'bn'
                          ? 'কম'
                          : 'lower'
                        : lang === 'bn'
                          ? 'বেশি'
                          : 'higher'
                    }`}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-subtle/50 p-3.5">
              <p className="text-xs text-ink-muted">
                {lang === 'bn' ? 'সর্বোচ্চ সম্ভাব্য সাশ্রয়' : 'Max spread across regions'}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
                {formatTaka(maxSavings, { lang })}
              </p>
              <p className="mt-0.5 truncate text-xs text-ink-muted">
                {lang === 'bn'
                  ? `সর্বোচ্চ: ${highestOverall.cityBanglaName} (${formatTaka(highestOverall.cheapestPrice, { lang })})`
                  : `Highest: ${highestOverall.cityName} (${formatTaka(highestOverall.cheapestPrice, { lang })})`}
              </p>
            </div>
          </div>

          {/* Side-by-Side Comparison Panels */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Left Column: Dhaka Reference Markets */}
            <section className="flex flex-col rounded-2xl border border-line bg-canvas/50 p-4">
              <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
                <div>
                  <h3 className="flex items-center gap-1.5 font-display text-base font-semibold text-ink">
                    <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>{lang === 'bn' ? 'ঢাকা' : 'Dhaka'}</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {lang === 'bn' ? 'মূল পাইকারি রেফারেন্স' : 'Primary wholesale reference'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-lg font-semibold tabular-nums text-ink">
                    {formatTaka(dhakaRow.cheapestPrice, { lang })}
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    {lang === 'bn' ? 'সর্বনিম্ন' : 'lowest'}
                  </p>
                </div>
              </div>

              <ul className="mt-2 divide-y divide-line">
                {dhakaSortedMarkets.map((entry) => {
                  const isLowest = entry.price === dhakaRow.cheapestPrice;
                  const isPinned = pinnedMarketIds.includes(entry.marketId);
                  return (
                  <li
                    key={entry.marketId}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p
                        className={`truncate ${
                          isLowest || isPinned ? 'font-semibold text-ink' : 'text-ink-muted'
                        }`}
                      >
                        {lang === 'bn' ? entry.marketBanglaName : entry.marketName}
                        {isPinned && (
                          <span className="ml-1.5 font-medium text-accent">
                            · {lang === 'bn' ? 'পিন করা' : 'Pinned'}
                          </span>
                        )}
                        {isLowest && (
                          <span className="ml-1.5 font-medium text-down">
                            · {t.lowest}
                          </span>
                        )}
                        {entry.isLive && (
                          <span className="ml-1.5 inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent align-middle">
                            <span className="relative inline-flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
                              <span className="animate-live-ring absolute inline-flex h-full w-full rounded-full bg-accent" />
                              <span className="animate-live-pulse relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                            </span>
                            <span>{t.live}</span>
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-ink-muted">{entry.area}</p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-ink">
                      {formatTaka(entry.price, { lang })}
                    </span>
                  </li>
                  );
                })}
              </ul>
            </section>

            {/* Right Column: Selectable Regional City */}
            <section className="flex flex-col rounded-2xl border border-line bg-canvas/50 p-4">
              <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
                <div className="min-w-0 flex-1">
                  <label htmlFor="compare-city-select" className="sr-only">
                    {lang === 'bn' ? 'আঞ্চলিক শহর নির্বাচন করুন' : 'Select regional city'}
                  </label>
                  <select
                    id="compare-city-select"
                    value={compareCityId}
                    onChange={(e) => setCompareCityId(e.target.value as CityId)}
                    className="h-9 rounded-lg border border-line bg-surface px-2.5 font-display text-sm font-semibold text-ink focus:border-accent focus:outline-none"
                  >
                    {REGIONAL_CITIES.map((city) => (
                      <option key={city.id} value={city.id}>
                        {lang === 'bn' ? city.banglaName : city.name}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-ink-muted">
                    {lang === 'bn'
                      ? `${regionalCityInfo.banglaName}-এর আঞ্চলিক বাজার`
                      : `Regional markets in ${regionalCityInfo.name}`}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-lg font-semibold tabular-nums text-ink">
                    {formatTaka(regionalRow.cheapestPrice, { lang })}
                  </p>
                  <p className={`text-[11px] font-medium tabular-nums ${diffColor}`}>
                    {diff === 0
                      ? lang === 'bn'
                        ? 'ঢাকার সমান'
                        : 'same as Dhaka'
                      : `${formatSignedTaka(diff, lang)} vs Dhaka`}
                  </p>
                </div>
              </div>

              <ul className="mt-2 divide-y divide-line">
                {regionalSortedMarkets.map((entry) => {
                  const isLowest = entry.price === regionalRow.cheapestPrice;
                  const isPinned = pinnedMarketIds.includes(entry.marketId);
                  const deltaFromDhaka = entry.price - dhakaRow.cheapestPrice;
                  const deltaClass =
                    deltaFromDhaka < 0
                      ? 'text-down'
                      : deltaFromDhaka > 0
                        ? 'text-up'
                        : 'text-ink-muted';
                  return (
                    <li
                      key={entry.marketId}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p
                          className={`truncate ${
                            isLowest || isPinned ? 'font-semibold text-ink' : 'text-ink-muted'
                          }`}
                        >
                          {lang === 'bn' ? entry.marketBanglaName : entry.marketName}
                          {isPinned && (
                            <span className="ml-1.5 font-medium text-accent">
                              · {lang === 'bn' ? 'পিন করা' : 'Pinned'}
                            </span>
                          )}
                          {isLowest && (
                            <span className="ml-1.5 font-medium text-down">
                              · {t.lowest}
                            </span>
                          )}
                          {entry.isLive && (
                            <span className="ml-1.5 inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent align-middle">
                              <span className="relative inline-flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
                                <span className="animate-live-ring absolute inline-flex h-full w-full rounded-full bg-accent" />
                                <span className="animate-live-pulse relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                              </span>
                              <span>{t.live}</span>
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-ink-muted">{entry.area}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono text-sm font-semibold tabular-nums text-ink">
                          {formatTaka(entry.price, { lang })}
                        </p>
                        <p className={`text-[11px] tabular-nums ${deltaClass}`}>
                          {deltaFromDhaka === 0
                            ? '0'
                            : formatSignedTaka(deltaFromDhaka, lang)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          {/* All 8 Cities Wholesale Overview */}
          <section className="space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">
                {lang === 'bn'
                  ? 'সব ৮টি শহরের সর্বনিম্ন পাইকারি দর'
                  : 'Lowest wholesale rate across all 8 regions'}
              </h3>
              <span className="text-xs text-ink-muted">
                {lang === 'bn'
                  ? 'পাশে তুলনা করতে যেকোনো শহর চাপুন'
                  : 'Tap any region to compare side-by-side'}
              </span>
            </div>

            <div className="space-y-2">
              {sortedByCheapest.map((row) => {
                const isDhaka = row.cityId === 'dhaka';
                const isSelectedRight = row.cityId === compareCityId;
                const barWidth =
                  maxSavings === 0
                    ? 65
                    : 36 + ((row.cheapestPrice - lowestOverall.cheapestPrice) / span) * 64;
                const cityLabel = lang === 'bn' ? row.cityBanglaName : row.cityName;
                const marketLabel =
                  lang === 'bn'
                    ? row.cheapestMarketBanglaName
                    : row.cheapestMarketName;

                return (
                  <button
                    key={row.cityId}
                    type="button"
                    disabled={isDhaka}
                    onClick={() => setCompareCityId(row.cityId)}
                    className={`block w-full space-y-1 rounded-xl border px-3 py-2 text-left transition-colors ${
                      isSelectedRight
                        ? 'border-accent/50 bg-accent-soft/45'
                        : isDhaka
                          ? 'border-line bg-surface-subtle/50 cursor-default'
                          : 'border-line bg-surface hover:bg-surface-subtle/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate">
                        <strong className="font-semibold text-ink">{cityLabel}</strong>
                        <span aria-hidden="true" className="mx-1.5 text-ink-muted">
                          ·
                        </span>
                        <span className="text-ink-muted">{marketLabel}</span>
                        {row.cheapestIsLive && (
                          <span className="ml-1.5 inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent align-middle">
                            <span className="relative inline-flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
                              <span className="animate-live-ring absolute inline-flex h-full w-full rounded-full bg-accent" />
                              <span className="animate-live-pulse relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                            </span>
                            <span>{t.live}</span>
                          </span>
                        )}
                        {isDhaka && (
                          <span className="ml-1.5 text-ink-muted">
                            · {lang === 'bn' ? 'রেফারেন্স' : 'reference'}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-ink">
                        {formatTaka(row.cheapestPrice, { lang })}
                        {!isDhaka && (
                          <span
                            className={`ml-1.5 font-sans text-[11px] font-medium ${
                              row.diffVsDhaka < 0
                                ? 'text-down'
                                : row.diffVsDhaka > 0
                                  ? 'text-up'
                                  : 'text-ink-muted'
                            }`}
                          >
                            {row.diffVsDhaka === 0
                              ? '±0'
                              : formatSignedTaka(row.diffVsDhaka, lang)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          row.cityId === lowestOverall.cityId
                            ? 'bg-accent'
                            : 'bg-ink-muted/35'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-5 py-3 pb-safe">
          <p className="text-xs text-ink-muted">
            {lang === 'bn'
              ? 'লাইভ রিপোর্ট থাকলে সেগুলো অগ্রাধিকার পায়।'
              : 'Live shopper reports override baseline rates when available.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyComparison()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{lang === 'bn' ? 'তুলনা কপি' : 'Copy comparison'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              {t.close}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

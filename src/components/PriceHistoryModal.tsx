import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  TrendingUp,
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
  PriceReport,
  PublishedPriceSheet,
  RateSnapshot,
} from '../types/market';
import { formatSignedTaka, formatTaka, getPriceDelta } from '../utils/format';
import {
  buildHistoryStats,
  getVolatilityLabel,
  type HistoryPoint,
} from '../utils/historyStats';
import { CategoryIcon } from './CategoryIcon';

interface PriceHistoryModalProps {
  open: boolean;
  initialProductId: string;
  activeCityId: CityId;
  lang: Language;
  reports: PriceReport[];
  rateSnapshot: RateSnapshot | null;
  publishedSheet?: PublishedPriceSheet | null;
  catalogOverrides?: CatalogProductOverride[] | null;
  publishedHistory?: DailyPriceHistoryPoint[] | null;
  onClose: () => void;
  onToast: (message: string) => void;
}

type ChartMode = 'trend' | 'swings';
type TimeWindow = '30d' | '7d';

interface ModalTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: HistoryPoint }>;
  lang: Language;
  cityName: string;
  compareCityName?: string;
  mode: ChartMode;
}

function HistoryTooltip({
  active,
  payload,
  lang,
  cityName,
  compareCityName,
  mode,
}: ModalTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="min-w-[168px] rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs shadow-lg">
      <p className="font-semibold text-ink">{point.fullDateLabel}</p>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-ink-muted">{cityName}</span>
          <span className="font-mono font-semibold text-ink">
            {formatTaka(point.price, { lang })}
          </span>
        </div>
        {compareCityName && typeof point.comparePrice === 'number' && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-ink-muted">{compareCityName}</span>
            <span className="font-mono font-semibold text-ink">
              {formatTaka(point.comparePrice, { lang })}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-4 border-t border-line pt-1">
          <span className="text-ink-muted">
            {mode === 'swings'
              ? lang === 'bn'
                ? 'পরিবর্তন'
                : 'Step swing'
              : lang === 'bn'
                ? 'ধাপের পরিবর্তন'
                : 'Change'}
          </span>
          <span
            className={`font-mono font-semibold ${
              point.delta < 0
                ? 'text-down'
                : point.delta > 0
                  ? 'text-up'
                  : 'text-ink-muted'
            }`}
          >
            {point.index === 0
              ? lang === 'bn'
                ? 'শুরু'
                : 'Start'
              : `${formatSignedTaka(point.delta, lang)} (${toLocaleDigits(
                  Math.abs(point.deltaPct).toFixed(1),
                  lang
                )}%)`}
          </span>
        </div>
      </div>
    </div>
  );
}

export function PriceHistoryModal({
  open,
  initialProductId,
  activeCityId,
  lang,
  reports,
  rateSnapshot,
  publishedSheet = null,
  catalogOverrides = null,
  publishedHistory = null,
  onClose,
  onToast,
}: PriceHistoryModalProps) {
  const t = TRANSLATIONS[lang];
  const [productId, setProductId] = useState(initialProductId);
  const [windowRange, setWindowRange] = useState<TimeWindow>('30d');
  const [chartMode, setChartMode] = useState<ChartMode>('trend');
  const [compareCityId, setCompareCityId] = useState<CityId | 'none'>('none');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setProductId(initialProductId);
      setWindowRange('30d');
      setChartMode('trend');
      setCompareCityId('none');
      setCopied(false);
    }
  }, [open, initialProductId]);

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

  const activeCity = getCityById(activeCityId);
  const cityCatalog = useMemo(
    () => buildRatesForCity(activeCityId, reports, rateSnapshot, publishedSheet, catalogOverrides, publishedHistory),
    [activeCityId, reports, rateSnapshot, publishedSheet, catalogOverrides, publishedHistory]
  );

  const compareCatalog = useMemo(() => {
    if (compareCityId === 'none' || compareCityId === activeCityId) return null;
    return buildRatesForCity(compareCityId, reports, rateSnapshot, publishedSheet, catalogOverrides, publishedHistory);
  }, [compareCityId, activeCityId, reports, rateSnapshot, publishedSheet, catalogOverrides, publishedHistory]);

  const activeRate = cityCatalog.find((r) => r.id === productId) ?? cityCatalog[0];
  const compareRate = compareCatalog?.find((r) => r.id === activeRate?.id) ?? null;

  const seriesValues = useMemo(() => {
    if (!activeRate) return [];
    return windowRange === '30d' ? activeRate.history30d : activeRate.history7d;
  }, [activeRate, windowRange]);

  const compareValues = useMemo(() => {
    if (!compareRate) return undefined;
    return windowRange === '30d' ? compareRate.history30d : compareRate.history7d;
  }, [compareRate, windowRange]);

  const stats = useMemo(
    () =>
      buildHistoryStats(
        seriesValues,
        windowRange === '30d' ? 30 : 7,
        lang,
        compareValues
      ),
    [seriesValues, compareValues, windowRange, lang]
  );

  if (!open || !activeRate) return null;

  const { direction } = getPriceDelta(activeRate);
  const primaryTitle = lang === 'bn' ? activeRate.banglaName : activeRate.product;
  const unitLabel = lang === 'bn' ? activeRate.unitBn : activeRate.unit;
  const cityLabel = lang === 'bn' ? activeCity.banglaName : activeCity.name;
  const compareCityInfo =
    compareCityId !== 'none' && compareCityId !== activeCityId
      ? getCityById(compareCityId)
      : null;
  const compareCityLabel = compareCityInfo
    ? lang === 'bn'
      ? compareCityInfo.banglaName
      : compareCityInfo.name
    : undefined;

  const allPriceValues = compareValues
    ? [...seriesValues, ...compareValues]
    : seriesValues;
  const combinedMin = Math.min(...allPriceValues);
  const combinedMax = Math.max(...allPriceValues);
  const combinedPad = Math.max(2, Math.ceil((combinedMax - combinedMin) * 0.2));
  const yMin = Math.max(0, Math.floor(combinedMin - combinedPad));
  const yMax = Math.ceil(combinedMax + combinedPad);

  const swingMax = Math.max(2, ...stats.points.map((p) => Math.abs(p.delta)));
  const swingPad = Math.max(1, Math.ceil(swingMax * 0.25));

  const mainStroke =
    direction === 'down'
      ? 'var(--trend-down)'
      : direction === 'up'
        ? 'var(--trend-up)'
        : 'var(--color-brand)';

  const volatilityLabel = getVolatilityLabel(stats.volatilityLevel, lang);
  const volatilityColor =
    stats.volatilityLevel === 'high'
      ? 'text-up'
      : stats.volatilityLevel === 'moderate'
        ? 'text-ink'
        : 'text-down';

  const netTrendColor =
    stats.netChange < 0
      ? 'text-down'
      : stats.netChange > 0
        ? 'text-up'
        : 'text-ink-muted';
  const NetIcon =
    stats.netChange < 0
      ? ArrowDownRight
      : stats.netChange > 0
        ? ArrowUpRight
        : ArrowRight;

  const handleCopySummary = async () => {
    const daysLabel = windowRange === '30d' ? '30-day' : '7-day';
    const text = `${primaryTitle} (${cityLabel}, ${daysLabel} trend)\nLow: ${formatTaka(
      stats.min,
      { lang }
    )} · High: ${formatTaka(stats.max, { lang })} · Avg: ${formatTaka(Math.round(stats.avg), {
      lang,
    })}\nNet change: ${formatSignedTaka(stats.netChange, lang)} (${toLocaleDigits(
      Math.abs(stats.netChangePct).toFixed(1),
      lang
    )}%) · Volatility: ${toLocaleDigits(stats.volatilityPct.toFixed(1), lang)}% (${volatilityLabel})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onToast(
        lang === 'bn'
          ? `${primaryTitle}-এর দরের সারাংশ কপি হয়েছে।`
          : `Copied ${primaryTitle} price trend summary.`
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
      aria-labelledby="history-modal-title"
    >
      <button
        type="button"
        aria-label={t.close}
        onClick={onClose}
        className="animate-fade-in absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      <div className="animate-sheet-in relative z-10 flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-line bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <CategoryIcon category={activeRate.category} className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'bn'
                    ? 'ঐতিহাসিক দর ও অস্থিরতা'
                    : 'Historical Price & Volatility'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{cityLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{CATEGORY_LABELS[activeRate.category][lang]}</span>
              </p>
              <h2
                id="history-modal-title"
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
            <label htmlFor="history-product-select" className="sr-only">
              {lang === 'bn' ? 'পণ্য নির্বাচন করুন' : 'Select product'}
            </label>
            <select
              id="history-product-select"
              value={activeRate.id}
              onChange={(e) => setProductId(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface-subtle/60 px-3 text-xs font-medium text-ink focus:border-accent focus:outline-none sm:flex-none"
            >
              {cityCatalog.map((item) => (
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

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {/* Timeframe Switcher */}
              <div
                className="inline-flex items-center rounded-lg bg-surface-subtle p-1"
                role="group"
                aria-label={lang === 'bn' ? 'সময়ের পরিসীমা' : 'Time window'}
              >
                <button
                  type="button"
                  onClick={() => setWindowRange('30d')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    windowRange === '30d'
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {t.days30}
                </button>
                <button
                  type="button"
                  onClick={() => setWindowRange('7d')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    windowRange === '7d'
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {t.days7}
                </button>
              </div>

              {/* Chart Mode Switcher */}
              <div
                className="inline-flex items-center rounded-lg bg-surface-subtle p-1"
                role="group"
                aria-label={lang === 'bn' ? 'চার্টের ধরন' : 'Chart type'}
              >
                <button
                  type="button"
                  onClick={() => setChartMode('trend')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    chartMode === 'trend'
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {lang === 'bn' ? 'দরের রেখা' : 'Price Trend'}
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('swings')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                    chartMode === 'swings'
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {lang === 'bn' ? 'ওঠানামা' : 'Step Swings'}
                </button>
              </div>
            </div>

            {chartMode === 'trend' && (
              <label className="flex items-center gap-2 text-xs text-ink-muted">
                <span className="whitespace-nowrap">
                  {lang === 'bn' ? 'তুলনা:' : 'Overlay:'}
                </span>
                <select
                  value={compareCityId}
                  onChange={(e) => setCompareCityId(e.target.value as CityId | 'none')}
                  className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
                >
                  <option value="none">
                    {lang === 'bn' ? 'কোনো শহর নয়' : 'None'}
                  </option>
                  {BANGLADESH_CITIES.filter((c) => c.id !== activeCityId).map((city) => (
                    <option key={city.id} value={city.id}>
                      {lang === 'bn' ? city.banglaName : city.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* 4-Card Volatility KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-surface-subtle/50 p-3.5">
              <p className="text-xs text-ink-muted">
                {windowRange === '30d'
                  ? lang === 'bn'
                    ? '৩০ দিনের সর্বনিম্ন'
                    : '30-Day Low'
                  : lang === 'bn'
                    ? '৭ দিনের সর্বনিম্ন'
                    : '7-Day Low'}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-down">
                {formatTaka(stats.min, { lang })}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-ink-muted">
                {lang === 'bn' ? 'ব্যবধান' : 'Spread'} {formatTaka(stats.spread, { lang })}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-subtle/50 p-3.5">
              <p className="text-xs text-ink-muted">
                {windowRange === '30d'
                  ? lang === 'bn'
                    ? '৩০ দিনের সর্বোচ্চ'
                    : '30-Day High'
                  : lang === 'bn'
                    ? '৭ দিনের সর্বোচ্চ'
                    : '7-Day High'}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-up">
                {formatTaka(stats.max, { lang })}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-ink-muted">
                {lang === 'bn' ? 'সর্বোচ্চ লাফ' : 'Largest swing'}{' '}
                {stats.largestSwing === 0 ? '৳0' : formatSignedTaka(stats.largestSwing, lang)}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-subtle/50 p-3.5">
              <p className="text-xs text-ink-muted">
                {lang === 'bn' ? 'গড় দর ও নিট পরিবর্তন' : 'Average & Net'}
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
                {formatTaka(Math.round(stats.avg), { lang })}
              </p>
              <p className={`mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${netTrendColor}`}>
                <NetIcon className="h-3 w-3" aria-hidden="true" />
                {stats.netChange === 0
                  ? t.trendSteady
                  : `${formatSignedTaka(stats.netChange, lang)} (${toLocaleDigits(
                      Math.abs(stats.netChangePct).toFixed(1),
                      lang
                    )}%)`}
              </p>
            </div>

            <div className="rounded-xl border border-line bg-surface-subtle/50 p-3.5">
              <p className="flex items-center gap-1 text-xs text-ink-muted">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'bn' ? 'অস্থিরতা সূচক' : 'Volatility'}</span>
              </p>
              <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${volatilityColor}`}>
                {toLocaleDigits(stats.volatilityPct.toFixed(1), lang)}%
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-ink-muted">
                {volatilityLabel} · {lang === 'bn' ? '±' : '±'}
                {formatTaka(Number(stats.stdDev.toFixed(1)), { lang, decimals: 1 })}
              </p>
            </div>
          </div>

          {/* Main Recharts Canvas */}
          <div className="rounded-2xl border border-line bg-canvas/50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span className="inline-flex flex-wrap items-center gap-2 font-medium text-ink">
                <span>
                  {chartMode === 'trend'
                    ? lang === 'bn'
                      ? `${cityLabel}-এ ${windowRange === '30d' ? '৩০' : '৭'} দিনের বাজার দর`
                      : `${windowRange === '30d' ? '30-Day' : '7-Day'} Price History in ${cityLabel}`
                    : lang === 'bn'
                      ? 'প্রতি ধাপে দামের ওঠানামা (৳)'
                      : 'Step-to-Step Price Swings (৳)'}
                </span>
                {activeRate.publishedHistoryDays && activeRate.publishedHistoryDays > 0 && (
                  <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent tabular-nums">
                    {toLocaleDigits(String(activeRate.publishedHistoryDays), lang)}{' '}
                    {lang === 'bn' ? 'দিন অফিশিয়াল ডেটা' : 'live published days'}
                  </span>
                )}
              </span>
              <span className="tabular-nums">
                {toLocaleDigits(String(stats.downMoves), lang)}{' '}
                {lang === 'bn' ? 'বার কমেছে' : 'drops'}
                <span aria-hidden="true" className="mx-1.5">·</span>
                {toLocaleDigits(String(stats.upMoves), lang)}{' '}
                {lang === 'bn' ? 'বার বেড়েছে' : 'rises'}
                <span aria-hidden="true" className="mx-1.5">·</span>
                {toLocaleDigits(String(stats.steadyMoves), lang)}{' '}
                {lang === 'bn' ? 'স্থিতিশীল' : 'flat'}
              </span>
            </div>

            <div className="h-[290px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'trend' ? (
                  <AreaChart
                    data={stats.points}
                    margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="modal-price-grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={mainStroke} stopOpacity={0.25} />
                        <stop offset="95%" stopColor={mainStroke} stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      stroke="var(--border-line)"
                      strokeDasharray="3 4"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="dateLabel"
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      axisLine={{ stroke: 'var(--border-line)' }}
                      tickLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      domain={[yMin, yMax]}
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={56}
                      tickFormatter={(v: number) =>
                        `৳${toLocaleDigits(String(Math.round(v)), lang)}`
                      }
                    />
                    <Tooltip
                      content={
                        <HistoryTooltip
                          lang={lang}
                          cityName={cityLabel}
                          compareCityName={compareCityLabel}
                          mode="trend"
                        />
                      }
                      cursor={{ stroke: 'var(--border-line)', strokeDasharray: '3 3' }}
                    />
                    <ReferenceLine
                      y={stats.avg}
                      stroke="var(--text-muted)"
                      strokeDasharray="4 4"
                      strokeOpacity={0.7}
                      label={{
                        value: `${lang === 'bn' ? 'গড়' : 'Avg'} ${formatTaka(
                          Math.round(stats.avg),
                          { lang }
                        )}`,
                        position: 'insideTopRight',
                        fill: 'var(--text-muted)',
                        fontSize: 10,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="price"
                      name={cityLabel}
                      stroke={mainStroke}
                      strokeWidth={2.5}
                      fill="url(#modal-price-grad)"
                      dot={{ r: 2.5, fill: mainStroke, strokeWidth: 0 }}
                      activeDot={{
                        r: 5,
                        fill: 'var(--bg-surface)',
                        stroke: mainStroke,
                        strokeWidth: 2,
                      }}
                      isAnimationActive={false}
                    />
                    {compareCityLabel && (
                      <Area
                        type="monotone"
                        dataKey="comparePrice"
                        name={compareCityLabel}
                        stroke="var(--text-muted)"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        fill="none"
                        dot={false}
                        activeDot={{
                          r: 4,
                          fill: 'var(--bg-surface)',
                          stroke: 'var(--text-muted)',
                          strokeWidth: 2,
                        }}
                        isAnimationActive={false}
                      />
                    )}
                  </AreaChart>
                ) : (
                  <BarChart
                    data={stats.points.slice(1)}
                    margin={{ top: 12, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke="var(--border-line)"
                      strokeDasharray="3 4"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="dateLabel"
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      axisLine={{ stroke: 'var(--border-line)' }}
                      tickLine={false}
                      minTickGap={20}
                    />
                    <YAxis
                      domain={[-swingMax - swingPad, swingMax + swingPad]}
                      tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                      tickFormatter={(v: number) =>
                        v === 0
                          ? formatTaka(0, { lang })
                          : formatSignedTaka(Math.round(v), lang)
                      }
                    />
                    <Tooltip
                      content={
                        <HistoryTooltip
                          lang={lang}
                          cityName={cityLabel}
                          mode="swings"
                        />
                      }
                      cursor={{ fill: 'var(--bg-surface-subtle)', opacity: 0.5 }}
                    />
                    <ReferenceLine y={0} stroke="var(--text-muted)" strokeOpacity={0.6} />
                    <Bar dataKey="delta" radius={[4, 4, 4, 4]} isAnimationActive={false}>
                      {stats.points.slice(1).map((entry) => (
                        <Cell
                          key={`swing-${entry.index}`}
                          fill={
                            entry.delta > 0
                              ? 'var(--trend-up)'
                              : entry.delta < 0
                                ? 'var(--trend-down)'
                                : 'var(--border-line)'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-5 py-3 pb-safe">
          <p className="text-xs text-ink-muted">
            {lang === 'bn'
              ? 'ভোলাটিলিটি = গড়ের সাপেক্ষে দামের আদর্শ বিচ্যুতি (CV%)।'
              : 'Volatility measures standard deviation as a percentage of average price (CV%).'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{lang === 'bn' ? 'সারাংশ কপি' : 'Copy summary'}</span>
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

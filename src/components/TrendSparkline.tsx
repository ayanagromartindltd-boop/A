import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Maximize2 } from 'lucide-react';
import { TRANSLATIONS, toLocaleDigits } from '../i18n/translations';
import type { Language, PriceDirection } from '../types/market';
import { formatSignedTaka, formatTaka } from '../utils/format';
import {
  buildHistoryStats,
  getVolatilityLabel,
  type HistoryPoint,
} from '../utils/historyStats';

interface TrendSparklineProps {
  values7d: number[];
  values30d: number[];
  direction: PriceDirection;
  lang: Language;
  onExpand?: () => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: HistoryPoint }>;
  lang: Language;
  avg: number;
}

function SparklineTooltip({ active, payload, lang, avg }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const vsAvg = Math.round(point.price - avg);

  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-ink-muted">{point.fullDateLabel}</p>
      <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
        {formatTaka(point.price, { lang })}
      </p>
      <p className="mt-0.5 text-[11px] tabular-nums text-ink-muted">
        {point.index > 0
          ? `${formatSignedTaka(point.delta, lang)} · `
          : ''}
        {lang === 'bn' ? 'গড় থেকে' : 'vs avg'} {vsAvg === 0 ? formatTaka(0, { lang }) : formatSignedTaka(vsAvg, lang)}
      </p>
    </div>
  );
}

export function TrendSparkline({
  values7d,
  values30d,
  direction,
  lang,
  onExpand,
}: TrendSparklineProps) {
  const [range, setRange] = useState<'7d' | '30d'>('30d');
  const t = TRANSLATIONS[lang];

  const rawValues = range === '7d' ? values7d : values30d;
  const stats = useMemo(
    () => buildHistoryStats(rawValues, range === '7d' ? 7 : 30, lang),
    [rawValues, range, lang]
  );

  const strokeColor =
    direction === 'down'
      ? 'var(--trend-down)'
      : direction === 'up'
        ? 'var(--trend-up)'
        : 'var(--text-muted)';

  const pad = Math.max(2, Math.ceil(stats.spread * 0.25));
  const domainMin = Math.max(0, Math.floor(stats.min - pad));
  const domainMax = Math.ceil(stats.max + pad);

  const periodDeltaText =
    stats.netChange === 0
      ? lang === 'bn'
        ? 'অপরিবর্তিত'
        : 'Unchanged'
      : `${formatSignedTaka(stats.netChange, lang)} (${toLocaleDigits(
          Math.abs(stats.netChangePct).toFixed(1),
          lang
        )}%)`;

  const volatilityLabel = getVolatilityLabel(stats.volatilityLevel, lang);
  const volatilityColor =
    stats.volatilityLevel === 'high'
      ? 'text-up'
      : stats.volatilityLevel === 'moderate'
        ? 'text-ink'
        : 'text-down';

  const gradientId = `spark-grad-${direction}-${range}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-ink-muted tabular-nums">
            {lang === 'bn' ? 'সর্বনিম্ন' : 'Low'}{' '}
            <strong className="font-semibold text-ink">{formatTaka(stats.min, { lang })}</strong>
            <span aria-hidden="true" className="mx-1.5">·</span>
            {lang === 'bn' ? 'সর্বোচ্চ' : 'High'}{' '}
            <strong className="font-semibold text-ink">{formatTaka(stats.max, { lang })}</strong>
            <span aria-hidden="true" className="mx-1.5">·</span>
            {lang === 'bn' ? 'গড়' : 'Avg'}{' '}
            <strong className="font-semibold text-ink">
              {formatTaka(Math.round(stats.avg), { lang })}
            </strong>
          </p>
          <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
            <span className="font-medium text-ink">{periodDeltaText}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{lang === 'bn' ? 'অস্থিরতা' : 'Volatility'}</span>{' '}
            <span className={`font-semibold ${volatilityColor}`}>
              {toLocaleDigits(stats.volatilityPct.toFixed(1), lang)}% ({volatilityLabel})
            </span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div
            className="inline-flex items-center rounded-lg bg-surface-subtle p-1"
            role="group"
            aria-label={t.priceTrend}
          >
            <button
              type="button"
              onClick={() => setRange('7d')}
              className={`min-h-[30px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                range === '7d' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.days7}
            </button>
            <button
              type="button"
              onClick={() => setRange('30d')}
              className={`min-h-[30px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                range === '30d' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t.days30}
            </button>
          </div>
          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              aria-label={lang === 'bn' ? '৩০ দিনের বিস্তারিত চার্ট খুলুন' : 'Open 30-day chart view'}
              title={lang === 'bn' ? 'বিস্তারিত চার্ট' : 'Full chart'}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="h-[148px] w-full min-w-0 rounded-xl border border-line/70 bg-surface-subtle/40 px-1 pt-2 pb-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={stats.points}
            margin={{ top: 8, right: 10, left: -12, bottom: 0 }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.22} />
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              stroke="var(--border-line)"
              strokeDasharray="3 4"
              vertical={false}
            />
            <XAxis
              dataKey="dateLabel"
              tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              minTickGap={26}
            />
            <YAxis
              domain={[domainMin, domainMax]}
              tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              width={48}
              tickFormatter={(v: number) => `৳${toLocaleDigits(String(Math.round(v)), lang)}`}
            />
            <Tooltip
              content={<SparklineTooltip lang={lang} avg={stats.avg} />}
              cursor={{ stroke: 'var(--border-line)', strokeDasharray: '3 3' }}
            />
            <ReferenceLine
              y={stats.avg}
              stroke="var(--text-muted)"
              strokeDasharray="4 4"
              strokeOpacity={0.55}
            />
            <Area
              type="monotone"
              dataKey="price"
              stroke={strokeColor}
              strokeWidth={2.25}
              fill={`url(#${gradientId})`}
              dot={false}
              activeDot={{
                r: 4.5,
                fill: 'var(--bg-surface)',
                stroke: strokeColor,
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

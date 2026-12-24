import { useState } from 'react';
import { TRANSLATIONS, toLocaleDigits } from '../i18n/translations';
import type { Language, PriceDirection } from '../types/market';
import { formatTaka } from '../utils/format';

interface TrendSparklineProps {
  values7d: number[];
  values30d: number[];
  direction: PriceDirection;
  lang: Language;
}

export function TrendSparkline({ values7d, values30d, direction, lang }: TrendSparklineProps) {
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const t = TRANSLATIONS[lang];

  const values = range === '7d' ? values7d : values30d;
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const pad = Math.max(2, (maxVal - minVal) * 0.25);
  const domainMin = Math.max(0, minVal - pad);
  const domainMax = maxVal + pad;
  const span = domainMax - domainMin || 1;

  const width = 320;
  const height = 104;
  const padX = 12;
  const padY = 14;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = values.map((v, i) => {
    const x = values.length === 1 ? width / 2 : padX + (i / (values.length - 1)) * innerW;
    const y = padY + (1 - (v - domainMin) / span) * innerH;
    return { x, y, v, i };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - 4).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - 4).toFixed(1)} Z`;

  const strokeColor =
    direction === 'down'
      ? 'var(--trend-down)'
      : direction === 'up'
        ? 'var(--trend-up)'
        : 'var(--text-muted)';

  const activePoint =
    hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : points[points.length - 1];
  const stepLabel =
    range === '7d'
      ? hoverIdx === null || hoverIdx === points.length - 1
        ? t.today
        : lang === 'bn'
          ? `${toLocaleDigits(String(points.length - 1 - hoverIdx), 'bn')} দিন আগে`
          : `${points.length - 1 - hoverIdx}d ago`
      : hoverIdx === null || hoverIdx === points.length - 1
        ? t.today
        : lang === 'bn'
          ? `ধাপ ${toLocaleDigits(String(hoverIdx + 1), 'bn')}/${toLocaleDigits(String(points.length), 'bn')}`
          : `Step ${hoverIdx + 1}/${points.length}`;

  const periodDelta = values[values.length - 1] - values[0];
  const periodDeltaText =
    periodDelta === 0
      ? lang === 'bn'
        ? 'অপরিবর্তিত'
        : 'Unchanged'
      : `${periodDelta > 0 ? '+' : '−'}${formatTaka(Math.abs(periodDelta), { lang })} ${
          lang === 'bn' ? 'শুরুর তুলনায়' : 'vs start'
        }`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink-muted">
            {stepLabel} ·{' '}
            <span className="tabular-nums font-semibold text-ink">
              {formatTaka(activePoint.v, { lang })}
            </span>
          </p>
          <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
            {lang === 'bn' ? 'সর্বনিম্ন' : 'Low'} {formatTaka(minVal, { lang })} ·{' '}
            {lang === 'bn' ? 'সর্বোচ্চ' : 'High'} {formatTaka(maxVal, { lang })} · {periodDeltaText}
          </p>
        </div>

        <div
          className="inline-flex shrink-0 items-center rounded-lg bg-surface-subtle p-1"
          role="group"
          aria-label={t.priceTrend}
        >
          <button
            type="button"
            onClick={() => {
              setRange('7d');
              setHoverIdx(null);
            }}
            className={`min-h-[30px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              range === '7d' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t.days7}
          </button>
          <button
            type="button"
            onClick={() => {
              setRange('30d');
              setHoverIdx(null);
            }}
            className={`min-h-[30px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              range === '30d' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t.days30}
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-surface-subtle/60 px-2 pt-2 pb-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[108px] w-full overflow-visible"
          role="img"
          aria-label={`${t.priceTrend}: ${formatTaka(minVal)} to ${formatTaka(maxVal)}`}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`grad-${direction}-${range}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
            </linearGradient>
          </defs>

          <line
            x1={padX}
            y1={padY}
            x2={width - padX}
            y2={padY}
            stroke="var(--border-line)"
            strokeDasharray="3 4"
            strokeWidth="1"
          />
          <line
            x1={padX}
            y1={height - padY}
            x2={width - padX}
            y2={height - padY}
            stroke="var(--border-line)"
            strokeDasharray="3 4"
            strokeWidth="1"
          />

          <path d={areaPath} fill={`url(#grad-${direction}-${range})`} />
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {activePoint && (
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="4.5"
              fill="var(--bg-surface)"
              stroke={strokeColor}
              strokeWidth="2.25"
            />
          )}

          {points.map((pt) => {
            const hitW = innerW / Math.max(1, points.length - 1);
            return (
              <rect
                key={pt.i}
                x={Math.max(0, pt.x - hitW / 2)}
                y={0}
                width={hitW}
                height={height}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(pt.i)}
                onFocus={() => setHoverIdx(pt.i)}
                onClick={() => setHoverIdx(pt.i)}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

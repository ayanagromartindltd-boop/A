import { ArrowDownRight, ArrowRight, ArrowUpRight, BellRing, Bookmark } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import type { Language, MarketRate } from '../types/market';
import { formatSignedTaka, formatTaka, getPriceDelta, getTrendLabel } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface RateRowProps {
  rate: MarketRate;
  saved: boolean;
  selected?: boolean;
  lang: Language;
  alertPrice?: number;
  onOpen: () => void;
  onToggleSaved: () => void;
}

export function RateRow({
  rate,
  saved,
  selected = false,
  lang,
  alertPrice,
  onOpen,
  onToggleSaved,
}: RateRowProps) {
  const t = TRANSLATIONS[lang];
  const { diff, direction } = getPriceDelta(rate);
  const alertHit = typeof alertPrice === 'number' && rate.price <= alertPrice;

  const trendColorClass =
    direction === 'down'
      ? 'text-down'
      : direction === 'up'
        ? 'text-up'
        : 'text-ink-muted';

  const TrendIcon =
    direction === 'down' ? ArrowDownRight : direction === 'up' ? ArrowUpRight : ArrowRight;

  const primaryTitle = lang === 'bn' ? rate.banglaName : rate.product;
  const secondaryTitle = lang === 'bn' ? rate.product : rate.banglaName;
  const unitLabel = lang === 'bn' ? rate.unitBn : rate.unit;
  const marketLabel = lang === 'bn' ? rate.marketBangla : rate.market;

  return (
    <div
      className={`group relative flex items-center gap-3 px-4 py-3 transition-colors duration-150 sm:px-5 ${
        selected
          ? 'bg-accent-soft/65'
          : alertHit
            ? 'bg-down-soft/35 hover:bg-down-soft/50'
            : 'hover:bg-surface-subtle/70'
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? 'true' : undefined}
        className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded-lg"
      >
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
            selected
              ? 'bg-accent text-accent-ink'
              : 'bg-surface-subtle text-ink-muted group-hover:text-ink'
          }`}
          aria-hidden="true"
        >
          <CategoryIcon category={rate.category} className="h-[18px] w-[18px]" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <h3 className="truncate text-[15px] font-semibold tracking-tight text-ink">
              {primaryTitle}
            </h3>
            <span className="hidden truncate text-xs text-ink-muted sm:inline">
              {secondaryTitle}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-ink-muted">
            <span>{unitLabel}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{marketLabel}</span>
            {rate.origin === 'imported' && (
              <>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-medium text-ink">{t.importedLabel}</span>
              </>
            )}
            {(rate.liveReportCount ?? 0) > 0 && (
              <>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent align-middle">
                  <span className="relative inline-flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
                    <span className="animate-live-ring absolute inline-flex h-full w-full rounded-full bg-accent" />
                    <span className="animate-live-pulse relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                  </span>
                  <span>{t.live}</span>
                </span>
              </>
            )}
            {alertHit && (
              <>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="animate-target-glow inline-flex items-center gap-1 rounded-md border border-down/35 bg-down-soft px-2 py-0.5 text-[11px] font-semibold text-down align-middle">
                  <BellRing className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{t.alertReached}</span>
                </span>
              </>
            )}
          </p>
        </div>

        <div className="shrink-0 text-right">
          <div className="font-mono text-[15px] font-semibold tabular-nums text-ink">
            {formatTaka(rate.price, { lang })}
          </div>
          <div className="mt-0.5 flex items-center justify-end">
            <span
              className={`inline-flex items-center gap-0.5 text-xs font-medium tabular-nums ${
                direction === 'down'
                  ? 'animate-drop-pulse rounded-md bg-down-soft px-1.5 py-0.5 font-semibold text-down'
                  : trendColorClass
              }`}
            >
              <TrendIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {direction === 'steady'
                  ? getTrendLabel(direction, lang)
                  : formatSignedTaka(diff, lang)}
              </span>
            </span>
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSaved();
        }}
        aria-label={saved ? `Remove ${primaryTitle}` : `Save ${primaryTitle}`}
        aria-pressed={saved}
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          saved
            ? 'text-accent hover:bg-accent-soft'
            : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
        }`}
      >
        <Bookmark
          className="h-[19px] w-[19px]"
          fill={saved ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

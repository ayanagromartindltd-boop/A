import { useMemo, useState } from 'react';
import { ArrowRight, Award, Clock, MapPin, Pin, ShieldCheck, ThumbsUp } from 'lucide-react';
import { getCityById } from '../data/cities';
import { CATEGORY_LABELS, TRANSLATIONS, toLocaleDigits } from '../i18n/translations';
import type { CityId, Language, MarketRate, PriceReport } from '../types/market';
import {
  buildContributorMap,
  computeContributors,
  getTrustBadgeLabel,
} from '../utils/contributors';
import { formatRelativeTime, formatTaka } from '../utils/format';

interface MarketsViewProps {
  cityId: CityId;
  lang: Language;
  rates: MarketRate[];
  reports: PriceReport[];
  pinnedMarketIds: string[];
  onTogglePinMarket: (marketId: string, marketLabel: string) => void;
  onOpenRate: (rate: MarketRate) => void;
}

const MARKET_HERO_SRC = '/src/assets/images/bazar_produce_hero_1798138062704.jpg';

export function MarketsView({
  cityId,
  lang,
  rates,
  reports,
  pinnedMarketIds,
  onTogglePinMarket,
  onOpenRate,
}: MarketsViewProps) {
  const [imageError, setImageError] = useState(false);
  const t = TRANSLATIONS[lang];
  const city = getCityById(cityId);

  const sortedMarkets = useMemo(() => {
    const pinnedSet = new Set(pinnedMarketIds);
    return [...city.markets].sort((a, b) => {
      const aPinned = pinnedSet.has(a.id) ? 1 : 0;
      const bPinned = pinnedSet.has(b.id) ? 1 : 0;
      return bPinned - aPinned;
    });
  }, [city.markets, pinnedMarketIds]);

  const cityReports = useMemo(
    () =>
      reports
        .filter((r) => r.status === 'active' && r.cityId === cityId)
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .slice(0, 6),
    [reports, cityId]
  );

  const contributorMap = useMemo(() => buildContributorMap(reports), [reports]);

  const cityContributors = useMemo(
    () => computeContributors(reports, cityId).slice(0, 5),
    [reports, cityId]
  );
  const allContributors = useMemo(
    () => computeContributors(reports).slice(0, 5),
    [reports]
  );
  const topContributors = cityContributors.length > 0 ? cityContributors : allContributors;
  const showingNationwide = cityContributors.length === 0 && allContributors.length > 0;

  return (
    <div className="space-y-6">
      {/* Editorial Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-line bg-surface-subtle">
        <div className="relative aspect-[16/7] max-h-[260px] w-full sm:aspect-[21/7]">
          {!imageError ? (
            <img
              src={MARKET_HERO_SRC}
              alt="Fresh sacks of rice, red lentils, onions, potatoes, tomatoes, and green chilies at a local morning market"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-accent-soft via-surface-subtle to-surface" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
            <p className="text-xs font-medium text-white/80">
              {t.marketsBannerKicker}
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-white text-balance sm:text-3xl">
              {t.marketsBannerTitle}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-white/85">
              {t.marketsBannerBody}
            </p>
          </div>
        </div>
      </section>

      {/* Markets Grid for Selected City (pinned first) */}
      <div className="grid gap-4 md:grid-cols-2">
        {sortedMarkets.map((market) => {
          const isPinned = pinnedMarketIds.includes(market.id);
          const marketDisplayName = lang === 'bn' ? market.banglaName : market.name;

          const bestDeals = rates
            .map((rate) => {
              const entry = rate.marketPrices.find((mp) => mp.marketId === market.id);
              const avg = rate.price;
              const diff = entry ? entry.price - avg : 0;
              return { rate, price: entry?.price ?? avg, diff, isLive: entry?.isLive ?? false };
            })
            .sort((a, b) => a.diff - b.diff)
            .slice(0, 3);

          const relativeText =
            market.relativePercent === 0
              ? t.atBaseline
              : market.relativePercent < 0
                ? t.belowAvg(toLocaleDigits(String(Math.abs(market.relativePercent)), lang))
                : t.aboveAvg(toLocaleDigits(String(market.relativePercent), lang));

          const relativeColor =
            market.relativePercent < 0
              ? 'text-down'
              : market.relativePercent > 0
                ? 'text-up'
                : 'text-ink-muted';

          return (
            <article
              key={market.id}
              className={`flex flex-col rounded-2xl border bg-surface p-5 transition-colors ${
                isPinned ? 'border-accent/55 bg-accent-soft/20' : 'border-line'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-semibold tracking-tight text-ink">
                      {marketDisplayName}
                    </h3>
                    {isPinned && (
                      <span className="text-xs font-semibold text-accent">
                        · {lang === 'bn' ? 'পিন করা' : 'Pinned'}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                    <span>{lang === 'bn' ? market.name : market.banglaName}</span>
                    <span aria-hidden="true">·</span>
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{lang === 'bn' ? market.areaBn : market.area}</span>
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className={`hidden text-right text-xs font-semibold tabular-nums sm:inline ${relativeColor}`}>
                    {relativeText}
                  </span>
                  <button
                    type="button"
                    onClick={() => onTogglePinMarket(market.id, marketDisplayName)}
                    aria-pressed={isPinned}
                    aria-label={
                      isPinned
                        ? lang === 'bn'
                          ? `${marketDisplayName} আনপিন করুন`
                          : `Unpin ${marketDisplayName}`
                        : lang === 'bn'
                          ? `${marketDisplayName} পিন করুন`
                          : `Pin ${marketDisplayName}`
                    }
                    title={isPinned ? (lang === 'bn' ? 'আনপিন করুন' : 'Unpin market') : (lang === 'bn' ? 'প্রিয় বাজার পিন করুন' : 'Pin favorite market')}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isPinned
                        ? 'border-accent/40 bg-accent-soft text-accent'
                        : 'border-line bg-surface text-ink-muted hover:bg-surface-subtle hover:text-ink'
                    }`}
                  >
                    <Pin className="h-4 w-4" fill={isPinned ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <span className={`mt-2 text-xs font-semibold tabular-nums sm:hidden ${relativeColor}`}>
                {relativeText}
              </span>

              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                {lang === 'bn' ? market.noteBn : market.note}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{lang === 'bn' ? market.hoursBn : market.hours}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {t.strongFor}{' '}
                  {market.bestFor.map((cat) => CATEGORY_LABELS[cat][lang]).join(', ')}
                </span>
              </div>

              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 text-xs font-medium text-ink-muted">{t.notableRates}</p>
                <ul className="divide-y divide-line">
                  {bestDeals.map(({ rate, price, isLive }) => (
                    <li key={rate.id}>
                      <button
                        type="button"
                        onClick={() => onOpenRate(rate)}
                        className="flex min-h-[40px] w-full items-center justify-between gap-2 py-1.5 text-left text-sm hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md transition-colors"
                      >
                        <span className="truncate font-medium text-ink">
                          {lang === 'bn' ? rate.banglaName : rate.product}
                          {isLive && (
                            <span className="ml-1.5 inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent align-middle">
                              <span className="relative inline-flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
                                <span className="animate-live-ring absolute inline-flex h-full w-full rounded-full bg-accent" />
                                <span className="animate-live-pulse relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                              </span>
                              <span>{t.live}</span>
                            </span>
                          )}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-ink">
                          {formatTaka(price, { lang })}
                          <ArrowRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          );
        })}
      </div>

      {/* Top Contributors Leaderboard + Recent Community Reports */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        {/* Top Contributors */}
        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Award className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>{lang === 'bn' ? 'শীর্ষ অবদানকারী' : 'Top Contributors'}</span>
            </h3>
            <span className="text-xs text-ink-muted">
              {showingNationwide
                ? lang === 'bn'
                  ? 'সারাদেশে'
                  : 'All cities'
                : lang === 'bn'
                  ? city.banglaName
                  : city.name}
            </span>
          </div>

          {topContributors.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-ink-muted sm:px-5">
              {lang === 'bn'
                ? 'দর রিপোর্ট ও নিশ্চিত করে বিশ্বস্ত ক্রেতা ব্যাজ অর্জন করুন।'
                : 'Report local market prices and gather confirmations to earn a Trusted Reporter badge.'}
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {topContributors.map((person, idx) => {
                const badge = getTrustBadgeLabel(person.tier, lang);
                return (
                  <li key={person.authorUid} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-subtle font-mono text-xs font-semibold tabular-nums text-ink-muted">
                        {toLocaleDigits(String(idx + 1), lang)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {person.authorName}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted tabular-nums">
                          <span>
                            {toLocaleDigits(String(person.reportCount), lang)}{' '}
                            {lang === 'bn' ? 'টি রিপোর্ট' : person.reportCount === 1 ? 'report' : 'reports'}
                          </span>
                          {badge && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-medium text-accent">
                                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                {badge}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold tabular-nums text-ink">
                      <ThumbsUp className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                      {toLocaleDigits(String(person.totalConfirmations), lang)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Recent Community Reports Feed for Active City */}
        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
            <h3 className="text-sm font-semibold text-ink">{t.recentCityReports}</h3>
            <span className="text-xs text-ink-muted">
              {lang === 'bn' ? city.banglaName : city.name}
            </span>
          </div>
          {cityReports.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-ink-muted sm:px-5">
              {t.noCityReports}
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {cityReports.map((report) => {
                const rate = rates.find((item) => item.id === report.productId);
                if (!rate) return null;
                const marketObj = city.markets.find((m) => m.id === report.marketId);
                const marketLabel =
                  lang === 'bn'
                    ? marketObj?.banglaName ?? report.marketName
                    : report.marketName;
                const contributor = contributorMap.get(report.authorUid);
                const trustBadge = contributor
                  ? getTrustBadgeLabel(contributor.tier, lang)
                  : null;
                return (
                  <li key={report.id}>
                    <button
                      type="button"
                      onClick={() => onOpenRate(rate)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-surface-subtle/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset sm:px-5 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          {lang === 'bn' ? rate.banglaName : rate.product}
                          <span className="ml-2 font-normal text-xs text-ink-muted">
                            {marketLabel}
                          </span>
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
                          <span>{report.authorName}</span>
                          {trustBadge && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 font-medium text-accent">
                                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                {trustBadge}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTime(report.createdAtMs, lang)}</span>
                          {report.note && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{report.note}</span>
                            </>
                          )}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-ink">
                        {formatTaka(report.price, { lang })}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

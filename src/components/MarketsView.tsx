import { useState } from 'react';
import { ArrowRight, Clock, MapPin } from 'lucide-react';
import { getCityById } from '../data/cities';
import { CATEGORY_LABELS, TRANSLATIONS, toLocaleDigits } from '../i18n/translations';
import type { CityId, Language, MarketRate, PriceReport } from '../types/market';
import { formatRelativeTime, formatTaka } from '../utils/format';

interface MarketsViewProps {
  cityId: CityId;
  lang: Language;
  rates: MarketRate[];
  reports: PriceReport[];
  onOpenRate: (rate: MarketRate) => void;
}

const MARKET_HERO_SRC = '/src/assets/images/bazar_produce_hero_1798138062704.jpg';

export function MarketsView({ cityId, lang, rates, reports, onOpenRate }: MarketsViewProps) {
  const [imageError, setImageError] = useState(false);
  const t = TRANSLATIONS[lang];
  const city = getCityById(cityId);
  const cityReports = reports
    .filter((r) => r.status === 'active' && r.cityId === cityId)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 6);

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

      {/* Markets Grid for Selected City */}
      <div className="grid gap-4 md:grid-cols-2">
        {city.markets.map((market) => {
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
              className="flex flex-col rounded-2xl border border-line bg-surface p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold tracking-tight text-ink">
                    {lang === 'bn' ? market.banglaName : market.name}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                    <span>{lang === 'bn' ? market.name : market.banglaName}</span>
                    <span aria-hidden="true">·</span>
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{lang === 'bn' ? market.areaBn : market.area}</span>
                  </p>
                </div>
                <span className={`shrink-0 text-right text-xs font-semibold tabular-nums ${relativeColor}`}>
                  {relativeText}
                </span>
              </div>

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
                            <span className="ml-1.5 text-xs font-medium text-accent">
                              · {t.live}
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
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {report.authorName} · {formatRelativeTime(report.createdAtMs, lang)}
                        {report.note ? ` · ${report.note}` : ''}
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
  );
}

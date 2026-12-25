import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  Check,
  ChevronLeft,
  Copy,
  ExternalLink,
  Flag,
  Globe,
  Loader2,
  Plus,
  Share2,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { getCityById } from '../data/cities';
import { CATEGORY_LABELS, TRANSLATIONS, toLocaleDigits } from '../i18n/translations';
import type { CityId, Language, MarketRate, PriceReport } from '../types/market';
import { buildContributorMap, getTrustBadgeLabel } from '../utils/contributors';
import {
  formatRelativeTime,
  formatSignedTaka,
  formatTaka,
  getCheapestMarket,
  getPriceDelta,
  getTrendLabel,
} from '../utils/format';
import { CategoryIcon } from './CategoryIcon';
import { TrendSparkline } from './TrendSparkline';

interface RateDetailViewProps {
  rate: MarketRate;
  cityId: CityId;
  lang: Language;
  saved: boolean;
  alertPrice?: number;
  reports: PriceReport[];
  pinnedMarketIds?: string[];
  confirmedIds: Record<string, boolean>;
  flaggedIds: Record<string, boolean>;
  user: User | null;
  onToggleSaved: () => void;
  onSetAlert: (price: number | null) => void;
  onSubmitReport: (input: {
    cityId: CityId;
    marketId: string;
    marketName: string;
    productId: string;
    price: number;
    note?: string;
  }) => Promise<unknown>;
  onToggleConfirmReport: (report: PriceReport) => Promise<void>;
  onFlagReport: (report: PriceReport) => Promise<boolean>;
  onDeleteReport: (reportId: string) => Promise<void>;
  onRequestSignIn: () => Promise<boolean>;
  onToast: (message: string) => void;
  onCompareMarkets?: () => void;
  onOpenHistory?: () => void;
  onClose?: () => void;
  mode: 'panel' | 'sheet';
}

interface WebLookupSource {
  url: string;
  title?: string;
}

interface WebLookupResult {
  summary: string;
  sources: WebLookupSource[];
  checkedAt: string;
}

function getSourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function RateDetailView({
  rate,
  cityId,
  lang,
  saved,
  alertPrice,
  reports,
  pinnedMarketIds = [],
  confirmedIds,
  flaggedIds,
  user,
  onToggleSaved,
  onSetAlert,
  onSubmitReport,
  onToggleConfirmReport,
  onFlagReport,
  onDeleteReport,
  onRequestSignIn,
  onToast,
  onCompareMarkets,
  onOpenHistory,
  onClose,
  mode,
}: RateDetailViewProps) {
  const t = TRANSLATIONS[lang];
  const city = getCityById(cityId);

  const defaultPortion = rate.portions.find((p) => p.multiplier === 1) ?? rate.portions[0];
  const [selectedPortionLabel, setSelectedPortionLabel] = useState(defaultPortion.label);
  const [copied, setCopied] = useState(false);

  // Target alert draft state
  const [alertDraft, setAlertDraft] = useState(alertPrice ? String(alertPrice) : '');

  // Live report form state
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportMarketId, setReportMarketId] = useState(city.markets[0].id);
  const [reportPrice, setReportPrice] = useState(String(rate.price));
  const [reportNote, setReportNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [confirmBusyId, setConfirmBusyId] = useState<string | null>(null);
  const [flagBusyId, setFlagBusyId] = useState<string | null>(null);

  // Official & web price lookup state
  const [webLoading, setWebLoading] = useState(false);
  const [webResult, setWebResult] = useState<WebLookupResult | null>(null);
  const [webError, setWebError] = useState<string | null>(null);

  useEffect(() => {
    const nextDefault = rate.portions.find((p) => p.multiplier === 1) ?? rate.portions[0];
    setSelectedPortionLabel(nextDefault.label);
    setCopied(false);
    setShowReportForm(false);
    setReportPrice(String(rate.price));
    setReportNote('');
    setReportError(null);
    setWebResult(null);
    setWebError(null);
    setWebLoading(false);
  }, [rate.id, rate.portions, rate.price]);

  useEffect(() => {
    setAlertDraft(alertPrice ? String(alertPrice) : '');
  }, [alertPrice, rate.id]);

  useEffect(() => {
    setReportMarketId(city.markets[0].id);
    setWebResult(null);
    setWebError(null);
    setWebLoading(false);
  }, [cityId, city.markets]);

  const activePortion =
    rate.portions.find((p) => p.label === selectedPortionLabel) ?? defaultPortion;

  const { diff, percent, direction } = getPriceDelta(rate);
  const cheapest = getCheapestMarket(rate);
  const minMarketPrice = Math.min(...rate.marketPrices.map((m) => m.price));
  const maxMarketPrice = Math.max(...rate.marketPrices.map((m) => m.price));
  const rangeSpan = maxMarketPrice - minMarketPrice || 1;
  const alertHit = typeof alertPrice === 'number' && rate.price <= alertPrice;

  const itemReports = reports
    .filter((r) => r.cityId === cityId && r.productId === rate.id && r.status === 'active')
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
  const contributorMap = buildContributorMap(reports);

  const TrendIcon =
    direction === 'down' ? ArrowDownRight : direction === 'up' ? ArrowUpRight : ArrowRight;

  const trendTextClass =
    direction === 'down'
      ? 'text-down'
      : direction === 'up'
        ? 'text-up'
        : 'text-ink-muted';

  const primaryTitle = lang === 'bn' ? rate.banglaName : rate.product;
  const secondaryTitle = lang === 'bn' ? rate.product : rate.banglaName;
  const unitLabel = lang === 'bn' ? rate.unitBn : rate.unit;
  const varietyLabel = lang === 'bn' ? rate.varietyBn : rate.variety;
  const categoryLabel = CATEGORY_LABELS[rate.category][lang];
  const tipText = lang === 'bn' ? rate.tipBn : rate.tip;
  const storageText = lang === 'bn' ? rate.storageNoteBn : rate.storageNote;
  const cheapestLabel = lang === 'bn' ? cheapest.marketBanglaName : cheapest.marketName;

  const calculatedPrice = Math.round(rate.price * activePortion.multiplier);
  const shareText = `${rate.product} (${rate.banglaName}): ${formatTaka(rate.price)} ${rate.unit} (${formatTaka(rate.minPrice)}–${formatTaka(rate.maxPrice)}). Best in ${city.name}: ${cheapest.marketName} ${formatTaka(cheapest.price)}.`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      onToast(t.copiedRate(primaryTitle));
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast(t.errorPrefix);
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${primaryTitle} — ${t.appName}`,
          text: shareText,
        });
        return;
      } catch {
        return;
      }
    }
    void handleCopy();
  };

  const handleSaveAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(alertDraft.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onSetAlert(null);
      onToast(t.alertCleared);
      return;
    }
    const rounded = Math.round(parsed);
    onSetAlert(rounded);
    onToast(t.alertSaved(formatTaka(rounded, { lang })));
  };

  const handleOpenReportForm = async () => {
    if (!user) {
      const ok = await onRequestSignIn();
      if (!ok) return;
    }
    setShowReportForm((prev) => !prev);
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError(null);
    const parsed = Math.round(Number(reportPrice));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 50000) {
      setReportError(lang === 'bn' ? 'দাম ৳১ থেকে ৳৫০,০০০ এর মধ্যে হতে হবে।' : 'Enter a price between ৳1 and ৳50,000.');
      return;
    }
    const targetMarket = city.markets.find((m) => m.id === reportMarketId) ?? city.markets[0];
    setSubmitting(true);
    try {
      await onSubmitReport({
        cityId,
        marketId: targetMarket.id,
        marketName: targetMarket.name,
        productId: rate.id,
        price: parsed,
        note: reportNote,
      });
      setShowReportForm(false);
      setReportNote('');
      onToast(t.reportSubmitted);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : t.errorPrefix);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm = async (report: PriceReport) => {
    if (!user) {
      const ok = await onRequestSignIn();
      if (!ok) return;
    }
    setConfirmBusyId(report.id);
    try {
      await onToggleConfirmReport(report);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.errorPrefix);
    } finally {
      setConfirmBusyId(null);
    }
  };

  const handleFlag = async (report: PriceReport) => {
    if (!user) {
      const ok = await onRequestSignIn();
      if (!ok) return;
    }
    if (flaggedIds[report.id]) return;
    setFlagBusyId(report.id);
    try {
      const didFlag = await onFlagReport(report);
      if (didFlag) {
        onToast(t.reportFlaggedToast);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.errorPrefix);
    } finally {
      setFlagBusyId(null);
    }
  };

  const handleCheckWebPrice = async () => {
    setWebLoading(true);
    setWebError(null);
    try {
      const response = await fetch('/api/market-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product: rate.product,
          city: city.name,
          lang,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        summary?: string;
        sources?: WebLookupSource[];
        checkedAt?: string;
        error?: string;
      };
      if (!response.ok || !payload.summary) {
        throw new Error(payload.error || t.errorPrefix);
      }
      setWebResult({
        summary: payload.summary,
        sources: Array.isArray(payload.sources) ? payload.sources : [],
        checkedAt: payload.checkedAt || new Date().toISOString(),
      });
    } catch (err) {
      setWebError(err instanceof Error ? err.message : t.errorPrefix);
    } finally {
      setWebLoading(false);
    }
  };

  return (
    <div
      className={
        mode === 'sheet'
          ? 'flex h-full flex-col bg-surface'
          : 'rounded-2xl border border-line bg-surface'
      }
    >
      {/* Mobile sheet header */}
      {mode === 'sheet' && (
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-3 backdrop-blur-md">
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[40px] items-center gap-1 rounded-lg pr-3 pl-1 text-sm font-medium text-ink hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            <span>{t.back}</span>
          </button>
          <span className="truncate text-sm font-semibold text-ink">{t.rateDetails}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Body */}
      <div className={`space-y-5 p-5 ${mode === 'sheet' ? 'flex-1 overflow-y-auto pb-28' : ''}`}>
        {/* Heading */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <CategoryIcon category={rate.category} className="h-3.5 w-3.5" />
              <span>{categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{unitLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'bn' ? city.banglaName : city.name}</span>
              {rate.origin === 'imported' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-ink">{t.importedLabel}</span>
                </>
              )}
            </div>
            <h2 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-ink text-balance">
              {primaryTitle}
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              <span>{secondaryTitle}</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>{varietyLabel}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            aria-label={lang === 'bn' ? 'দর কপি করুন' : 'Copy rate details'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line text-ink-muted hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent transition-colors"
          >
            {copied ? (
              <Check className="h-4 w-4 text-accent" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Price summary */}
        <div className="border-y border-line py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-ink">
                {formatTaka(rate.price, { lang })}
              </span>
              <span className="ml-2 text-sm text-ink-muted">{unitLabel}</span>
            </div>
            <div
              className={`inline-flex items-center gap-1 text-sm font-medium tabular-nums ${
                direction === 'down'
                  ? 'animate-drop-pulse rounded-lg bg-down-soft px-2 py-1 font-semibold text-down'
                  : trendTextClass
              }`}
            >
              <TrendIcon className="h-4 w-4" aria-hidden="true" />
              <span>
                {direction === 'steady'
                  ? t.steadyVsYesterday
                  : `${formatSignedTaka(diff, lang)} (${toLocaleDigits(Math.abs(percent).toFixed(1), lang)}%) · ${getTrendLabel(direction, lang)}`}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted tabular-nums">
            <span>
              {t.range}{' '}
              <strong className="font-medium text-ink">
                {formatTaka(rate.minPrice, { lang })}–{formatTaka(rate.maxPrice, { lang })}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.previous}{' '}
              <strong className="font-medium text-ink">
                {formatTaka(rate.previousPrice, { lang })}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.lowest} <strong className="font-medium text-down">{cheapestLabel}</strong>
            </span>
          </div>
        </div>

        {/* Target Price Alert */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Bell className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              <span>{t.targetAlert}</span>
            </h3>
            {alertPrice && (
              <span
                className={`text-xs font-semibold tabular-nums ${
                  alertHit
                    ? 'animate-drop-pulse rounded-md bg-down-soft px-1.5 py-0.5 text-down'
                    : 'text-ink-muted'
                }`}
              >
                {alertHit
                  ? t.alertReached
                  : t.alertAtOrBelow(formatTaka(alertPrice, { lang }))}
              </span>
            )}
          </div>
          <form onSubmit={handleSaveAlert} className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={50000}
              inputMode="numeric"
              value={alertDraft}
              onChange={(e) => setAlertDraft(e.target.value)}
              placeholder={t.targetInputPlaceholder}
              aria-label={t.targetAlert}
              className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface-subtle/50 px-3 text-sm tabular-nums text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
            <button
              type="submit"
              className="min-h-[40px] rounded-xl bg-surface-subtle px-3.5 text-xs font-semibold text-ink hover:bg-line/60 whitespace-nowrap shrink-0 transition-colors"
            >
              {t.setAlert}
            </button>
            {alertPrice && (
              <button
                type="button"
                onClick={() => {
                  onSetAlert(null);
                  setAlertDraft('');
                  onToast(t.alertCleared);
                }}
                className="min-h-[40px] rounded-xl px-2.5 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink whitespace-nowrap shrink-0 transition-colors"
              >
                {t.clearAlert}
              </button>
            )}
          </form>
        </div>

        {/* Quick Estimate */}
        <div className="space-y-2.5 border-t border-line pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">{t.quickEstimate}</h3>
            <span className="font-mono text-base font-semibold tabular-nums text-ink">
              {formatTaka(calculatedPrice, { lang })}
              <span className="ml-1 font-sans text-xs font-normal text-ink-muted">
                {t.forText} {lang === 'bn' ? activePortion.labelBn : activePortion.label}
              </span>
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.quickEstimate}>
            {rate.portions.map((portion) => {
              const active = portion.label === activePortion.label;
              return (
                <button
                  key={portion.label}
                  type="button"
                  onClick={() => setSelectedPortionLabel(portion.label)}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'bg-accent text-accent-ink'
                      : 'bg-surface-subtle text-ink-muted hover:text-ink'
                  }`}
                >
                  {lang === 'bn' ? portion.labelBn : portion.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Historical Chart */}
        <div className="space-y-2 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">{t.priceTrend}</h3>
            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-xs font-semibold text-accent hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
              >
                {lang === 'bn' ? '৩০ দিনের চার্ট ও অস্থিরতা' : '30-day volatility view'}
              </button>
            )}
          </div>
          <TrendSparkline
            values7d={rate.history7d}
            values30d={rate.history30d}
            direction={direction}
            lang={lang}
            onExpand={onOpenHistory}
          />
        </div>

        {/* Local Market Comparison */}
        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">{t.acrossMarkets}</h3>
              <span className="text-xs text-ink-muted">{unitLabel}</span>
            </div>
            {onCompareMarkets && (
              <button
                type="button"
                onClick={onCompareMarkets}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 text-xs font-semibold text-accent hover:opacity-90 whitespace-nowrap shrink-0 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'bn' ? 'শহর তুলনা' : 'Compare Cities'}</span>
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {[...rate.marketPrices]
              .sort((a, b) => {
                const aPinned = pinnedMarketIds.includes(a.marketId) ? 1 : 0;
                const bPinned = pinnedMarketIds.includes(b.marketId) ? 1 : 0;
                if (bPinned !== aPinned) return bPinned - aPinned;
                return a.price - b.price;
              })
              .map((entry) => {
                const widthPercent =
                  maxMarketPrice === minMarketPrice
                    ? 55
                    : 28 + ((entry.price - minMarketPrice) / rangeSpan) * 72;
                const isLowest = entry.price === minMarketPrice;
                const isPinned = pinnedMarketIds.includes(entry.marketId);
                const entryLabel = lang === 'bn' ? entry.marketBanglaName : entry.marketName;
                return (
                  <div key={entry.marketId} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className={`truncate ${isLowest || isPinned ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
                        {entryLabel}
                        {isPinned && (
                          <span className="ml-1.5 font-medium text-accent">
                            · {lang === 'bn' ? 'পিন করা' : 'Pinned'}
                          </span>
                        )}
                        {isLowest && (
                          <span className="ml-1.5 font-normal text-down">· {t.lowest}</span>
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
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-ink shrink-0">
                        {formatTaka(entry.price, { lang })}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isLowest ? 'bg-accent' : 'bg-ink-muted/35'
                        }`}
                        style={{ width: `${widthPercent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>

        {/* Official & Web Price Lookup */}
        <div className="space-y-2.5 border-t border-line pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Globe className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                <span>{t.webPriceTitle}</span>
              </h3>
              <p className="mt-0.5 text-xs text-ink-muted">{t.webPriceHint}</p>
            </div>
            <button
              type="button"
              disabled={webLoading}
              onClick={() => void handleCheckWebPrice()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-3 text-xs font-semibold text-ink hover:bg-line/60 disabled:opacity-60 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {webLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{webLoading ? t.checkingWebPrice : t.checkWebPrice}</span>
            </button>
          </div>

          {webError && (
            <div
              role="alert"
              className="rounded-xl border border-up/30 bg-up-soft px-3 py-2.5 text-xs text-up"
            >
              {webError}
            </div>
          )}

          {webResult && (
            <div className="space-y-2.5 rounded-xl border border-line bg-surface-subtle/50 p-3.5 text-xs leading-relaxed text-ink">
              <p className="whitespace-pre-line">{webResult.summary}</p>
              <p className="text-[11px] text-ink-muted">
                {lang === 'bn' ? 'যাচাই করা হয়েছে:' : 'Checked:'}{' '}
                {formatRelativeTime(Date.parse(webResult.checkedAt) || Date.now(), lang)}
              </p>
              {webResult.sources.length > 0 && (
                <div className="space-y-1 border-t border-line pt-2">
                  <p className="text-[11px] font-semibold text-ink-muted">{t.sourcesLabel}</p>
                  <ul className="flex flex-wrap gap-x-3 gap-y-1">
                    {webResult.sources.map((src) => (
                      <li key={src.url}>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                        >
                          <span className="max-w-[190px] truncate">
                            {src.title || getSourceHost(src.url)}
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Community Price Reports */}
        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">{t.recentReports}</h3>
            <button
              type="button"
              onClick={() => void handleOpenReportForm()}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-accent-soft px-2.5 text-xs font-semibold text-accent hover:opacity-90 whitespace-nowrap shrink-0 transition-opacity"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.submitPrice}</span>
            </button>
          </div>

          {showReportForm && (
            <form
              onSubmit={handleReportSubmit}
              className="space-y-3 rounded-xl border border-line bg-surface-subtle/50 p-3.5"
            >
              <div>
                <p className="text-xs font-semibold text-ink">{t.reportPriceTitle}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{t.reportPriceSub}</p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="space-y-1 text-xs text-ink-muted">
                  <span>{t.chooseMarket}</span>
                  <select
                    value={reportMarketId}
                    onChange={(e) => setReportMarketId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    {city.markets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {lang === 'bn' ? m.banglaName : m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-ink-muted">
                  <span>{t.observedPrice}</span>
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    required
                    inputMode="numeric"
                    value={reportPrice}
                    onChange={(e) => setReportPrice(e.target.value)}
                    className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular-nums text-ink focus:border-accent focus:outline-none"
                  />
                </label>
              </div>
              <label className="block space-y-1 text-xs text-ink-muted">
                <span>{t.optionalNote}</span>
                <input
                  type="text"
                  maxLength={200}
                  value={reportNote}
                  onChange={(e) => setReportNote(e.target.value)}
                  placeholder={t.optionalNotePlaceholder}
                  className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                />
              </label>
              {reportError && <p className="text-xs text-up">{reportError}</p>}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReportForm(false)}
                  className="min-h-[36px] rounded-lg px-3 text-xs font-medium text-ink-muted hover:text-ink"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[36px] rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
                >
                  {submitting ? t.submitting : t.submitReport}
                </button>
              </div>
            </form>
          )}

          {itemReports.length === 0 ? (
            <p className="text-xs text-ink-muted">
              {t.noReportsYet} {t.beFirstReport}
            </p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {itemReports.slice(0, 5).map((report) => {
                const isOwn = user?.uid === report.authorUid;
                const isConfirmed = Boolean(confirmedIds[report.id]);
                const isFlagged = Boolean(flaggedIds[report.id]);
                const flagCount = report.flagCount ?? 0;
                const marketObj = city.markets.find((m) => m.id === report.marketId);
                const mName =
                  lang === 'bn'
                    ? marketObj?.banglaName ?? report.marketName
                    : report.marketName;

                return (
                  <li key={report.id} className="space-y-1.5 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 truncate">
                        <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                          {formatTaka(report.price, { lang })}
                        </span>
                        <span aria-hidden="true" className="mx-1.5 text-ink-muted">·</span>
                        <span className="font-medium text-ink">{mName}</span>
                      </div>
                      <span className="shrink-0 text-ink-muted">
                        {formatRelativeTime(report.createdAtMs, lang)}
                      </span>
                    </div>
                    {report.note && <p className="text-ink-muted">{report.note}</p>}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span className="inline-flex flex-wrap items-center gap-x-1.5 text-ink-muted">
                        <span className="font-medium text-ink">{report.authorName}</span>
                        {(() => {
                          const contributor = contributorMap.get(report.authorUid);
                          const trustBadge = contributor
                            ? getTrustBadgeLabel(contributor.tier, lang)
                            : null;
                          return trustBadge ? (
                            <span className="inline-flex items-center gap-0.5 font-medium text-accent">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              {trustBadge}
                            </span>
                          ) : null;
                        })()}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {toLocaleDigits(String(report.confirmCount), lang)} {t.confirmed.toLowerCase()}
                        </span>
                        {flagCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-up tabular-nums">
                              {toLocaleDigits(String(flagCount), lang)} {t.flaggedReport.toLowerCase()}
                            </span>
                          </>
                        )}
                      </span>
                      {isOwn ? (
                        <button
                          type="button"
                          onClick={() => void onDeleteReport(report.id)}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-xs font-medium text-up hover:bg-up-soft"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>{t.deleteReport}</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={confirmBusyId === report.id}
                            onClick={() => void handleConfirm(report)}
                            className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
                              isConfirmed
                                ? 'bg-accent-soft text-accent'
                                : 'bg-surface-subtle text-ink hover:bg-line/60'
                            }`}
                          >
                            <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                            <span>{isConfirmed ? t.confirmed : t.confirmPrice}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isFlagged || flagBusyId === report.id}
                            onClick={() => void handleFlag(report)}
                            aria-label={isFlagged ? t.flaggedReport : t.flagReport}
                            className={`inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-70 ${
                              isFlagged
                                ? 'bg-up-soft text-up'
                                : 'text-ink-muted hover:bg-up-soft hover:text-up'
                            }`}
                          >
                            <Flag className="h-3 w-3" aria-hidden="true" />
                            <span>{isFlagged ? t.flaggedReport : t.flagReport}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Shopper Tip */}
        <div className="space-y-1.5 border-t border-line pt-4 text-sm leading-relaxed text-ink-muted">
          <h3 className="text-sm font-semibold text-ink">{t.shoppingStorage}</h3>
          <p>{tipText}</p>
          <p className="text-xs">{storageText}</p>
        </div>

        {/* Desktop Panel Actions */}
        {mode === 'panel' && (
          <div className="flex items-center gap-2.5 border-t border-line pt-4">
            <button
              type="button"
              onClick={onToggleSaved}
              aria-pressed={saved}
              className={`flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                saved
                  ? 'border border-line bg-surface-subtle text-ink hover:bg-surface-subtle/80'
                  : 'bg-accent text-accent-ink hover:opacity-95'
              }`}
            >
              <Bookmark
                className="h-4 w-4"
                fill={saved ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              <span>{saved ? t.savedInList : t.saveRate}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-ink hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-colors"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.share}</span>
            </button>
          </div>
        )}
      </div>

      {/* Mobile Sheet Sticky Bottom CTA */}
      {mode === 'sheet' && (
        <div className="sticky bottom-0 flex items-center gap-2.5 border-t border-line bg-surface/95 px-4 pt-3 pb-safe backdrop-blur-md">
          <button
            type="button"
            onClick={onToggleSaved}
            aria-pressed={saved}
            className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              saved
                ? 'border border-line bg-surface-subtle text-ink'
                : 'bg-accent text-accent-ink'
            }`}
          >
            <Bookmark
              className="h-4 w-4"
              fill={saved ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            <span>{saved ? t.savedInList : t.saveRate}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label={t.share}
            className="flex min-h-[48px] w-12 shrink-0 items-center justify-center rounded-xl border border-line text-ink hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

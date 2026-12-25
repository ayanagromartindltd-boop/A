import { Check, Package, Plus } from 'lucide-react';
import {
  BAZAR_BUNDLES,
  getBundleSubtitle,
  getBundleTitle,
  type BazarBundle,
} from '../data/bundles';
import { toLocaleDigits } from '../i18n/translations';
import type { Language, MarketRate } from '../types/market';
import { formatTaka } from '../utils/format';

interface BazarBundlesSectionProps {
  allRates: MarketRate[];
  savedIds: string[];
  lang: Language;
  onAddBundle: (bundle: BazarBundle) => void;
}

export function BazarBundlesSection({
  allRates,
  savedIds,
  lang,
  onAddBundle,
}: BazarBundlesSectionProps) {
  const rateById = new Map(allRates.map((r) => [r.id, r]));
  const savedSet = new Set(savedIds);

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Package className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>
              {lang === 'bn'
                ? 'স্মার্ট বাজার প্যাক ও সাপ্তাহিক বান্ডেল'
                : 'Smart Bazar Bundles'}
            </span>
          </h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            {lang === 'bn'
              ? 'এক ট্যাপেই প্রয়োজনীয় পণ্যের প্যাক তালিকায় যোগ করুন।'
              : 'One-tap weekly starter packs priced at today’s local rates.'}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {BAZAR_BUNDLES.map((bundle) => {
          let totalPrice = 0;
          let presentCount = 0;
          for (const entry of bundle.entries) {
            const rate = rateById.get(entry.productId);
            if (rate) totalPrice += Math.round(rate.price * entry.qty);
            if (savedSet.has(entry.productId)) presentCount += 1;
          }
          const allAdded = presentCount === bundle.entries.length;
          const missingCount = bundle.entries.length - presentCount;

          return (
            <div
              key={bundle.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-canvas/55 p-3.5"
            >
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-display text-sm font-semibold text-ink">
                    {getBundleTitle(bundle, lang)}
                  </h4>
                  <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-ink">
                    {formatTaka(totalPrice, { lang })}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  {getBundleSubtitle(bundle, lang)}
                </p>
                <p className="mt-1.5 text-[11px] text-ink-muted tabular-nums">
                  {toLocaleDigits(String(bundle.entries.length), lang)}{' '}
                  {lang === 'bn' ? 'টি পণ্য' : 'items'}
                  {presentCount > 0 && !allAdded && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {toLocaleDigits(String(presentCount), lang)}{' '}
                        {lang === 'bn' ? 'টি আগে থেকেই আছে' : 'already in list'}
                      </span>
                    </>
                  )}
                </p>
              </div>

              <button
                type="button"
                disabled={allAdded}
                onClick={() => onAddBundle(bundle)}
                className={`inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  allAdded
                    ? 'border border-line bg-surface-subtle text-ink-muted cursor-default'
                    : 'bg-accent text-accent-ink hover:opacity-95'
                }`}
              >
                {allAdded ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'bn' ? 'সব যোগ করা হয়েছে' : 'All in list'}</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {presentCount > 0
                        ? lang === 'bn'
                          ? `বাকি ${toLocaleDigits(String(missingCount), 'bn')}টি যোগ করুন`
                          : `Add ${missingCount} missing`
                        : lang === 'bn'
                          ? 'প্যাক যোগ করুন'
                          : 'Add pack'}
                    </span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

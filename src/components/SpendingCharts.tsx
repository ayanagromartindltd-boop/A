import { useMemo, useState } from 'react';
import { CATEGORY_LABELS, TRANSLATIONS, toLocaleDigits } from '../i18n/translations';
import type { CustomItem, Language, MarketRate, RateCategory, ShoppingTrip } from '../types/market';
import { formatTaka } from '../utils/format';

interface SpendingChartsProps {
  trips: ShoppingTrip[];
  items: MarketRate[];
  customItems: CustomItem[];
  getQuantity: (id: string) => number;
  lang: Language;
}

export function SpendingCharts({
  trips,
  items,
  customItems,
  getQuantity,
  lang,
}: SpendingChartsProps) {
  const t = TRANSLATIONS[lang];
  const [hoverMonth, setHoverMonth] = useState<string | null>(null);

  // Last 6 months spend aggregated from trips
  const monthlyData = useMemo(() => {
    const now = new Date();
    const buckets: Array<{ key: string; label: string; total: number; count: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { month: 'short' });
      buckets.push({ key, label, total: 0, count: 0 });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const trip of trips) {
      const d = new Date(trip.createdAtMs);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = map.get(key);
      if (bucket) {
        bucket.total += trip.totalSpend;
        bucket.count += 1;
      }
    }
    return buckets;
  }, [trips, lang]);

  const maxMonthly = Math.max(...monthlyData.map((m) => m.total), 0);

  // Basket category cost breakdown (including custom items)
  const categoryBreakdown = useMemo(() => {
    const map = new Map<RateCategory, number>();
    let grandTotal = 0;

    for (const item of items) {
      const val = Math.round(item.price * getQuantity(item.id));
      map.set(item.category, (map.get(item.category) ?? 0) + val);
      grandTotal += val;
    }
    for (const c of customItems) {
      const val = Math.round(c.price * c.qty);
      map.set(c.category, (map.get(c.category) ?? 0) + val);
      grandTotal += val;
    }

    return {
      grandTotal,
      rows: Array.from(map.entries())
        .map(([category, amount]) => ({
          category,
          amount,
          percent: grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0,
        }))
        .sort((a, b) => b.amount - a.amount),
    };
  }, [items, customItems, getQuantity]);

  const activeMonth = monthlyData.find((m) => m.key === hoverMonth) ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Monthly Spending Bar Chart */}
      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink">{t.monthlySpendTitle}</h2>
            <p className="mt-0.5 text-xs text-ink-muted">{t.monthlySpendSub}</p>
          </div>
          {activeMonth && (
            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-ink">
              {activeMonth.label}: {formatTaka(activeMonth.total, { lang })}
            </span>
          )}
        </div>

        {maxMonthly === 0 ? (
          <p className="py-10 text-center text-xs text-ink-muted">{t.noMonthlyData}</p>
        ) : (
          <div className="mt-5">
            <div className="flex h-[132px] items-end justify-between gap-2">
              {monthlyData.map((m) => {
                const heightPct = m.total > 0 ? Math.max(10, (m.total / maxMonthly) * 100) : 0;
                const isActive = hoverMonth === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onMouseEnter={() => setHoverMonth(m.key)}
                    onFocus={() => setHoverMonth(m.key)}
                    onMouseLeave={() => setHoverMonth(null)}
                    onClick={() => setHoverMonth(isActive ? null : m.key)}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
                    aria-label={`${m.label}: ${formatTaka(m.total)}`}
                  >
                    <span className="font-mono text-[10px] font-medium tabular-nums text-ink-muted group-hover:text-ink">
                      {m.total > 0 ? formatTaka(m.total, { lang }) : ''}
                    </span>
                    <div className="flex h-[84px] w-full max-w-[38px] items-end rounded-t-lg bg-surface-subtle/70">
                      {m.total > 0 && (
                        <div
                          className={`w-full rounded-t-lg transition-all duration-200 ${
                            isActive ? 'bg-accent' : 'bg-accent/75 group-hover:bg-accent'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-ink-muted group-hover:text-ink">
                      {m.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Basket Category Breakdown */}
      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">{t.categoryBreakdownTitle}</h2>
          <span className="font-mono text-xs font-semibold tabular-nums text-ink">
            {formatTaka(categoryBreakdown.grandTotal, { lang })}
          </span>
        </div>

        {categoryBreakdown.rows.length === 0 ? (
          <p className="py-10 text-center text-xs text-ink-muted">{t.noSavedTitle}</p>
        ) : (
          <div className="mt-4 space-y-3">
            {categoryBreakdown.rows.map((row) => (
              <div key={row.category} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-ink">
                    {CATEGORY_LABELS[row.category][lang]}
                  </span>
                  <span className="font-mono tabular-nums text-ink-muted">
                    <strong className="font-semibold text-ink">
                      {formatTaka(row.amount, { lang })}
                    </strong>{' '}
                    · {toLocaleDigits(String(row.percent), lang)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-300"
                    style={{ width: `${Math.max(4, row.percent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  Check,
  Copy,
  Download,
  History,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { RATE_CATEGORIES } from '../data/marketRates';
import { getCityById } from '../data/cities';
import { CATEGORY_LABELS, TRANSLATIONS } from '../i18n/translations';
import type { CityId, CustomItem, Language, MarketRate, RateCategory, ShoppingTrip } from '../types/market';
import {
  formatQuantityLabel,
  formatRelativeTime,
  formatSignedTaka,
  formatTaka,
  getPriceDelta,
} from '../utils/format';
import { getBundleTitle, type BazarBundle } from '../data/bundles';
import { BazarBundlesSection } from './BazarBundlesSection';
import { CategoryIcon } from './CategoryIcon';
import { SpendingCharts } from './SpendingCharts';

interface SavedViewProps {
  items: MarketRate[];
  allRates: MarketRate[];
  savedIds: string[];
  pinnedMarketIds: string[];
  customItems: CustomItem[];
  cityId: CityId;
  lang: Language;
  budgetCap: number;
  targetAlerts: Record<string, number>;
  trips: ShoppingTrip[];
  onAddBundle: (entries: Array<{ productId: string; qty: number }>) => number;
  getQuantity: (id: string) => number;
  isChecked: (id: string) => boolean;
  onToggleChecked: (id: string) => void;
  onResetChecks: () => void;
  onSetQuantity: (id: string, qty: number) => void;
  onAddCustomItem: (input: { name: string; category: RateCategory; unit: string; price: number }) => void;
  onImportCustomItems: (
    items: Array<{ name: string; category: RateCategory; unit: string; price: number; qty?: number }>
  ) => number;
  onToggleCustomChecked: (id: string) => void;
  onSetCustomQty: (id: string, qty: number) => void;
  onRemoveCustomItem: (item: CustomItem) => void;
  onSetBudgetCap: (cap: number) => void;
  onLogTrip: (input: {
    marketName: string;
    totalSpend: number;
    itemCount: number;
    summary?: string;
  }) => Promise<unknown>;
  onDeleteTrip: (tripId: string) => Promise<void>;
  onOpen: (rate: MarketRate) => void;
  onToggleSaved: (rate: MarketRate) => void;
  onClearAll: () => void;
  onBrowseMarket: () => void;
  onCopyList: (text: string) => void;
  onToast: (message: string) => void;
  saveError: string | null;
}

export function SavedView({
  items,
  allRates,
  savedIds,
  pinnedMarketIds,
  customItems,
  cityId,
  lang,
  budgetCap,
  targetAlerts,
  trips,
  onAddBundle,
  getQuantity,
  isChecked,
  onToggleChecked,
  onResetChecks,
  onSetQuantity,
  onAddCustomItem,
  onImportCustomItems,
  onToggleCustomChecked,
  onSetCustomQty,
  onRemoveCustomItem,
  onSetBudgetCap,
  onLogTrip,
  onDeleteTrip,
  onOpen,
  onToggleSaved,
  onClearAll,
  onBrowseMarket,
  onCopyList,
  onToast,
  saveError,
}: SavedViewProps) {
  const t = TRANSLATIONS[lang];
  const city = getCityById(cityId);

  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(budgetCap || ''));
  const [showTripForm, setShowTripForm] = useState(false);
  const firstPreferredMarket =
    city.markets.find((m) => pinnedMarketIds.includes(m.id)) ?? city.markets[0];
  const [tripMarket, setTripMarket] = useState(firstPreferredMarket.name);
  const [tripSpendDraft, setTripSpendDraft] = useState('');
  const [loggingTrip, setLoggingTrip] = useState(false);

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<RateCategory>('Vegetables');

  useEffect(() => {
    const preferred =
      city.markets.find((m) => pinnedMarketIds.includes(m.id)) ?? city.markets[0];
    setTripMarket(preferred.name);
  }, [cityId, city.markets, pinnedMarketIds]);
  const [customUnit, setCustomUnit] = useState('kg');
  const [customPrice, setCustomPrice] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const catalogTotalNow = items.reduce(
    (sum, item) => sum + Math.round(item.price * getQuantity(item.id)),
    0
  );
  const customTotalNow = customItems.reduce(
    (sum, item) => sum + Math.round(item.price * item.qty),
    0
  );
  const totalNow = catalogTotalNow + customTotalNow;
  const totalPrev =
    items.reduce(
      (sum, item) => sum + Math.round(item.previousPrice * getQuantity(item.id)),
      0
    ) + customTotalNow;
  const totalDiff = totalNow - totalPrev;
  const totalItemsCount = items.length + customItems.length;
  const checkedCount =
    items.filter((item) => isChecked(item.id)).length +
    customItems.filter((item) => item.checked).length;
  const remainingToBuy =
    items
      .filter((item) => !isChecked(item.id))
      .reduce((sum, item) => sum + Math.round(item.price * getQuantity(item.id)), 0) +
    customItems
      .filter((item) => !item.checked)
      .reduce((sum, item) => sum + Math.round(item.price * item.qty), 0);
  const droppedCount = items.filter((item) => item.price < item.previousPrice).length;
  const roseCount = items.filter((item) => item.price > item.previousPrice).length;

  const reachedAlerts = useMemo(
    () =>
      items.filter(
        (item) =>
          typeof targetAlerts[item.id] === 'number' &&
          item.price <= targetAlerts[item.id]
      ),
    [items, targetAlerts]
  );

  // Full basket cost per market in active city (adds custom items flatly across markets)
  const marketBasketTotals = useMemo(() => {
    const totals = city.markets.map((market) => {
      const catalogSum = items.reduce((sum, item) => {
        const entry = item.marketPrices.find((mp) => mp.marketId === market.id);
        const unitPrice = entry ? entry.price : item.price;
        return sum + Math.round(unitPrice * getQuantity(item.id));
      }, 0);
      return { market, total: catalogSum + customTotalNow };
    });
    return totals.sort((a, b) => {
      const aPinned = pinnedMarketIds.includes(a.market.id) ? 1 : 0;
      const bPinned = pinnedMarketIds.includes(b.market.id) ? 1 : 0;
      if (bPinned !== aPinned) return bPinned - aPinned;
      return a.total - b.total;
    });
  }, [city.markets, items, getQuantity, customTotalNow, pinnedMarketIds]);

  const lowestBasket =
    marketBasketTotals.length > 0
      ? Math.min(...marketBasketTotals.map((entry) => entry.total))
      : 0;
  const highestBasket =
    marketBasketTotals.length > 0
      ? Math.max(...marketBasketTotals.map((entry) => entry.total))
      : 0;
  const maxSavings = Math.max(0, highestBasket - lowestBasket);

  const handleAddBundle = (bundle: BazarBundle) => {
    const added = onAddBundle(bundle.entries);
    const title = getBundleTitle(bundle, lang);
    onToast(
      added > 0
        ? lang === 'bn'
          ? `${title} থেকে ${added}টি পণ্য যোগ হয়েছে।`
          : `Added ${added} ${added === 1 ? 'item' : 'items'} from ${title}.`
        : lang === 'bn'
          ? `${title}-এর সব পণ্য আগেই তালিকায় আছে।`
          : `All items from ${title} are already in your list.`
    );
  };

  const totalTripsSpend = trips.reduce((sum, tr) => sum + tr.totalSpend, 0);

  const budgetProgress = budgetCap > 0 ? Math.min(100, (totalNow / budgetCap) * 100) : 0;
  const budgetDelta = budgetCap - totalNow;

  const buildShoppingListText = () => {
    const lines = items.map((item) => {
      const qty = getQuantity(item.id);
      const unitShort = lang === 'bn' ? item.unitShortBn : item.unitShort;
      const lineTotal = Math.round(item.price * qty);
      const mark = isChecked(item.id) ? '[x]' : '[ ]';
      const title = lang === 'bn' ? item.banglaName : `${item.product} (${item.banglaName})`;
      return `${mark} ${title} — ${formatQuantityLabel(unitShort, qty, lang)} ≈ ${formatTaka(lineTotal, { lang })}`;
    });
    const customLines = customItems.map((item) => {
      const lineTotal = Math.round(item.price * item.qty);
      const mark = item.checked ? '[x]' : '[ ]';
      return `${mark} ${item.name} — ${formatQuantityLabel(item.unit, item.qty, lang)} ≈ ${formatTaka(lineTotal, { lang })}`;
    });
    return `${t.appName} (${lang === 'bn' ? city.banglaName : city.name})\n${[...lines, ...customLines].join('\n')}\n\n${t.estimatedBasket}: ${formatTaka(totalNow, { lang })}`;
  };

  const handleExportCsv = () => {
    const header = ['Item', 'Bangla Name', 'Category', 'Quantity', 'Unit', 'Unit Price (BDT)', 'Estimated Total (BDT)', 'Checked', 'Type'];
    const escapeCell = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = [
      ...items.map((item) => {
        const qty = getQuantity(item.id);
        return [
          item.product,
          item.banglaName,
          item.category,
          qty,
          item.unitShort,
          item.price,
          Math.round(item.price * qty),
          isChecked(item.id) ? 'Yes' : 'No',
          'Catalog',
        ]
          .map(escapeCell)
          .join(',');
      }),
      ...customItems.map((item) =>
        [
          item.name,
          '',
          item.category,
          item.qty,
          item.unit,
          item.price,
          Math.round(item.price * item.qty),
          item.checked ? 'Yes' : 'No',
          'Custom',
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];
    const csv = [header.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `market-rates-${cityId}-list.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onToast(lang === 'bn' ? 'CSV ফাইল ডাউনলোড হয়েছে।' : 'CSV file downloaded.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const parseCsvLine = (line: string): string[] => {
        const out: string[] = [];
        let cur = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i += 1) {
          const ch = line[i];
          if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
              cur += '"';
              i += 1;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (ch === ',' && !inQuotes) {
            out.push(cur.trim());
            cur = '';
          } else {
            cur += ch;
          }
        }
        out.push(cur.trim());
        return out;
      };

      const parsed: Array<{
        name: string;
        category: RateCategory;
        unit: string;
        price: number;
        qty?: number;
      }> = [];

      for (const line of lines) {
        const cols = parseCsvLine(line);
        if (cols.length === 0) continue;
        const firstLower = cols[0].toLowerCase();
        if (firstLower === 'item' || firstLower === 'product' || firstLower === 'name') {
          continue; // skip CSV header
        }
        // Matches our exported CSV: Item, Bangla Name, Category, Quantity, Unit, Unit Price (BDT), ...
        if (cols.length >= 6 && Number.isFinite(Number(cols[5])) && Number(cols[5]) > 0) {
          const catCandidate = RATE_CATEGORIES.find(
            (c) => c.toLowerCase() === cols[2].toLowerCase()
          );
          parsed.push({
            name: cols[0],
            category: catCandidate ?? 'Pantry',
            qty: Number(cols[3]) || 1,
            unit: cols[4] || 'kg',
            price: Number(cols[5]),
          });
        } else if (cols.length >= 2 && Number.isFinite(Number(cols[1])) && Number(cols[1]) > 0) {
          // Simple format: Name, Price, [Unit]
          parsed.push({
            name: cols[0],
            category: 'Pantry',
            price: Number(cols[1]),
            unit: cols[2] || 'kg',
            qty: 1,
          });
        } else if (cols[0]) {
          // Plain item name line
          parsed.push({
            name: cols[0],
            category: 'Pantry',
            price: 100,
            unit: 'kg',
            qty: 1,
          });
        }
      }

      const added = onImportCustomItems(parsed);
      if (added > 0) {
        onToast(t.importedItemsToast(added));
      } else {
        onToast(t.importEmptyToast);
      }
    } catch {
      onToast(t.importEmptyToast);
    }
  };

  const handleAddCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    const parsedPrice = Math.round(Number(customPrice));
    if (!trimmed || !Number.isFinite(parsedPrice) || parsedPrice < 1) return;
    onAddCustomItem({
      name: trimmed,
      category: customCategory,
      unit: customUnit.trim() || 'kg',
      price: parsedPrice,
    });
    setCustomName('');
    setCustomPrice('');
    setCustomUnit('kg');
    setShowCustomForm(false);
    onToast(t.savedToast(trimmed));
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(budgetDraft);
    onSetBudgetCap(Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : 0);
    setEditingBudget(false);
  };

  const handleLogTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totalItemsCount === 0) return;
    const parsedSpend = Number(tripSpendDraft);
    const spendToSave =
      tripSpendDraft.trim() !== '' && Number.isFinite(parsedSpend) && parsedSpend >= 0
        ? Math.round(parsedSpend)
        : totalNow;
    setLoggingTrip(true);
    try {
      const names = [
        ...items.map((i) => (lang === 'bn' ? i.banglaName : i.product)),
        ...customItems.map((c) => c.name),
      ];
      const summary = names.slice(0, 4).join(', ');
      await onLogTrip({
        marketName: tripMarket,
        totalSpend: spendToSave,
        itemCount: totalItemsCount,
        summary,
      });
      setShowTripForm(false);
      setTripSpendDraft('');
      onToast(t.tripSaved);
    } catch {
      onToast(t.errorPrefix);
    } finally {
      setLoggingTrip(false);
    }
  };

  const TotalTrendIcon =
    totalDiff < 0 ? ArrowDownRight : totalDiff > 0 ? ArrowUpRight : ArrowRight;
  const totalTrendClass =
    totalDiff < 0 ? 'text-down' : totalDiff > 0 ? 'text-up' : 'text-ink-muted';

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.txt"
        className="hidden"
        onChange={(e) => void handleImportFile(e)}
      />
      {saveError && (
        <div
          role="alert"
          className="rounded-xl border border-up/30 bg-up-soft px-4 py-3 text-sm text-up"
        >
          {saveError}
        </div>
      )}

      {totalItemsCount === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-6 py-14 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-subtle text-ink-muted">
            <Bookmark className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-xl font-semibold text-ink">
            {t.noSavedTitle}
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-muted">
            {t.noSavedBody}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onBrowseMarket}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap transition-opacity"
            >
              {t.browseRates}
            </button>
            <button
              type="button"
              onClick={() => setShowCustomForm(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle whitespace-nowrap transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.addCustomItem}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle whitespace-nowrap transition-colors"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{t.importCsv}</span>
            </button>
          </div>
          {showCustomForm && (
            <form
              onSubmit={handleAddCustomSubmit}
              className="mx-auto mt-6 grid max-w-2xl grid-cols-1 gap-2.5 rounded-xl border border-line bg-surface-subtle/50 p-4 text-left sm:grid-cols-2 lg:grid-cols-4"
            >
              <label className="space-y-1 text-xs text-ink-muted sm:col-span-2 lg:col-span-2">
                <span>{t.customItemName}</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={t.customItemPlaceholder}
                  className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-xs text-ink-muted">
                <span>{t.customItemCategory}</span>
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as RateCategory)}
                  className="h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-sm text-ink focus:border-accent focus:outline-none"
                >
                  {RATE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat][lang]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs text-ink-muted">
                <span>{t.customItemUnit}</span>
                <input
                  type="text"
                  maxLength={24}
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value)}
                  placeholder="kg / pc / L"
                  className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-xs text-ink-muted sm:col-span-1 lg:col-span-2">
                <span>{t.customItemPrice}</span>
                <input
                  type="number"
                  required
                  min={1}
                  max={50000}
                  inputMode="numeric"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  placeholder="120"
                  className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular-nums text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                />
              </label>
              <div className="flex items-end justify-end gap-2 sm:col-span-1 lg:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="min-h-[40px] rounded-lg px-3 text-xs font-medium text-ink-muted hover:text-ink"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-95 whitespace-nowrap"
                >
                  {t.addButton}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <>
          {/* Active Target Price Alerts */}
          {reachedAlerts.length > 0 && (
            <section className="rounded-2xl border border-accent/30 bg-accent-soft/60 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>{t.alertsActive}</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {reachedAlerts.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpen(item)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-subtle border border-line tabular-nums transition-colors"
                  >
                    <span>{lang === 'bn' ? item.banglaName : item.product}</span>
                    <span className="font-mono font-semibold text-down">
                      {formatTaka(item.price, { lang })}
                    </span>
                    <span className="text-ink-muted">
                      (≤ {formatTaka(targetAlerts[item.id], { lang })})
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Basket Summary + Budget Cap */}
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex-1 space-y-3">
                <div>
                  <p className="text-xs font-medium text-ink-muted">
                    {t.estimatedBasket} · {t.itemsSaved(totalItemsCount)} ·{' '}
                    {lang === 'bn' ? city.banglaName : city.name}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-ink sm:text-4xl">
                      {formatTaka(totalNow, { lang })}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-sm font-medium tabular-nums ${totalTrendClass}`}
                    >
                      <TotalTrendIcon className="h-4 w-4" aria-hidden="true" />
                      {totalDiff === 0
                        ? t.sameAsYesterday
                        : `${formatSignedTaka(totalDiff, lang)} ${t.vsYesterday}`}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted tabular-nums">
                    {droppedCount} {t.down} · {roseCount} {t.up} ·{' '}
                    {items.length - droppedCount - roseCount} {t.steady} ·{' '}
                    {t.checkedProgress(checkedCount, totalItemsCount)} ·{' '}
                    <span className="font-semibold text-ink">
                      {t.remainingToBuy}: {formatTaka(remainingToBuy, { lang })}
                    </span>
                  </p>
                </div>

                {/* Budget Cap Control */}
                <div className="max-w-md space-y-2 border-t border-line pt-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-ink">{t.budgetCap}</span>
                    {!editingBudget ? (
                      <button
                        type="button"
                        onClick={() => {
                          setBudgetDraft(budgetCap > 0 ? String(budgetCap) : '');
                          setEditingBudget(true);
                        }}
                        className="font-semibold text-accent hover:underline"
                      >
                        {budgetCap > 0 ? formatTaka(budgetCap, { lang }) : t.setBudget}
                      </button>
                    ) : (
                      <form onSubmit={handleSaveBudget} className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          inputMode="numeric"
                          value={budgetDraft}
                          onChange={(e) => setBudgetDraft(e.target.value)}
                          placeholder="৳"
                          className="h-8 w-24 rounded-lg border border-line bg-surface-subtle/50 px-2 text-xs tabular-nums text-ink focus:border-accent focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="h-8 rounded-lg bg-accent px-2.5 text-xs font-semibold text-accent-ink"
                        >
                          {lang === 'bn' ? 'সেট' : 'OK'}
                        </button>
                      </form>
                    )}
                  </div>

                  {budgetCap > 0 ? (
                    <>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            budgetDelta < 0 ? 'bg-up' : 'bg-accent'
                          }`}
                          style={{ width: `${budgetProgress}%` }}
                        />
                      </div>
                      <p
                        className={`text-xs font-medium tabular-nums ${
                          budgetDelta < 0 ? 'text-up' : 'text-ink-muted'
                        }`}
                      >
                        {budgetDelta >= 0
                          ? `${formatTaka(budgetDelta, { lang })} ${t.remaining}`
                          : `${formatTaka(Math.abs(budgetDelta), { lang })} ${t.overBudget}`}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-ink-muted">{t.noBudgetSet}</p>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onCopyList(buildShoppingListText())}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-opacity"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>{t.copyList}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const preferred =
                      city.markets.find((m) => pinnedMarketIds.includes(m.id)) ?? city.markets[0];
                    setTripMarket(preferred.name);
                    setTripSpendDraft(String(totalNow));
                    setShowTripForm((prev) => !prev);
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-colors"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>{t.saveTrip}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-colors"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{t.importCsv}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-colors"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{t.exportCsv}</span>
                </button>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-colors"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t.clearAll}</span>
                </button>
              </div>
            </div>

            {showTripForm && (
              <form
                onSubmit={handleLogTrip}
                className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-line bg-surface-subtle/50 p-4 sm:grid-cols-[minmax(0,1fr)_160px_auto] sm:items-end"
              >
                <label className="space-y-1 text-xs text-ink-muted">
                  <span>{t.tripMarketLabel}</span>
                  <select
                    value={tripMarket}
                    onChange={(e) => setTripMarket(e.target.value)}
                    className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    {city.markets.map((m) => (
                      <option key={m.id} value={m.name}>
                        {lang === 'bn' ? m.banglaName : m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-ink-muted">
                  <span>{lang === 'bn' ? 'প্রকৃত খরচ (৳)' : 'Actual spend (৳)'}</span>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    inputMode="numeric"
                    value={tripSpendDraft}
                    onChange={(e) => setTripSpendDraft(e.target.value)}
                    placeholder={String(totalNow)}
                    className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular-nums text-ink focus:border-accent focus:outline-none"
                  />
                </label>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTripForm(false)}
                    className="min-h-[40px] rounded-lg px-3 text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={loggingTrip}
                    className="min-h-[40px] rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
                  >
                    {t.saveTrip} · {formatTaka(
                      tripSpendDraft.trim() !== '' && Number.isFinite(Number(tripSpendDraft)) && Number(tripSpendDraft) >= 0
                        ? Math.round(Number(tripSpendDraft))
                        : totalNow,
                      { lang }
                    )}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Compare Full Basket by Market */}
          <section className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">{t.basketByMarket}</h2>
              {maxSavings > 0 && (
                <span className="text-xs font-medium text-down tabular-nums">
                  {t.savingsVsHigh(formatTaka(maxSavings, { lang }))}
                </span>
              )}
            </div>

            <div className="mt-4 space-y-3">
              {marketBasketTotals.map(({ market, total }) => {
                const isBest = total === lowestBasket;
                const isPinned = pinnedMarketIds.includes(market.id);
                const span = highestBasket - lowestBasket || 1;
                const barWidth =
                  highestBasket === lowestBasket
                    ? 60
                    : 40 + ((total - lowestBasket) / span) * 60;
                return (
                  <div key={market.id} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                      <span className={`truncate ${isBest || isPinned ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
                        {lang === 'bn' ? market.banglaName : market.name}
                        {isPinned && (
                          <span className="ml-1.5 text-xs font-medium text-accent">
                            · {lang === 'bn' ? 'পিন করা' : 'Pinned'}
                          </span>
                        )}
                        {isBest && (
                          <span className="ml-1.5 text-xs font-medium text-down">
                            · {t.bestValue}
                          </span>
                        )}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-ink shrink-0">
                        {formatTaka(total, { lang })}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isBest ? 'bg-accent' : 'bg-ink-muted/35'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Checkable Shopping List */}
          <section className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <h2 className="text-sm font-semibold text-ink">{t.savedItemsTitle}</h2>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowCustomForm((prev) => !prev)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-accent-soft px-2.5 text-xs font-semibold text-accent hover:opacity-90 whitespace-nowrap transition-opacity"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.addCustomItem}</span>
                </button>
                {checkedCount > 0 && (
                  <button
                    type="button"
                    onClick={onResetChecks}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.resetChecks}</span>
                  </button>
                )}
                <span className="hidden text-xs text-ink-muted sm:inline">{t.adjustHint}</span>
              </div>
            </div>

            {showCustomForm && (
              <form
                onSubmit={handleAddCustomSubmit}
                className="grid grid-cols-1 gap-2.5 border-b border-line bg-surface-subtle/50 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-5"
              >
                <label className="space-y-1 text-xs text-ink-muted sm:col-span-2 lg:col-span-2">
                  <span>{t.customItemName}</span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder={t.customItemPlaceholder}
                    className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                  />
                </label>
                <label className="space-y-1 text-xs text-ink-muted">
                  <span>{t.customItemCategory}</span>
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value as RateCategory)}
                    className="h-10 w-full rounded-lg border border-line bg-surface px-2.5 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    {RATE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat][lang]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-ink-muted">
                  <span>{t.customItemUnit}</span>
                  <input
                    type="text"
                    maxLength={24}
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value)}
                    placeholder="kg / pc / L"
                    className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                  />
                </label>
                <label className="space-y-1 text-xs text-ink-muted sm:col-span-1 lg:col-span-2">
                  <span>{t.customItemPrice}</span>
                  <input
                    type="number"
                    required
                    min={1}
                    max={50000}
                    inputMode="numeric"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    placeholder="120"
                    className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm tabular-nums text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                  />
                </label>
                <div className="flex items-end justify-end gap-2 sm:col-span-1 lg:col-span-2">
                  <button
                    type="button"
                    onClick={() => setShowCustomForm(false)}
                    className="min-h-[40px] rounded-lg px-3 text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-95 whitespace-nowrap"
                  >
                    {t.addButton}
                  </button>
                </div>
              </form>
            )}

            <ul className="divide-y divide-line">
              {items.map((item) => {
                const qty = getQuantity(item.id);
                const checked = isChecked(item.id);
                const lineTotal = Math.round(item.price * qty);
                const { diff, direction } = getPriceDelta(item);
                const TrendIcon =
                  direction === 'down'
                    ? ArrowDownRight
                    : direction === 'up'
                      ? ArrowUpRight
                      : ArrowRight;
                const trendClass =
                  direction === 'down'
                    ? 'text-down'
                    : direction === 'up'
                      ? 'text-up'
                      : 'text-ink-muted';

                const unitShort = lang === 'bn' ? item.unitShortBn : item.unitShort;
                const step = qty <= 0.5 ? 0.25 : 0.5;
                const alertPrice = targetAlerts[item.id];
                const alertHit = typeof alertPrice === 'number' && item.price <= alertPrice;

                return (
                  <li
                    key={item.id}
                    className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                      checked ? 'bg-surface-subtle/40' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onToggleChecked(item.id)}
                        aria-label={checked ? `Uncheck ${item.product}` : `Check ${item.product}`}
                        aria-pressed={checked}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          checked
                            ? 'border-accent bg-accent text-accent-ink'
                            : 'border-line bg-surface text-transparent hover:border-ink-muted'
                        }`}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpen(item)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <span
                          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-ink-muted sm:flex"
                          aria-hidden="true"
                        >
                          <CategoryIcon category={item.category} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <span
                              className={`truncate text-[15px] font-semibold ${
                                checked ? 'text-ink-muted line-through' : 'text-ink'
                              }`}
                            >
                              {lang === 'bn' ? item.banglaName : item.product}
                            </span>
                            <span className="hidden truncate text-xs text-ink-muted sm:inline">
                              {lang === 'bn' ? item.product : item.banglaName}
                            </span>
                          </div>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted tabular-nums">
                            <span>
                              {formatTaka(item.price, { lang })} / {unitShort}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className={`inline-flex items-center gap-0.5 font-medium ${trendClass}`}>
                              <TrendIcon className="h-3 w-3" aria-hidden="true" />
                              {direction === 'steady'
                                ? t.trendSteady
                                : formatSignedTaka(diff, lang)}
                            </span>
                            {item.origin === 'imported' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-ink">{t.importedLabel}</span>
                              </>
                            )}
                            {alertHit && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-down">{t.alertReached}</span>
                              </>
                            )}
                          </p>
                        </div>
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 pl-11 sm:justify-end sm:pl-0">
                      <div
                        className="inline-flex items-center rounded-xl border border-line bg-surface-subtle/50"
                        role="group"
                        aria-label={`Quantity for ${item.product}`}
                      >
                        <button
                          type="button"
                          onClick={() => onSetQuantity(item.id, Math.max(0.25, qty - step))}
                          aria-label={`Decrease ${item.product}`}
                          className="flex h-9 w-9 items-center justify-center rounded-l-xl text-ink hover:bg-surface-subtle"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-[66px] px-2 text-center text-xs font-semibold tabular-nums text-ink">
                          {formatQuantityLabel(unitShort, qty, lang)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSetQuantity(item.id, qty + (qty < 0.5 ? 0.25 : 0.5))}
                          aria-label={`Increase ${item.product}`}
                          className="flex h-9 w-9 items-center justify-center rounded-r-xl text-ink hover:bg-surface-subtle"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="min-w-[68px] text-right font-mono text-[15px] font-semibold tabular-nums text-ink">
                        {formatTaka(lineTotal, { lang })}
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleSaved(item)}
                        aria-label={`Remove ${item.product}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-accent hover:bg-accent-soft transition-colors"
                      >
                        <Bookmark className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
              {customItems.map((item) => {
                const lineTotal = Math.round(item.price * item.qty);
                const step = item.qty <= 0.5 ? 0.25 : 0.5;
                return (
                  <li
                    key={item.id}
                    className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
                      item.checked ? 'bg-surface-subtle/40' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onToggleCustomChecked(item.id)}
                        aria-label={item.checked ? `Uncheck ${item.name}` : `Check ${item.name}`}
                        aria-pressed={item.checked}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          item.checked
                            ? 'border-accent bg-accent text-accent-ink'
                            : 'border-line bg-surface text-transparent hover:border-ink-muted'
                        }`}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-ink-muted sm:flex"
                          aria-hidden="true"
                        >
                          <CategoryIcon category={item.category} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <span
                            className={`block truncate text-[15px] font-semibold ${
                              item.checked ? 'text-ink-muted line-through' : 'text-ink'
                            }`}
                          >
                            {item.name}
                          </span>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted tabular-nums">
                            <span>
                              {formatTaka(item.price, { lang })} / {item.unit}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{CATEGORY_LABELS[item.category][lang]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{t.customItemsLabel}</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pl-11 sm:justify-end sm:pl-0">
                      <div
                        className="inline-flex items-center rounded-xl border border-line bg-surface-subtle/50"
                        role="group"
                        aria-label={`Quantity for ${item.name}`}
                      >
                        <button
                          type="button"
                          onClick={() => onSetCustomQty(item.id, Math.max(0.25, item.qty - step))}
                          aria-label={`Decrease ${item.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-l-xl text-ink hover:bg-surface-subtle"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-[66px] px-2 text-center text-xs font-semibold tabular-nums text-ink">
                          {formatQuantityLabel(item.unit, item.qty, lang)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onSetCustomQty(item.id, item.qty + (item.qty < 0.5 ? 0.25 : 0.5))
                          }
                          aria-label={`Increase ${item.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-r-xl text-ink hover:bg-surface-subtle"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="min-w-[68px] text-right font-mono text-[15px] font-semibold tabular-nums text-ink">
                        {formatTaka(lineTotal, { lang })}
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveCustomItem(item)}
                        aria-label={`Remove ${item.name}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-up-soft hover:text-up transition-colors"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      {/* Smart Bazar Bundles & One-Tap Weekly Packs */}
      <BazarBundlesSection
        allRates={allRates}
        savedIds={savedIds}
        lang={lang}
        onAddBundle={handleAddBundle}
      />

      {/* Monthly Spending Chart & Category Breakdown */}
      <SpendingCharts
        trips={trips}
        items={items}
        customItems={customItems}
        getQuantity={getQuantity}
        lang={lang}
      />

      {/* Past Shopping Trips */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink">{t.tripHistory}</h2>
          </div>
          {trips.length > 0 && (
            <span className="text-xs font-medium text-ink-muted tabular-nums">
              {t.totalTripsSpend}:{' '}
              <strong className="font-mono font-semibold text-ink">
                {formatTaka(totalTripsSpend, { lang })}
              </strong>
            </span>
          )}
        </div>

        {trips.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-ink-muted sm:px-5">
            {t.noTripsYet}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {trips.map((trip) => {
              const tripCity = getCityById(trip.cityId);
              const over = trip.budgetCap > 0 && trip.totalSpend > trip.budgetCap;
              return (
                <li
                  key={trip.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="truncate text-sm font-semibold text-ink">
                        {trip.marketName}
                      </span>
                      <span className="text-xs text-ink-muted">
                        {lang === 'bn' ? tripCity.banglaName : tripCity.name} ·{' '}
                        {t.itemsCount(trip.itemCount)} ·{' '}
                        {formatRelativeTime(trip.createdAtMs, lang)}
                      </span>
                    </div>
                    {trip.summary && (
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {trip.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <div className="font-mono text-sm font-semibold tabular-nums text-ink">
                        {formatTaka(trip.totalSpend, { lang })}
                      </div>
                      {trip.budgetCap > 0 && (
                        <div className={`text-[11px] tabular-nums ${over ? 'text-up' : 'text-down'}`}>
                          {over ? t.overBudget : t.remaining}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteTrip(trip.id)}
                      aria-label={t.deleteTrip}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-up-soft hover:text-up transition-colors"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

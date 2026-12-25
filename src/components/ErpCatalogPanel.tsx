import { useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { RATE_CATEGORIES, type CatalogSeedSummary } from '../data/marketRates';
import { CATEGORY_LABELS, toLocaleDigits } from '../i18n/translations';
import type {
  CatalogProductOverride,
  Language,
  ProductOrigin,
  RateCategory,
} from '../types/market';
import { formatTaka } from '../utils/format';

interface ErpCatalogPanelProps {
  lang: Language;
  seeds: CatalogSeedSummary[];
  catalogOverrides: CatalogProductOverride[];
  canEdit: boolean;
  isAdmin: boolean;
  onSaveProduct: (input: {
    id?: string;
    product: string;
    banglaName: string;
    variety: string;
    varietyBn: string;
    category: RateCategory;
    origin: ProductOrigin;
    unit: string;
    unitBn: string;
    unitShort: string;
    unitShortBn: string;
    basePrice: number;
    stockQty?: number;
    active: boolean;
    isCustom: boolean;
  }) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onToast: (message: string) => void;
}

interface FormState {
  id: string;
  product: string;
  banglaName: string;
  variety: string;
  varietyBn: string;
  category: RateCategory;
  origin: ProductOrigin;
  unit: string;
  unitBn: string;
  unitShort: string;
  unitShortBn: string;
  basePrice: string;
  stockQty: string;
  active: boolean;
  isCustom: boolean;
  editingExisting: boolean;
}

const EMPTY_FORM: FormState = {
  id: '',
  product: '',
  banglaName: '',
  variety: 'Standard grade',
  varietyBn: 'সাধারণ মান',
  category: 'Essentials',
  origin: 'local',
  unit: 'per kg',
  unitBn: 'প্রতি কেজি',
  unitShort: 'kg',
  unitShortBn: 'কেজি',
  basePrice: '100',
  stockQty: '',
  active: true,
  isCustom: true,
  editingExisting: false,
};

export function ErpCatalogPanel({
  lang,
  seeds,
  catalogOverrides,
  canEdit,
  isAdmin,
  onSaveProduct,
  onDeleteProduct,
  onToast,
}: ErpCatalogPanelProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'All' | RateCategory>('All');
  const [showHidden, setShowHidden] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const overrideIds = useMemo(
    () => new Set(catalogOverrides.map((ov) => ov.id)),
    [catalogOverrides]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return seeds.filter((s) => {
      if (!showHidden && !s.active) return false;
      if (catFilter !== 'All' && s.category !== catFilter) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.product.toLowerCase().includes(q) ||
        s.banglaName.toLowerCase().includes(q)
      );
    });
  }, [seeds, search, catFilter, showHidden]);

  const activeCount = seeds.filter((s) => s.active).length;
  const hiddenCount = seeds.length - activeCount;
  const customCount = seeds.filter((s) => s.isCustom).length;

  const openNew = () => {
    setError(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (seed: CatalogSeedSummary) => {
    setError(null);
    setForm({
      id: seed.id,
      product: seed.product,
      banglaName: seed.banglaName,
      variety: seed.variety,
      varietyBn: seed.varietyBn,
      category: seed.category,
      origin: seed.origin,
      unit: seed.unit,
      unitBn: seed.unitBn,
      unitShort: seed.unitShort,
      unitShortBn: seed.unitShortBn,
      basePrice: String(seed.basePrice),
      stockQty: typeof seed.stockQty === 'number' ? String(seed.stockQty) : '',
      active: seed.active,
      isCustom: seed.isCustom,
      editingExisting: true,
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setError(null);
    setSaving(true);
    try {
      const price = Math.max(1, Math.min(50000, Math.round(Number(form.basePrice) || 0)));
      const parsedStock = form.stockQty.trim() !== '' ? Number(form.stockQty) : undefined;
      await onSaveProduct({
        id: form.editingExisting ? form.id : form.id || form.product,
        product: form.product,
        banglaName: form.banglaName || form.product,
        variety: form.variety,
        varietyBn: form.varietyBn,
        category: form.category,
        origin: form.origin,
        unit: form.unit,
        unitBn: form.unitBn,
        unitShort: form.unitShort,
        unitShortBn: form.unitShortBn,
        basePrice: price,
        stockQty:
          typeof parsedStock === 'number' && Number.isFinite(parsedStock)
            ? parsedStock
            : undefined,
        active: form.active,
        isCustom: form.isCustom,
      });
      setFormOpen(false);
      onToast(
        form.editingExisting
          ? lang === 'bn'
            ? `${form.banglaName || form.product} আপডেট হয়েছে।`
            : `Updated ${form.product}.`
          : lang === 'bn'
            ? `${form.banglaName || form.product} তালিকায় যুক্ত হয়েছে।`
            : `Added ${form.product} to catalog.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisibility = async (seed: CatalogSeedSummary) => {
    if (!canEdit) return;
    try {
      await onSaveProduct({
        id: seed.id,
        product: seed.product,
        banglaName: seed.banglaName,
        variety: seed.variety,
        varietyBn: seed.varietyBn,
        category: seed.category,
        origin: seed.origin,
        unit: seed.unit,
        unitBn: seed.unitBn,
        unitShort: seed.unitShort,
        unitShortBn: seed.unitShortBn,
        basePrice: seed.basePrice,
        stockQty: seed.stockQty,
        active: !seed.active,
        isCustom: seed.isCustom,
      });
      onToast(
        seed.active
          ? lang === 'bn'
            ? `${seed.banglaName} বাজার থেকে লুকানো হয়েছে।`
            : `Hidden ${seed.product} from shoppers.`
          : lang === 'bn'
            ? `${seed.banglaName} পুনরায় দেখানো হচ্ছে।`
            : `Restored ${seed.product} to shoppers.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">{lang === 'bn' ? 'সক্রিয় SKU' : 'Active SKUs'}</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
            {toLocaleDigits(String(activeCount), lang)}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">{lang === 'bn' ? 'নতুন যুক্ত পণ্য' : 'Custom Added'}</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-accent">
            {toLocaleDigits(String(customCount), lang)}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">{lang === 'bn' ? 'লুকানো পণ্য' : 'Hidden SKUs'}</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink-muted">
            {toLocaleDigits(String(hiddenCount), lang)}
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-up/30 bg-up-soft px-4 py-3 text-xs text-up">
          {error}
        </div>
      )}

      {/* Add / Edit Form Card */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-accent/40 bg-surface p-4 sm:p-5"
        >
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h3 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
              <Package className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>
                {form.editingExisting
                  ? lang === 'bn'
                    ? 'পণ্য সম্পাদনা করুন'
                    : `Edit SKU: ${form.id}`
                  : lang === 'bn'
                    ? 'নতুন পণ্য যুক্ত করুন'
                    : 'Add New Catalog Product'}
              </span>
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
              aria-label="Close form"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-muted">
                {lang === 'bn' ? 'পণ্যের নাম (English)' : 'Product name (EN)'} *
              </span>
              <input
                type="text"
                required
                value={form.product}
                onChange={(e) => setForm((p) => ({ ...p, product: e.target.value }))}
                placeholder="Basmati Rice"
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-2.5 text-ink focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-muted">
                {lang === 'bn' ? 'বাংলা নাম' : 'Bangla name'} *
              </span>
              <input
                type="text"
                required
                value={form.banglaName}
                onChange={(e) => setForm((p) => ({ ...p, banglaName: e.target.value }))}
                placeholder="বাসমতি চাল"
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-2.5 text-ink focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-muted">SKU ID</span>
              <input
                type="text"
                disabled={form.editingExisting}
                value={form.id}
                onChange={(e) => setForm((p) => ({ ...p, id: e.target.value }))}
                placeholder="auto-generated-from-name"
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-2.5 font-mono text-ink disabled:opacity-60 focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-muted">{lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}</span>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as RateCategory }))}
                className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-ink focus:border-accent focus:outline-none"
              >
                {RATE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat][lang]}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-muted">{lang === 'bn' ? 'উৎস' : 'Origin'}</span>
              <select
                value={form.origin}
                onChange={(e) => setForm((p) => ({ ...p, origin: e.target.value as ProductOrigin }))}
                className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-ink focus:border-accent focus:outline-none"
              >
                <option value="local">{lang === 'bn' ? 'দেশি (Local)' : 'Local'}</option>
                <option value="imported">{lang === 'bn' ? 'আমদানিকৃত (Imported)' : 'Imported'}</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-muted">
                {lang === 'bn' ? 'ভিত্তি খুচরা দর (৳)' : 'Base retail price (৳)'} *
              </span>
              <input
                type="number"
                required
                min={1}
                max={50000}
                value={form.basePrice}
                onChange={(e) => setForm((p) => ({ ...p, basePrice: e.target.value }))}
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-2.5 font-mono text-ink focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-muted">{lang === 'bn' ? 'একক (EN)' : 'Unit (EN)'}</span>
              <input
                type="text"
                value={form.unit}
                onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
                placeholder="per kg"
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-2.5 text-ink focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-muted">{lang === 'bn' ? 'একক সংক্ষেপ' : 'Unit short'}</span>
              <input
                type="text"
                value={form.unitShort}
                onChange={(e) => setForm((p) => ({ ...p, unitShort: e.target.value }))}
                placeholder="kg"
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-2.5 text-ink focus:border-accent focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-muted">
                {lang === 'bn' ? 'স্টক পরিমাণ (ঐচ্ছিক)' : 'Available stock (optional)'}
              </span>
              <input
                type="number"
                min={0}
                max={1000000}
                value={form.stockQty}
                onChange={(e) => setForm((p) => ({ ...p, stockQty: e.target.value }))}
                placeholder="e.g. 250"
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-2.5 font-mono text-ink focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-ink">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                className="h-4 w-4 rounded accent-accent"
              />
              <span>
                {lang === 'bn' ? 'বাজার তালিকায় দৃশ্যমান রাখুন' : 'Visible on public Market Rates board'}
              </span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[38px] rounded-xl border border-line px-3.5 text-xs font-medium text-ink-muted hover:text-ink"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[38px] rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50"
              >
                {saving
                  ? lang === 'bn'
                    ? 'সংরক্ষণ হচ্ছে…'
                    : 'Saving…'
                  : lang === 'bn'
                    ? 'সংরক্ষণ করুন'
                    : 'Save Product'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Catalog Table */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'bn' ? 'SKU খুঁজুন…' : 'Search SKUs…'}
                className="h-9 w-full rounded-xl border border-line bg-surface-subtle/50 pr-3 pl-9 text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'All' | RateCategory)}
              className="h-9 rounded-xl border border-line bg-surface px-2.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
            >
              <option value="All">{lang === 'bn' ? 'সব ক্যাটাগরি' : 'All categories'}</option>
              {RATE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat][lang]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowHidden((p) => !p)}
              className={`h-9 rounded-xl border px-3 text-xs font-medium whitespace-nowrap ${
                showHidden
                  ? 'border-line bg-surface text-ink'
                  : 'border-accent/40 bg-accent-soft text-accent'
              }`}
            >
              {showHidden
                ? lang === 'bn'
                  ? 'লুকানোসহ'
                  : 'Showing hidden'
                : lang === 'bn'
                  ? 'শুধু সক্রিয়'
                  : 'Active only'}
            </button>
          </div>
          <button
            type="button"
            disabled={!canEdit}
            onClick={openNew}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'bn' ? 'নতুন পণ্য' : 'Add Product'}</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-subtle/60 text-ink-muted">
                <th className="px-4 py-2.5 font-semibold">{lang === 'bn' ? 'পণ্য / SKU' : 'Product / SKU'}</th>
                <th className="px-3 py-2.5 font-semibold">{lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{lang === 'bn' ? 'ভিত্তি দর' : 'Base Rate'}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{lang === 'bn' ? 'স্টক' : 'Stock'}</th>
                <th className="px-3 py-2.5 text-center font-semibold">{lang === 'bn' ? 'অবস্থা' : 'Status'}</th>
                <th className="px-4 py-2.5 text-right font-semibold">{lang === 'bn' ? 'অ্যাকশন' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((seed) => {
                const isOverridden = overrideIds.has(seed.id);
                return (
                  <tr
                    key={seed.id}
                    className={seed.active ? 'hover:bg-surface-subtle/40' : 'bg-surface-subtle/30 opacity-70'}
                  >
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-ink">
                        {lang === 'bn' ? seed.banglaName : seed.product}
                        {seed.isCustom && (
                          <span className="ml-1.5 font-medium text-accent">· Custom</span>
                        )}
                        {!seed.isCustom && isOverridden && (
                          <span className="ml-1.5 font-normal text-ink-muted">· Edited</span>
                        )}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {seed.id} · {lang === 'bn' ? seed.unitBn : seed.unit}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-ink-muted">
                      {CATEGORY_LABELS[seed.category][lang]}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-ink">
                      {formatTaka(seed.basePrice, { lang })}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-muted">
                      {typeof seed.stockQty === 'number'
                        ? `${toLocaleDigits(String(seed.stockQty), lang)} ${
                            lang === 'bn' ? seed.unitShortBn : seed.unitShort
                          }`
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`text-[11px] font-semibold ${
                          seed.active ? 'text-down' : 'text-ink-muted'
                        }`}
                      >
                        {seed.active
                          ? lang === 'bn'
                            ? 'সক্রিয়'
                            : 'Live'
                          : lang === 'bn'
                            ? 'লুকানো'
                            : 'Hidden'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => openEdit(seed)}
                          title={lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                          aria-label={`Edit ${seed.product}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-40"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => void handleToggleVisibility(seed)}
                          title={seed.active ? 'Hide' : 'Restore'}
                          aria-label={seed.active ? `Hide ${seed.product}` : `Show ${seed.product}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-40"
                        >
                          {seed.active ? (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                        {isAdmin && isOverridden && (
                          <button
                            type="button"
                            onClick={() => void onDeleteProduct(seed.id)}
                            title={seed.isCustom ? 'Delete custom SKU' : 'Reset to default'}
                            aria-label={
                              seed.isCustom ? `Delete ${seed.product}` : `Reset ${seed.product}`
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-up-soft hover:text-up"
                          >
                            {seed.isCustom ? (
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

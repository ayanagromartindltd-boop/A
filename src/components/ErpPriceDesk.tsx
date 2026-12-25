import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Download,
  History,
  Lock,
  Package,
  ReceiptText,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { RATE_CATEGORIES, getBaseCatalogSeeds } from '../data/marketRates';
import { CATEGORY_LABELS, toLocaleDigits } from '../i18n/translations';
import type {
  AlertBroadcast,
  CatalogProductOverride,
  CityId,
  DailyPriceHistoryPoint,
  DailyPriceSheetRecord,
  DealerAccount,
  DealerOrder,
  DealerOrderItem,
  ErpRole,
  ErpRoleRecord,
  Language,
  OrderStatus,
  PriceTier,
  ProductOrigin,
  PublishedPriceSheet,
  PublishedProductPrice,
  RateCategory,
} from '../types/market';
import { formatRelativeTime, formatSignedTaka, formatTaka } from '../utils/format';
import { ErpAlertsPanel } from './ErpAlertsPanel';
import { ErpCatalogPanel } from './ErpCatalogPanel';
import { ErpOrdersLedgerPanel } from './ErpOrdersLedgerPanel';

interface ErpPriceDeskProps {
  lang: Language;
  user: User | null;
  role: ErpRole;
  publishedSheet: PublishedPriceSheet | null;
  history: DailyPriceSheetRecord[];
  teamRoles: ErpRoleRecord[];
  erpLoading: boolean;
  erpError: string | null;
  onRequestSignIn: () => Promise<boolean>;
  onPublishSheet: (input: {
    effectiveDate: string;
    prices: Record<string, PublishedProductPrice>;
    changedCount: number;
    note?: string;
    action?: 'publish' | 'rollback';
  }) => Promise<void>;
  onAssignRole: (
    uid: string,
    label: string,
    role: 'admin' | 'price_officer'
  ) => Promise<void>;
  onRemoveRole: (uid: string) => Promise<void>;
  catalogOverrides: CatalogProductOverride[];
  publishedHistory: DailyPriceHistoryPoint[];
  broadcasts: AlertBroadcast[];
  dealers: DealerAccount[];
  orders: DealerOrder[];
  opsLoading: boolean;
  opsError: string | null;
  onSaveCatalogProduct: (input: {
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
  onDeleteCatalogProduct: (productId: string) => Promise<void>;
  onSaveDealer: (input: {
    id?: string;
    name: string;
    phone: string;
    cityId: CityId;
    marketName: string;
    tier: PriceTier;
    note?: string;
  }) => Promise<string>;
  onDeleteDealer: (dealerId: string) => Promise<void>;
  onCreateOrder: (input: {
    dealerId: string;
    dealerName: string;
    dealerPhone: string;
    tier: PriceTier;
    items: DealerOrderItem[];
    discount: number;
    paidAmount: number;
    note?: string;
  }) => Promise<string>;
  onRecordPayment: (order: DealerOrder, amount: number) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onPublishBroadcast: (input: {
    title: string;
    message: string;
    effectiveDate: string;
    droppedItems: AlertBroadcast['droppedItems'];
  }) => Promise<void>;
  onDeleteBroadcast: (alertId: string) => Promise<void>;
  initialSubTab?: 'sheet' | 'catalog' | 'ledger' | 'alerts';
  onToast: (message: string) => void;
}

interface DraftRow {
  retail: number;
  wholesale: number;
  dealer: number;
}

function todayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function defaultTiers(retail: number): DraftRow {
  return {
    retail,
    wholesale: Math.max(1, Math.round(retail * 0.92)),
    dealer: Math.max(1, Math.round(retail * 0.95)),
  };
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

export function ErpPriceDesk({
  lang,
  user,
  role,
  publishedSheet,
  history,
  teamRoles,
  erpLoading,
  erpError,
  onRequestSignIn,
  onPublishSheet,
  onAssignRole,
  onRemoveRole,
  catalogOverrides,
  publishedHistory,
  broadcasts,
  dealers,
  orders,
  opsLoading,
  opsError,
  onSaveCatalogProduct,
  onDeleteCatalogProduct,
  onSaveDealer,
  onDeleteDealer,
  onCreateOrder,
  onRecordPayment,
  onUpdateOrderStatus,
  onDeleteOrder,
  onPublishBroadcast,
  onDeleteBroadcast,
  initialSubTab,
  onToast,
}: ErpPriceDeskProps) {
  const allSeeds = useMemo(() => getBaseCatalogSeeds(catalogOverrides), [catalogOverrides]);
  const seeds = useMemo(() => allSeeds.filter((s) => s.active), [allSeeds]);
  const canPublish = role === 'admin' || role === 'price_officer';
  const isAdmin = role === 'admin';
  const [erpSubTab, setErpSubTab] = useState<'sheet' | 'catalog' | 'ledger' | 'alerts'>(
    initialSubTab ?? 'sheet'
  );

  useEffect(() => {
    if (initialSubTab) setErpSubTab(initialSubTab);
  }, [initialSubTab]);

  const buildInitialDraft = () => {
    const map: Record<string, DraftRow> = {};
    for (const s of seeds) {
      const pub = publishedSheet?.prices?.[s.id];
      if (pub) {
        map[s.id] = {
          retail: pub.retail,
          wholesale: pub.wholesale,
          dealer: pub.dealer,
        };
      } else {
        map[s.id] = defaultTiers(s.basePrice);
      }
    }
    return map;
  };

  const [drafts, setDrafts] = useState<Record<string, DraftRow>>(buildInitialDraft);
  const [effectiveDate, setEffectiveDate] = useState(todayIsoDate());
  const [publishNote, setPublishNote] = useState('');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'All' | RateCategory>('All');
  const [varianceOnly, setVarianceOnly] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Team delegation form
  const [newUid, setNewUid] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newRole, setNewRole] = useState<'price_officer' | 'admin'>('price_officer');
  const [roleBusy, setRoleBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDrafts(buildInitialDraft());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publishedSheet?.version, allSeeds.length]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return seeds
      .map((s) => {
        const pub = publishedSheet?.prices?.[s.id];
        const currentBaseline = pub ? pub.retail : s.basePrice;
        const draft = drafts[s.id] ?? defaultTiers(currentBaseline);
        const diff = draft.retail - currentBaseline;
        const pct = currentBaseline > 0 ? (diff / currentBaseline) * 100 : 0;
        const isHighVariance = Math.abs(pct) >= 12;
        const isChanged = diff !== 0 || (pub && (draft.wholesale !== pub.wholesale || draft.dealer !== pub.dealer));
        return {
          seed: s,
          currentBaseline,
          draft,
          diff,
          pct,
          isHighVariance,
          isChanged: Boolean(isChanged),
        };
      })
      .filter((row) => {
        if (catFilter !== 'All' && row.seed.category !== catFilter) return false;
        if (varianceOnly && !row.isHighVariance) return false;
        if (!q) return true;
        return (
          row.seed.id.toLowerCase().includes(q) ||
          row.seed.product.toLowerCase().includes(q) ||
          row.seed.banglaName.toLowerCase().includes(q)
        );
      });
  }, [seeds, publishedSheet, drafts, search, catFilter, varianceOnly]);

  const changedCount = useMemo(
    () =>
      seeds.filter((s) => {
        const pub = publishedSheet?.prices?.[s.id];
        const currentBaseline = pub ? pub.retail : s.basePrice;
        const d = drafts[s.id];
        if (!d) return false;
        return (
          d.retail !== currentBaseline ||
          (pub ? d.wholesale !== pub.wholesale || d.dealer !== pub.dealer : false)
        );
      }).length,
    [seeds, publishedSheet, drafts]
  );

  const highVarianceCount = useMemo(
    () =>
      seeds.filter((s) => {
        const pub = publishedSheet?.prices?.[s.id];
        const currentBaseline = pub ? pub.retail : s.basePrice;
        const d = drafts[s.id];
        if (!d || currentBaseline <= 0) return false;
        return Math.abs(((d.retail - currentBaseline) / currentBaseline) * 100) >= 12;
      }).length,
    [seeds, publishedSheet, drafts]
  );

  const updateRetail = (id: string, value: string) => {
    const num = Math.max(1, Math.min(50000, Math.round(Number(value) || 0)));
    setDrafts((prev) => ({
      ...prev,
      [id]: defaultTiers(num),
    }));
  };

  const updateTier = (id: string, field: 'wholesale' | 'dealer', value: string) => {
    const num = Math.max(1, Math.min(50000, Math.round(Number(value) || 0)));
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? defaultTiers(num)), [field]: num },
    }));
  };

  const handleDownloadTemplate = () => {
    const header = ['SKU', 'Product', 'Origin', 'Unit', 'Retail_BDT', 'Wholesale_BDT', 'Dealer_BDT'];
    const lines = seeds.map((s) => {
      const d = drafts[s.id] ?? defaultTiers(s.basePrice);
      return [s.id, `"${s.product}"`, s.origin, `"${s.unit}"`, d.retail, d.wholesale, d.dealer].join(',');
    });
    const csv = '\uFEFF' + [header.join(','), ...lines].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-price-sheet-template-${effectiveDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast(lang === 'bn' ? 'দৈনিক CSV টেমপ্লেট ডাউনলোড হয়েছে।' : 'Daily CSV template downloaded.');
  };

  const handleUploadCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        onToast(lang === 'bn' ? 'CSV ফাইলে কোনো দর পাওয়া যায়নি।' : 'No price rows found in CSV.');
        return;
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const skuIdx = headers.findIndex((h) => h.includes('sku') || h === 'id');
      const nameIdx = headers.findIndex((h) => h.includes('product') || h.includes('name'));
      const retailIdx = headers.findIndex((h) => h.includes('retail') || h.includes('price'));
      const wholesaleIdx = headers.findIndex((h) => h.includes('wholesale'));
      const dealerIdx = headers.findIndex((h) => h.includes('dealer'));

      const byId = new Map(seeds.map((s) => [s.id.toLowerCase(), s.id]));
      const byName = new Map(seeds.map((s) => [s.product.toLowerCase(), s.id]));

      let matched = 0;
      setDrafts((prev) => {
        const next = { ...prev };
        for (let i = 1; i < lines.length; i += 1) {
          const cols = parseCsvLine(lines[i]);
          const idKey = skuIdx >= 0 ? cols[skuIdx]?.toLowerCase() : '';
          const nameKey = nameIdx >= 0 ? cols[nameIdx]?.toLowerCase() : '';
          const targetId = byId.get(idKey) ?? byName.get(nameKey);
          if (!targetId) continue;

          const rVal = Number((retailIdx >= 0 ? cols[retailIdx] : cols[1] ?? '').replace(/[^\d.]/g, ''));
          if (!Number.isFinite(rVal) || rVal < 1 || rVal > 50000) continue;
          const retail = Math.round(rVal);
          const wVal = wholesaleIdx >= 0 ? Number(cols[wholesaleIdx].replace(/[^\d.]/g, '')) : NaN;
          const dVal = dealerIdx >= 0 ? Number(cols[dealerIdx].replace(/[^\d.]/g, '')) : NaN;
          next[targetId] = {
            retail,
            wholesale: Number.isFinite(wVal) && wVal >= 1 ? Math.round(wVal) : Math.max(1, Math.round(retail * 0.92)),
            dealer: Number.isFinite(dVal) && dVal >= 1 ? Math.round(dVal) : Math.max(1, Math.round(retail * 0.95)),
          };
          matched += 1;
        }
        return next;
      });

      onToast(
        matched > 0
          ? lang === 'bn'
            ? `${toLocaleDigits(String(matched), 'bn')}টি পণ্যের খসড়া দর আপডেট হয়েছে।`
            : `Loaded ${matched} product prices into draft. Review and click Publish Live.`
          : lang === 'bn'
            ? 'ম্যাচিং কোনো SKU পাওয়া যায়নি।'
            : 'No matching SKUs found in that CSV.'
      );
    } catch {
      onToast(lang === 'bn' ? 'CSV ফাইল পড়া যায়নি।' : 'Could not read CSV file.');
    }
  };

  const handlePublish = async () => {
    setActionError(null);
    if (!user) {
      const ok = await onRequestSignIn();
      if (!ok) return;
    }
    if (!canPublish) {
      setActionError(
        lang === 'bn'
          ? 'শুধু Admin বা Price Officer লাইভ দর প্রকাশ করতে পারবেন।'
          : 'Only Admin or delegated Price Officer accounts can publish live prices.'
      );
      return;
    }
    setPublishing(true);
    try {
      const payloadPrices: Record<string, PublishedProductPrice> = {};
      for (const s of seeds) {
        const pub = publishedSheet?.prices?.[s.id];
        const prevRetail = pub ? pub.retail : s.basePrice;
        const d = drafts[s.id] ?? defaultTiers(prevRetail);
        payloadPrices[s.id] = {
          retail: Math.max(1, Math.min(50000, Math.round(d.retail))),
          wholesale: Math.max(1, Math.min(50000, Math.round(d.wholesale))),
          dealer: Math.max(1, Math.min(50000, Math.round(d.dealer))),
          previousRetail: prevRetail,
        };
      }
      await onPublishSheet({
        effectiveDate,
        prices: payloadPrices,
        changedCount,
        note: publishNote,
        action: 'publish',
      });
      setPublishNote('');
      onToast(
        lang === 'bn'
          ? 'নতুন দৈনিক দর সব ক্রেতার জন্য লাইভ প্রকাশিত হয়েছে।'
          : 'Daily price sheet published live to all shoppers.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setPublishing(false);
    }
  };

  const handleRollback = async (sheet: DailyPriceSheetRecord) => {
    if (!canPublish) return;
    setActionError(null);
    setRollingBackId(sheet.id);
    try {
      await onPublishSheet({
        effectiveDate: todayIsoDate(),
        prices: sheet.prices,
        changedCount: Object.keys(sheet.prices).length,
        note: `Rollback to v${sheet.version} (${sheet.effectiveDate})`,
        action: 'rollback',
      });
      onToast(
        lang === 'bn'
          ? `সংস্করণ #${toLocaleDigits(String(sheet.version), 'bn')}-এর দরে ফিরে যাওয়া হয়েছে।`
          : `Rolled back live prices to v${sheet.version}.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setRollingBackId(null);
    }
  };

  const handleAddRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setRoleBusy(true);
    try {
      await onAssignRole(newUid, newLabel, newRole);
      setNewUid('');
      setNewLabel('');
      onToast(lang === 'bn' ? 'স্টাফ অ্যাক্সেস যুক্ত হয়েছে।' : 'Staff role saved.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save role.');
    } finally {
      setRoleBusy(false);
    }
  };

  const roleLabel =
    role === 'admin'
      ? 'Admin'
      : role === 'price_officer'
        ? 'Price Officer'
        : lang === 'bn'
          ? 'প্রিভিউ মোড'
          : 'Preview only';

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleUploadCsv}
        className="sr-only"
        aria-label="Upload daily price sheet CSV"
      />

      {/* ERP Module Sub-Navigation */}
      <div
        role="tablist"
        aria-label="ERP modules"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar rounded-2xl border border-line bg-surface p-1.5"
      >
        {(
          [
            {
              id: 'sheet' as const,
              icon: ClipboardList,
              label: lang === 'bn' ? 'দৈনিক দর শিট' : 'Daily Sheet',
            },
            {
              id: 'catalog' as const,
              icon: Package,
              label:
                lang === 'bn'
                  ? `পণ্য ক্যাটালগ (${toLocaleDigits(String(allSeeds.length), 'bn')})`
                  : `Catalog (${allSeeds.length})`,
            },
            {
              id: 'ledger' as const,
              icon: ReceiptText,
              label:
                lang === 'bn'
                  ? `অর্ডার ও খাতা (${toLocaleDigits(String(orders.length), 'bn')})`
                  : `Orders & Ledger`,
            },
            {
              id: 'alerts' as const,
              icon: BellRing,
              label:
                lang === 'bn'
                  ? `অ্যালার্ট ও ব্রডকাস্ট`
                  : `Alerts & Broadcast`,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = erpSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setErpSubTab(tab.id)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-accent text-accent-ink'
                  : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {erpSubTab === 'catalog' && (
        <ErpCatalogPanel
          lang={lang}
          seeds={allSeeds}
          catalogOverrides={catalogOverrides}
          canEdit={canPublish}
          isAdmin={isAdmin}
          onSaveProduct={onSaveCatalogProduct}
          onDeleteProduct={onDeleteCatalogProduct}
          onToast={onToast}
        />
      )}

      {erpSubTab === 'ledger' && (
        <ErpOrdersLedgerPanel
          lang={lang}
          seeds={allSeeds}
          publishedSheet={publishedSheet}
          dealers={dealers}
          orders={orders}
          canEdit={canPublish}
          isAdmin={isAdmin}
          loading={opsLoading}
          onSaveDealer={onSaveDealer}
          onDeleteDealer={onDeleteDealer}
          onCreateOrder={onCreateOrder}
          onRecordPayment={onRecordPayment}
          onUpdateStatus={onUpdateOrderStatus}
          onDeleteOrder={onDeleteOrder}
          onToast={onToast}
        />
      )}

      {erpSubTab === 'alerts' && (
        <ErpAlertsPanel
          lang={lang}
          seeds={allSeeds}
          publishedSheet={publishedSheet}
          broadcasts={broadcasts}
          canEdit={canPublish}
          isAdmin={isAdmin}
          onPublishBroadcast={onPublishBroadcast}
          onDeleteBroadcast={onDeleteBroadcast}
          onToast={onToast}
        />
      )}

      {erpSubTab === 'sheet' && (
        <>

      {/* Executive Status Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">
            {lang === 'bn' ? 'প্রকাশিত সংস্করণ' : 'Published Sheet'}
          </p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
            {publishedSheet
              ? `v${toLocaleDigits(String(publishedSheet.version), lang)}`
              : lang === 'bn'
                ? 'বেসলাইন'
                : 'Baseline'}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted truncate">
            {publishedSheet
              ? `${publishedSheet.effectiveDate} · ${toLocaleDigits(String(publishedHistory.length), lang)} ${
                  lang === 'bn' ? 'দিনের ইতিহাস' : 'history days'
                }`
              : lang === 'bn'
                ? 'এখনো প্রকাশিত হয়নি'
                : 'Ready for first publish'}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">
            {lang === 'bn' ? 'পরিবর্তিত পণ্য' : 'Pending Changes'}
          </p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
            {toLocaleDigits(String(changedCount), lang)} / {toLocaleDigits(String(seeds.length), lang)}
          </p>
          <p className="mt-0.5 text-xs text-ink-muted">
            {highVarianceCount > 0 ? (
              <span className="font-semibold text-up">
                {toLocaleDigits(String(highVarianceCount), lang)}{' '}
                {lang === 'bn' ? 'টি >±১২% সতর্কতা' : 'jumps ≥ ±12%'}
              </span>
            ) : lang === 'bn' ? (
              'স্বাভাবিক পরিসীমার মধ্যে'
            ) : (
              'All changes look normal'
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">
            {lang === 'bn' ? 'আপনার ভূমিকা' : 'Access Role'}
          </p>
          <p className="mt-1 inline-flex items-center gap-1.5 font-display text-lg font-semibold text-ink">
            {canPublish ? (
              <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            )}
            <span>{roleLabel}</span>
          </p>
          <p className="mt-0.5 text-xs text-ink-muted truncate">
            {user?.email ?? (lang === 'bn' ? 'প্রকাশ করতে সাইন ইন করুন' : 'Sign in to publish live')}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">
            {lang === 'bn' ? 'কার্যকর তারিখ' : 'Effective Date'}
          </p>
          <input
            type="date"
            value={effectiveDate}
            onChange={(e) => setEffectiveDate(e.target.value)}
            aria-label="Effective date"
            className="mt-1 h-9 w-full rounded-lg border border-line bg-surface-subtle/60 px-2.5 text-sm font-medium tabular-nums text-ink focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Permission Banner if not operator */}
      {!canPublish && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-subtle/60 px-4 py-3 text-xs text-ink-muted">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            <span>
              {lang === 'bn'
                ? 'আপনি প্রিভিউ মোডে আছেন। সব ক্রেতার জন্য লাইভ দর প্রকাশ করতে Admin বা Price Officer অ্যাকাউন্টে সাইন ইন করুন।'
                : 'Preview mode: you can test the sheet and CSV upload locally. Sign in as Admin or a delegated Price Officer to publish live to all shoppers.'}
            </span>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => void onRequestSignIn()}
              className="min-h-[34px] rounded-lg bg-accent px-3 text-xs font-semibold text-accent-ink whitespace-nowrap"
            >
              {lang === 'bn' ? 'সাইন ইন' : 'Sign in'}
            </button>
          )}
        </div>
      )}

      {(actionError || erpError || opsError) && (
        <div role="alert" className="rounded-xl border border-up/30 bg-up-soft px-4 py-3 text-xs text-up">
          {actionError || erpError || opsError}
        </div>
      )}

      {/* Daily Price Sheet Workbench */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink">
                {lang === 'bn' ? 'দৈনিক দর শিট (খুচরা · পাইকারি · ডিলার)' : 'Daily Master Price Sheet'}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                {lang === 'bn'
                  ? 'খুচরা দর বদলালে পাইকারি (−৮%) ও ডিলার (−৫%) দর স্বয়ংক্রিয়ভাবে হিসাব হয়; চাইলে আলাদাভাবে এডিট করুন।'
                  : 'Updating retail auto-calculates wholesale (−8%) and dealer (−5%) tiers — override any cell directly.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-subtle whitespace-nowrap transition-colors"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'bn' ? 'টেমপ্লেট CSV' : 'Template CSV'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-subtle whitespace-nowrap transition-colors"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'bn' ? 'CSV আপলোড' : 'Upload CSV'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDrafts(buildInitialDraft())}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink whitespace-nowrap transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'bn' ? 'পণ্য বা SKU খুঁজুন…' : 'Search product or SKU…'}
                className="h-10 w-full rounded-xl border border-line bg-surface-subtle/50 pr-3 pl-9 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
            </div>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'All' | RateCategory)}
              className="h-10 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-ink focus:border-accent focus:outline-none"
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
              onClick={() => setVarianceOnly((p) => !p)}
              aria-pressed={varianceOnly}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                varianceOnly
                  ? 'border-up/40 bg-up-soft text-up'
                  : 'border-line bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'bn' ? 'বড় পরিবর্তন' : 'High variance'} ({toLocaleDigits(String(highVarianceCount), lang)})</span>
            </button>
          </div>
        </div>

        {/* Spreadsheet Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-subtle/60 text-ink-muted">
                <th className="px-4 py-2.5 font-semibold">{lang === 'bn' ? 'পণ্য ও SKU' : 'Product / SKU'}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{lang === 'bn' ? 'বর্তমান' : 'Current'}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{lang === 'bn' ? 'খুচরা (৳)' : 'Retail (৳)'}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{lang === 'bn' ? 'পার্থক্য' : 'Change'}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{lang === 'bn' ? 'পাইকারি (৳)' : 'Wholesale (৳)'}</th>
                <th className="px-4 py-2.5 text-right font-semibold">{lang === 'bn' ? 'ডিলার (৳)' : 'Dealer (৳)'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ seed, currentBaseline, draft, diff, pct, isHighVariance, isChanged }) => (
                <tr
                  key={seed.id}
                  className={
                    isHighVariance
                      ? 'bg-up-soft/35'
                      : isChanged
                        ? 'bg-accent-soft/25'
                        : 'hover:bg-surface-subtle/40'
                  }
                >
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-ink">
                      {lang === 'bn' ? seed.banglaName : seed.product}
                      {seed.origin === 'imported' && (
                        <span className="ml-1.5 font-normal text-ink-muted">· Imported</span>
                      )}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {seed.id} · {lang === 'bn' ? seed.unitBn : seed.unit}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-muted">
                    {formatTaka(currentBaseline, { lang })}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      value={draft.retail}
                      onChange={(e) => updateRetail(seed.id, e.target.value)}
                      aria-label={`Retail price for ${seed.product}`}
                      className={`h-9 w-24 rounded-lg border bg-surface px-2.5 text-right font-mono text-xs font-semibold tabular-nums text-ink focus:outline-none focus:ring-2 ${
                        isHighVariance
                          ? 'border-up focus:border-up focus:ring-up/20'
                          : 'border-line focus:border-accent focus:ring-accent/20'
                      }`}
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {diff === 0 ? (
                      <span className="text-ink-muted">—</span>
                    ) : (
                      <span
                        className={`inline-flex items-center justify-end gap-1 font-semibold ${
                          isHighVariance || diff > 0 ? 'text-up' : 'text-down'
                        }`}
                      >
                        {isHighVariance && <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />}
                        {formatSignedTaka(diff, lang)} ({toLocaleDigits(pct.toFixed(1), lang)}%)
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      value={draft.wholesale}
                      onChange={(e) => updateTier(seed.id, 'wholesale', e.target.value)}
                      aria-label={`Wholesale price for ${seed.product}`}
                      className="h-9 w-24 rounded-lg border border-line bg-surface px-2.5 text-right font-mono text-xs tabular-nums text-ink focus:border-accent focus:outline-none"
                    />
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      value={draft.dealer}
                      onChange={(e) => updateTier(seed.id, 'dealer', e.target.value)}
                      aria-label={`Dealer price for ${seed.product}`}
                      className="h-9 w-24 rounded-lg border border-line bg-surface px-2.5 text-right font-mono text-xs tabular-nums text-ink focus:border-accent focus:outline-none"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Publish Bar */}
        <div className="flex flex-col gap-3 border-t border-line bg-surface-subtle/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            maxLength={240}
            value={publishNote}
            onChange={(e) => setPublishNote(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'প্রকাশের নোট (যেমন: সকালের পাইকারি আপডেট)'
                : 'Release note (e.g., Morning Karwan Bazar update)'
            }
            className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
          <button
            type="button"
            disabled={publishing || !canPublish}
            onClick={() => void handlePublish()}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50 whitespace-nowrap transition-opacity"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {publishing
                ? lang === 'bn'
                  ? 'প্রকাশ হচ্ছে…'
                  : 'Publishing…'
                : lang === 'bn'
                  ? `লাইভ প্রকাশ করুন (${toLocaleDigits(String(changedCount), 'bn')})`
                  : `Publish Live (${changedCount} changed)`}
            </span>
          </button>
        </div>
      </section>

      {/* Version History & Team Delegation */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Audit Trail / Rollback */}
        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <History className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>{lang === 'bn' ? 'প্রকাশিত ইতিহাস ও রোলব্যাক' : 'Audit Log & Rollback'}</span>
            </h3>
            <span className="text-xs text-ink-muted tabular-nums">
              {toLocaleDigits(String(history.length), lang)} {lang === 'bn' ? 'টি সংস্করণ' : 'versions'}
            </span>
          </div>

          {!canPublish ? (
            <p className="px-4 py-6 text-center text-xs text-ink-muted">
              {lang === 'bn'
                ? 'ইতিহাস দেখতে Admin বা Price Officer হিসেবে সাইন ইন করুন।'
                : 'Sign in as Admin or Price Officer to view audit history and rollback previous sheets.'}
            </p>
          ) : erpLoading ? (
            <p className="px-4 py-6 text-center text-xs text-ink-muted">
              {lang === 'bn' ? 'লোড হচ্ছে…' : 'Loading history…'}
            </p>
          ) : history.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-ink-muted">
              {lang === 'bn'
                ? 'এখনো কোনো দৈনিক শিট প্রকাশ করা হয়নি।'
                : 'No published sheets yet. Click Publish Live above to create version 1.'}
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {history.map((sheet, idx) => (
                <li key={sheet.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs sm:px-5">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-1.5 font-semibold text-ink tabular-nums">
                      <span>v{toLocaleDigits(String(sheet.version), lang)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sheet.effectiveDate}</span>
                      {idx === 0 && (
                        <span className="inline-flex items-center gap-1 text-accent">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          {lang === 'bn' ? 'বর্তমান' : 'Active'}
                        </span>
                      )}
                      {sheet.action === 'rollback' && (
                        <span className="text-up">· Rollback</span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-ink-muted">
                      {sheet.publishedByName} · {toLocaleDigits(String(sheet.changedCount), lang)}{' '}
                      {lang === 'bn' ? 'টি পরিবর্তন' : 'changes'} · {formatRelativeTime(sheet.publishedAtMs, lang)}
                      {sheet.note ? ` · ${sheet.note}` : ''}
                    </p>
                  </div>
                  {idx > 0 && (
                    <button
                      type="button"
                      disabled={rollingBackId === sheet.id}
                      onClick={() => void handleRollback(sheet)}
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-line px-2.5 text-xs font-semibold text-ink hover:bg-surface-subtle disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>{lang === 'bn' ? 'রোলব্যাক' : 'Restore'}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Staff Delegation (Admin) */}
        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Users className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>{lang === 'bn' ? 'স্টাফ অ্যাক্সেস ও দায়িত্ব' : 'Staff Roles & Delegation'}</span>
            </h3>
            <span className="text-xs text-ink-muted">RBAC</span>
          </div>

          <div className="space-y-3 p-4 sm:p-5">
            <div className="rounded-xl border border-line bg-surface-subtle/50 px-3.5 py-2.5 text-xs">
              <p className="font-semibold text-ink">Primary Owner (Admin)</p>
              <p className="mt-0.5 text-ink-muted">ayanagromartindltd@gmail.com</p>
            </div>

            {isAdmin && (
              <form onSubmit={handleAddRole} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <input
                  type="text"
                  required
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder={lang === 'bn' ? 'স্টাফের নাম' : 'Staff name'}
                  className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={newUid}
                  onChange={(e) => setNewUid(e.target.value)}
                  placeholder="Firebase User UID"
                  className="h-9 rounded-lg border border-line bg-surface px-2.5 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as 'price_officer' | 'admin')}
                  className="h-9 rounded-lg border border-line bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
                >
                  <option value="price_officer">Price Officer</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  type="submit"
                  disabled={roleBusy}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50 sm:col-span-3"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'bn' ? 'দায়িত্ব দিন' : 'Grant Access'}</span>
                </button>
              </form>
            )}

            {isAdmin && teamRoles.length > 0 && (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {teamRoles.map((member) => (
                  <li key={member.uid} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">
                        {member.label}{' '}
                        <span className="font-normal text-accent">· {member.role}</span>
                      </p>
                      <p className="truncate font-mono text-[11px] text-ink-muted">{member.uid}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onRemoveRole(member.uid)}
                      aria-label={`Remove ${member.label}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-up-soft hover:text-up"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {user && (
              <p className="text-[11px] text-ink-muted">
                {lang === 'bn' ? 'আপনার UID:' : 'Your UID:'}{' '}
                <code className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-ink">
                  {user.uid}
                </code>
              </p>
            )}
          </div>
        </section>
      </div>
        </>
      )}
    </div>
  );
}

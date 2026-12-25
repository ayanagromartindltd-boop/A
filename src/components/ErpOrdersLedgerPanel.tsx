import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  Plus,
  ReceiptText,
  Trash2,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { BANGLADESH_CITIES } from '../data/cities';
import type { CatalogSeedSummary } from '../data/marketRates';
import { toLocaleDigits } from '../i18n/translations';
import type {
  CityId,
  DealerAccount,
  DealerOrder,
  DealerOrderItem,
  Language,
  OrderStatus,
  PriceTier,
  PublishedPriceSheet,
} from '../types/market';
import { formatRelativeTime, formatTaka } from '../utils/format';

interface ErpOrdersLedgerPanelProps {
  lang: Language;
  seeds: CatalogSeedSummary[];
  publishedSheet: PublishedPriceSheet | null;
  dealers: DealerAccount[];
  orders: DealerOrder[];
  canEdit: boolean;
  isAdmin: boolean;
  loading: boolean;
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
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
  onToast: (message: string) => void;
}

function getTierUnitPrice(
  seed: CatalogSeedSummary,
  publishedSheet: PublishedPriceSheet | null,
  tier: PriceTier
): number {
  const pub = publishedSheet?.prices?.[seed.id];
  if (pub) return pub[tier];
  if (tier === 'wholesale') return Math.max(1, Math.round(seed.basePrice * 0.92));
  if (tier === 'dealer') return Math.max(1, Math.round(seed.basePrice * 0.95));
  return seed.basePrice;
}

export function ErpOrdersLedgerPanel({
  lang,
  seeds,
  publishedSheet,
  dealers,
  orders,
  canEdit,
  isAdmin,
  loading,
  onSaveDealer,
  onDeleteDealer,
  onCreateOrder,
  onRecordPayment,
  onUpdateStatus,
  onDeleteOrder,
  onToast,
}: ErpOrdersLedgerPanelProps) {
  const activeSeeds = useMemo(() => seeds.filter((s) => s.active), [seeds]);

  // Dealer form state
  const [dealerName, setDealerName] = useState('');
  const [dealerPhone, setDealerPhone] = useState('');
  const [dealerCity, setDealerCity] = useState<CityId>('dhaka');
  const [dealerMarket, setDealerMarket] = useState('');
  const [dealerTier, setDealerTier] = useState<PriceTier>('dealer');
  const [savingDealer, setSavingDealer] = useState(false);

  // Order builder state
  const [selectedDealerId, setSelectedDealerId] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [orderTier, setOrderTier] = useState<PriceTier>('dealer');
  const [pickProductId, setPickProductId] = useState(activeSeeds[0]?.id ?? '');
  const [pickQty, setPickQty] = useState('10');
  const [draftItems, setDraftItems] = useState<DealerOrderItem[]>([]);
  const [discount, setDiscount] = useState('0');
  const [paidNow, setPaidNow] = useState('0');
  const [orderNote, setOrderNote] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(() => {
    const totalSales = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.totalAmount, 0);
    const totalCollected = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.paidAmount, 0);
    return {
      totalSales,
      totalCollected,
      totalDue: Math.max(0, totalSales - totalCollected),
      activeDealers: dealers.length,
    };
  }, [orders, dealers]);

  const subtotal = draftItems.reduce((sum, it) => sum + it.lineTotal, 0);
  const discountNum = Math.max(0, Math.min(subtotal, Math.round(Number(discount) || 0)));
  const grandTotal = Math.max(0, subtotal - discountNum);

  const handleSelectDealer = (id: string) => {
    setSelectedDealerId(id);
    const found = dealers.find((d) => d.id === id);
    if (found) setOrderTier(found.tier);
  };

  const handleAddLine = () => {
    const seed = activeSeeds.find((s) => s.id === pickProductId) ?? activeSeeds[0];
    if (!seed) return;
    const qty = Math.max(0.5, Number(pickQty) || 1);
    const unitPrice = getTierUnitPrice(seed, publishedSheet, orderTier);
    const lineTotal = Math.round(qty * unitPrice);
    setDraftItems((prev) => [
      ...prev,
      {
        productId: seed.id,
        name: seed.product,
        qty,
        unit: seed.unitShort,
        unitPrice,
        lineTotal,
      },
    ]);
  };

  const handleSaveDealer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !dealerName.trim()) return;
    setError(null);
    setSavingDealer(true);
    try {
      const id = await onSaveDealer({
        name: dealerName,
        phone: dealerPhone,
        cityId: dealerCity,
        marketName: dealerMarket,
        tier: dealerTier,
      });
      setSelectedDealerId(id);
      setOrderTier(dealerTier);
      setDealerName('');
      setDealerPhone('');
      setDealerMarket('');
      onToast(lang === 'bn' ? 'ডিলার অ্যাকাউন্ট সংরক্ষিত হয়েছে।' : 'Dealer account added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save dealer.');
    } finally {
      setSavingDealer(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const dealer = dealers.find((d) => d.id === selectedDealerId);
    const finalName = dealer ? dealer.name : walkInName.trim();
    if (!finalName) {
      setError(lang === 'bn' ? 'ডিলার বা ক্রেতার নাম দিন।' : 'Select a dealer or enter buyer name.');
      return;
    }
    if (draftItems.length === 0) {
      setError(lang === 'bn' ? 'অন্তত একটি পণ্য যোগ করুন।' : 'Add at least one line item.');
      return;
    }
    setError(null);
    setCreatingOrder(true);
    try {
      const invoiceNo = await onCreateOrder({
        dealerId: dealer ? dealer.id : `walkin_${Date.now().toString(36)}`,
        dealerName: finalName,
        dealerPhone: dealer?.phone ?? '',
        tier: orderTier,
        items: draftItems,
        discount: discountNum,
        paidAmount: Math.max(0, Math.min(grandTotal, Math.round(Number(paidNow) || 0))),
        note: orderNote,
      });
      setDraftItems([]);
      setDiscount('0');
      setPaidNow('0');
      setOrderNote('');
      setWalkInName('');
      onToast(
        lang === 'bn'
          ? `ইনভয়েস ${invoiceNo} তৈরি হয়েছে।`
          : `Created invoice ${invoiceNo}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create order.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleCopyInvoice = async (order: DealerOrder) => {
    const lines = order.items.map(
      (it) => `- ${it.name}: ${it.qty} ${it.unit} × ৳${it.unitPrice} = ৳${it.lineTotal}`
    );
    const due = Math.max(0, order.totalAmount - order.paidAmount);
    const text = [
      `INVOICE ${order.invoiceNo}`,
      `Buyer: ${order.dealerName}${order.dealerPhone ? ` (${order.dealerPhone})` : ''}`,
      `Tier: ${order.tier.toUpperCase()} | Status: ${order.status.toUpperCase()}`,
      ...lines,
      `Subtotal: ৳${order.subtotal} | Discount: ৳${order.discount}`,
      `Total: ৳${order.totalAmount} | Paid: ৳${order.paidAmount} | Due: ৳${due}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(order.id);
      onToast(lang === 'bn' ? `${order.invoiceNo} কপি হয়েছে।` : `Copied ${order.invoiceNo}.`);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      onToast('Copy failed.');
    }
  };

  const handleExportOrdersCsv = () => {
    if (orders.length === 0) return;
    const header = [
      'InvoiceNo',
      'Dealer',
      'Phone',
      'Tier',
      'Items',
      'Subtotal_BDT',
      'Discount_BDT',
      'Total_BDT',
      'Paid_BDT',
      'Due_BDT',
      'PaymentStatus',
      'OrderStatus',
    ];
    const rows = orders.map((o) => {
      const due = Math.max(0, o.totalAmount - o.paidAmount);
      return [
        o.invoiceNo,
        `"${o.dealerName.replace(/"/g, '""')}"`,
        `"${o.dealerPhone}"`,
        o.tier,
        o.items.length,
        o.subtotal,
        o.discount,
        o.totalAmount,
        o.paidAmount,
        due,
        o.paymentStatus,
        o.status,
      ].join(',');
    });
    const csv = '\uFEFF' + [header.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dealer-orders-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast(lang === 'bn' ? 'অর্ডার লেজার CSV ডাউনলোড হয়েছে।' : 'Orders ledger CSV downloaded.');
  };

  if (!canEdit) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center">
        <Lock className="mx-auto h-7 w-7 text-ink-muted" aria-hidden="true" />
        <h3 className="mt-3 font-display text-base font-semibold text-ink">
          {lang === 'bn' ? 'স্টাফ-অনলি অর্ডার ও ডিলার লেজার' : 'Private Business Orders & Ledger'}
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-ink-muted">
          {lang === 'bn'
            ? 'ডিলারদের বাকি, ইনভয়েস ও অর্ডার দেখার জন্য Admin বা Price Officer হিসেবে সাইন ইন করুন।'
            : 'Sign in as Admin or a delegated Price Officer to create invoices, track dealer balances, and record payments.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Business KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">{lang === 'bn' ? 'মোট বিক্রয়' : 'Total Invoiced'}</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
            {formatTaka(summary.totalSales, { lang })}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">{lang === 'bn' ? 'মোট আদায়' : 'Collected'}</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-down">
            {formatTaka(summary.totalCollected, { lang })}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">{lang === 'bn' ? 'মোট বাকি' : 'Outstanding Due'}</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-up">
            {formatTaka(summary.totalDue, { lang })}
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs text-ink-muted">{lang === 'bn' ? 'ডিলার সংখ্যা' : 'Dealer Accounts'}</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
            {toLocaleDigits(String(summary.activeDealers), lang)}
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-up/30 bg-up-soft px-4 py-3 text-xs text-up">
          {error}
        </div>
      )}

      {/* Order Builder + Dealer Registration */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {/* Create Invoice / Order */}
        <form onSubmit={handleSubmitOrder} className="space-y-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <ReceiptText className="h-4 w-4 text-accent" aria-hidden="true" />
              <span>{lang === 'bn' ? 'নতুন অর্ডার / ইনভয়েস' : 'Create Order & Invoice'}</span>
            </h3>
            <span className="text-[11px] text-ink-muted">
              {lang === 'bn' ? 'লাইভ রেট স্বয়ংক্রিয়ভাবে যুক্ত হয়' : 'Auto-fills live tier prices'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <select
              value={selectedDealerId}
              onChange={(e) => handleSelectDealer(e.target.value)}
              className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="">{lang === 'bn' ? 'ওয়াক-ইন / নতুন ক্রেতা' : 'Walk-in / direct buyer'}</option>
              {dealers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.tier})
                </option>
              ))}
            </select>

            {!selectedDealerId && (
              <input
                type="text"
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder={lang === 'bn' ? 'ক্রেতার নাম' : 'Buyer name'}
                className="h-9 rounded-lg border border-line bg-surface-subtle/40 px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
              />
            )}

            <select
              value={orderTier}
              onChange={(e) => setOrderTier(e.target.value as PriceTier)}
              className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
            >
              <option value="dealer">{lang === 'bn' ? 'ডিলার দর' : 'Dealer Tier'}</option>
              <option value="wholesale">{lang === 'bn' ? 'পাইকারি দর' : 'Wholesale Tier'}</option>
              <option value="retail">{lang === 'bn' ? 'খুচরা দর' : 'Retail Tier'}</option>
            </select>
          </div>

          {/* Line item picker */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-subtle/40 p-2.5">
            <select
              value={pickProductId}
              onChange={(e) => setPickProductId(e.target.value)}
              className="h-9 min-w-[160px] flex-1 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              {activeSeeds.map((s) => (
                <option key={s.id} value={s.id}>
                  {lang === 'bn' ? s.banglaName : s.product} — ৳
                  {getTierUnitPrice(s, publishedSheet, orderTier)}/{s.unitShort}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0.5}
              step="0.5"
              value={pickQty}
              onChange={(e) => setPickQty(e.target.value)}
              className="h-9 w-20 rounded-lg border border-line bg-surface px-2 text-right font-mono text-xs text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddLine}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-ink px-3 text-xs font-semibold text-surface hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'bn' ? 'যোগ করুন' : 'Add'}</span>
            </button>
          </div>

          {draftItems.length > 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line text-xs">
              {draftItems.map((it, idx) => (
                <li key={`${it.productId}-${idx}`} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="truncate font-medium text-ink">
                    {it.name}{' '}
                    <span className="text-ink-muted">
                      ({it.qty} {it.unit} × ৳{it.unitPrice})
                    </span>
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-semibold tabular-nums text-ink">
                      {formatTaka(it.lineTotal, { lang })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftItems((p) => p.filter((_, i) => i !== idx))}
                      className="text-ink-muted hover:text-up"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="text-ink-muted">{lang === 'bn' ? 'ছাড় (৳)' : 'Discount (৳)'}</span>
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-2.5 font-mono text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-ink-muted">{lang === 'bn' ? 'নগদ জমা (৳)' : 'Paid now (৳)'}</span>
              <input
                type="number"
                min={0}
                value={paidNow}
                onChange={(e) => setPaidNow(e.target.value)}
                className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-2.5 font-mono text-ink focus:border-accent focus:outline-none"
              />
            </label>
            <div className="flex flex-col justify-end text-right">
              <p className="text-[11px] text-ink-muted">{lang === 'bn' ? 'মোট বিল' : 'Invoice Total'}</p>
              <p className="font-mono text-lg font-semibold tabular-nums text-ink">
                {formatTaka(grandTotal, { lang })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              placeholder={lang === 'bn' ? 'ডেলিভারি নোট (ঐচ্ছিক)' : 'Delivery note (optional)'}
              className="h-9 min-w-[160px] flex-1 rounded-lg border border-line bg-surface-subtle/40 px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={creatingOrder || draftItems.length === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50"
            >
              <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{creatingOrder ? 'Saving…' : lang === 'bn' ? 'ইনভয়েস তৈরি' : 'Issue Invoice'}</span>
            </button>
          </div>
        </form>

        {/* Dealer Accounts & Balances */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <h3 className="flex items-center gap-1.5 border-b border-line pb-2.5 text-sm font-semibold text-ink">
            <Wallet className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>{lang === 'bn' ? 'ডিলার ও বকেয়া খাতা' : 'Dealer Accounts & Dues'}</span>
          </h3>

          <form onSubmit={handleSaveDealer} className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={dealerName}
              onChange={(e) => setDealerName(e.target.value)}
              placeholder={lang === 'bn' ? 'ডিলারের নাম' : 'Dealer / shop name'}
              className="col-span-2 h-9 rounded-lg border border-line bg-surface-subtle/40 px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              value={dealerPhone}
              onChange={(e) => setDealerPhone(e.target.value)}
              placeholder={lang === 'bn' ? 'মোবাইল নম্বর' : 'Phone number'}
              className="h-9 rounded-lg border border-line bg-surface-subtle/40 px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
            <select
              value={dealerCity}
              onChange={(e) => setDealerCity(e.target.value as CityId)}
              className="h-9 rounded-lg border border-line bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
            >
              {BANGLADESH_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'bn' ? c.banglaName : c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={dealerMarket}
              onChange={(e) => setDealerMarket(e.target.value)}
              placeholder={lang === 'bn' ? 'বাজার / ঠিকানা' : 'Market / area'}
              className="h-9 rounded-lg border border-line bg-surface-subtle/40 px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            />
            <select
              value={dealerTier}
              onChange={(e) => setDealerTier(e.target.value as PriceTier)}
              className="h-9 rounded-lg border border-line bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="dealer">Dealer</option>
              <option value="wholesale">Wholesale</option>
              <option value="retail">Retail</option>
            </select>
            <button
              type="submit"
              disabled={savingDealer}
              className="col-span-2 inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-ink px-3 text-xs font-semibold text-surface hover:opacity-90 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'bn' ? 'ডিলার যুক্ত করুন' : 'Add Dealer'}</span>
            </button>
          </form>

          {dealers.length > 0 && (
            <ul className="max-h-[210px] divide-y divide-line overflow-y-auto rounded-xl border border-line text-xs">
              {dealers.map((d) => {
                const due = Math.max(0, d.totalBilled - d.totalPaid);
                return (
                  <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">
                        {d.name}{' '}
                        <span className="font-normal text-ink-muted">· {d.tier}</span>
                      </p>
                      <p className="truncate text-[11px] text-ink-muted">
                        {d.phone || d.marketName || d.cityId}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-right">
                      <div>
                        <p className={`font-mono font-semibold tabular-nums ${due > 0 ? 'text-up' : 'text-down'}`}>
                          {due > 0 ? formatTaka(due, { lang }) : lang === 'bn' ? 'পরিশোধিত' : 'Settled'}
                        </p>
                        <p className="text-[10px] text-ink-muted">{lang === 'bn' ? 'বাকি' : 'due'}</p>
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => void onDeleteDealer(d.id)}
                          aria-label={`Remove ${d.name}`}
                          className="text-ink-muted hover:text-up"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Orders & Invoices History */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
          <h3 className="text-sm font-semibold text-ink">
            {lang === 'bn' ? 'ইনভয়েস ও অর্ডার তালিকা' : 'Recent Orders & Invoices'} ({toLocaleDigits(String(orders.length), lang)})
          </h3>
          <button
            type="button"
            disabled={orders.length === 0}
            onClick={handleExportOrdersCsv}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-semibold text-ink hover:bg-surface-subtle disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'bn' ? 'CSV এক্সপোর্ট' : 'Export CSV'}</span>
          </button>
        </div>

        {loading ? (
          <p className="px-4 py-8 text-center text-xs text-ink-muted">Loading ledger…</p>
        ) : orders.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-ink-muted">
            {lang === 'bn' ? 'এখনো কোনো ইনভয়েস তৈরি হয়নি।' : 'No invoices issued yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-surface-subtle/60 text-ink-muted">
                  <th className="px-4 py-2.5 font-semibold">Invoice</th>
                  <th className="px-3 py-2.5 font-semibold">{lang === 'bn' ? 'ডিলার / ক্রেতা' : 'Buyer'}</th>
                  <th className="px-3 py-2.5 text-right font-semibold">{lang === 'bn' ? 'মোট' : 'Total'}</th>
                  <th className="px-3 py-2.5 text-right font-semibold">{lang === 'bn' ? 'বাকি' : 'Due'}</th>
                  <th className="px-3 py-2.5 font-semibold">{lang === 'bn' ? 'অবস্থা' : 'Status'}</th>
                  <th className="px-4 py-2.5 text-right font-semibold">{lang === 'bn' ? 'অ্যাকশন' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.map((order) => {
                  const due = Math.max(0, order.totalAmount - order.paidAmount);
                  return (
                    <tr key={order.id} className="hover:bg-surface-subtle/40">
                      <td className="px-4 py-2.5">
                        <p className="font-mono font-semibold text-ink">{order.invoiceNo}</p>
                        <p className="text-[11px] text-ink-muted">
                          {order.items.length} items · {formatRelativeTime(order.createdAtMs, lang)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-ink">{order.dealerName}</p>
                        <p className="text-[11px] text-ink-muted">{order.tier}</p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-ink">
                        {formatTaka(order.totalAmount, { lang })}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                        <span className={due > 0 ? 'text-up' : 'text-down'}>
                          {due > 0 ? formatTaka(due, { lang }) : lang === 'bn' ? 'পেইড' : 'Paid'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={order.status}
                          onChange={(e) => void onUpdateStatus(order.id, e.target.value as OrderStatus)}
                          className="h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink focus:border-accent focus:outline-none"
                        >
                          <option value="pending">Pending</option>
                          <option value="dispatched">Dispatched</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {due > 0 && (
                            <button
                              type="button"
                              onClick={() => void onRecordPayment(order, due)}
                              className="h-8 rounded-lg border border-down/40 bg-down-soft px-2.5 text-[11px] font-semibold text-down hover:opacity-90"
                            >
                              {lang === 'bn' ? 'পরিশোধ' : 'Mark paid'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopyInvoice(order)}
                            title="Copy invoice"
                            aria-label={`Copy ${order.invoiceNo}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
                          >
                            {copiedId === order.id ? (
                              <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => void onDeleteOrder(order.id)}
                              aria-label={`Delete ${order.invoiceNo}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-up-soft hover:text-up"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
        )}
      </section>
    </div>
  );
}

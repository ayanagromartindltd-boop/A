import { useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  Copy,
  MessageCircle,
  Send,
  Trash2,
} from 'lucide-react';
import type { CatalogSeedSummary } from '../data/marketRates';
import { toLocaleDigits } from '../i18n/translations';
import type {
  AlertBroadcast,
  Language,
  PublishedPriceSheet,
} from '../types/market';
import { formatRelativeTime, formatTaka } from '../utils/format';

interface ErpAlertsPanelProps {
  lang: Language;
  seeds: CatalogSeedSummary[];
  publishedSheet: PublishedPriceSheet | null;
  broadcasts: AlertBroadcast[];
  canEdit: boolean;
  isAdmin: boolean;
  onPublishBroadcast: (input: {
    title: string;
    message: string;
    effectiveDate: string;
    droppedItems: AlertBroadcast['droppedItems'];
  }) => Promise<void>;
  onDeleteBroadcast: (alertId: string) => Promise<void>;
  onToast: (message: string) => void;
}

export function ErpAlertsPanel({
  lang,
  seeds,
  publishedSheet,
  broadcasts,
  canEdit,
  isAdmin,
  onPublishBroadcast,
  onDeleteBroadcast,
  onToast,
}: ErpAlertsPanelProps) {
  const todayDrops = useMemo(() => {
    if (!publishedSheet) return [];
    const list: AlertBroadcast['droppedItems'] = [];
    for (const s of seeds) {
      const pub = publishedSheet.prices[s.id];
      if (!pub) continue;
      if (pub.retail < pub.previousRetail) {
        list.push({
          productId: s.id,
          name: lang === 'bn' ? s.banglaName : s.product,
          fromPrice: pub.previousRetail,
          toPrice: pub.retail,
        });
      }
    }
    return list.sort((a, b) => (b.fromPrice - b.toPrice) - (a.fromPrice - a.toPrice));
  }, [seeds, publishedSheet, lang]);

  const effectiveDate = publishedSheet?.effectiveDate || new Date().toISOString().slice(0, 10);

  const defaultMessage = useMemo(() => {
    if (todayDrops.length === 0) {
      return lang === 'bn'
        ? `আজকের (${effectiveDate}) হালনাগাদ বাজার দর এখন লাইভ! সব পণ্যের নতুন দাম দেখুন।`
        : `Official Market Rates (${effectiveDate}) are now live across all 8 cities.`;
    }
    const topLines = todayDrops
      .slice(0, 6)
      .map((d) => `• ${d.name}: ৳${d.fromPrice} → ৳${d.toPrice}`)
      .join('\n');
    return lang === 'bn'
      ? `আজ (${effectiveDate}) ${toLocaleDigits(String(todayDrops.length), 'bn')}টি পণ্যের দাম কমেছে:\n${topLines}`
      : `Price drops today (${effectiveDate}) on ${todayDrops.length} items:\n${topLines}`;
  }, [todayDrops, effectiveDate, lang]);

  const [title, setTitle] = useState(
    lang === 'bn' ? 'আজকের দাম কমার আপডেট' : 'Today’s Price Drop Alert'
  );
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notifState, setNotifState] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const activeMessage = message.trim() || defaultMessage;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${title}\n\n${activeMessage}`)}`;

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onToast(lang === 'bn' ? 'এই ব্রাউজার নোটিফিকেশন সাপোর্ট করে না।' : 'Browser notifications are not supported here.');
      return;
    }
    const result = await Notification.requestPermission();
    setNotifState(result);
    if (result === 'granted') {
      onToast(lang === 'bn' ? 'ব্রাউজার অ্যালার্ট চালু হয়েছে!' : 'Browser price alerts enabled.');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${title}\n\n${activeMessage}`);
      setCopied(true);
      onToast(lang === 'bn' ? 'মেসেজ কপি হয়েছে।' : 'Broadcast message copied.');
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      onToast('Copy failed.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSending(true);
    try {
      await onPublishBroadcast({
        title: title.trim() || 'Daily Price Update',
        message: activeMessage,
        effectiveDate,
        droppedItems: todayDrops,
      });
      setMessage('');
      onToast(
        lang === 'bn'
          ? 'প্রাইস অ্যালার্ট সব ক্রেতার জন্য প্রকাশিত হয়েছে।'
          : 'Price drop alert broadcast published live.'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Broadcast failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Browser Push Opt-In */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 sm:px-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-down-soft text-down">
            <BellRing className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">
              {lang === 'bn' ? 'স্বয়ংক্রিয় ব্রাউজার প্রাইস অ্যালার্ট' : 'Instant Browser Price Alerts'}
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              {lang === 'bn'
                ? 'আপনার সেট করা টার্গেট দামে কোনো পণ্য পৌঁছালেই সাথে সাথে নোটিফিকেশন পান।'
                : 'Notify this device immediately whenever any watched product hits your target price.'}
            </p>
          </div>
        </div>
        {notifState === 'granted' ? (
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-down-soft px-3 py-2 text-xs font-semibold text-down">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'bn' ? 'চালু আছে' : 'Enabled'}</span>
          </span>
        ) : notifState === 'denied' ? (
          <span className="text-xs font-medium text-ink-muted">
            {lang === 'bn' ? 'ব্রাউজারে ব্লক করা' : 'Blocked in browser'}
          </span>
        ) : notifState === 'unsupported' ? (
          <span className="text-xs text-ink-muted">Unavailable</span>
        ) : (
          <button
            type="button"
            onClick={() => void handleRequestNotifications()}
            className="min-h-[38px] rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-95 whitespace-nowrap"
          >
            {lang === 'bn' ? 'অ্যালার্ট চালু করুন' : 'Enable Alerts'}
          </button>
        )}
      </section>

      {/* Broadcast Composer */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={handleSend} className="space-y-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-line pb-2.5">
            <h3 className="text-sm font-semibold text-ink">
              {lang === 'bn' ? 'দাম কমার বার্তা পাঠান (WhatsApp / App)' : 'Compose Price Drop Broadcast'}
            </h3>
            <span className="text-xs font-semibold text-down tabular-nums">
              {toLocaleDigits(String(todayDrops.length), lang)} {lang === 'bn' ? 'টি কমেছে' : 'drops'}
            </span>
          </div>

          <input
            type="text"
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={lang === 'bn' ? 'শিরোনাম' : 'Alert headline'}
            className="h-9 w-full rounded-lg border border-line bg-surface-subtle/40 px-3 text-xs font-medium text-ink focus:border-accent focus:outline-none"
          />

          <textarea
            rows={5}
            maxLength={500}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={defaultMessage}
            className="w-full rounded-xl border border-line bg-surface-subtle/40 p-3 text-xs text-ink placeholder:text-ink-muted/80 focus:border-accent focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line px-3 text-xs font-semibold text-ink hover:bg-surface-subtle"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{lang === 'bn' ? 'মেসেজ কপি' : 'Copy SMS/Text'}</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-down/40 bg-down-soft px-3 text-xs font-semibold text-down hover:opacity-90"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'bn' ? 'WhatsApp শেয়ার' : 'Share on WhatsApp'}</span>
            </a>
            {canEdit && (
              <button
                type="submit"
                disabled={sending}
                className="ml-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink hover:opacity-95 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{sending ? 'Sending…' : lang === 'bn' ? 'অ্যাপে প্রকাশ' : 'Broadcast Live'}</span>
              </button>
            )}
          </div>
        </form>

        {/* Live Broadcast Feed */}
        <section className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
            <h3 className="text-sm font-semibold text-ink">
              {lang === 'bn' ? 'সাম্প্রতিক প্রাইস অ্যালার্ট' : 'Live Broadcast Feed'}
            </h3>
            <span className="text-xs text-ink-muted tabular-nums">
              {toLocaleDigits(String(broadcasts.length), lang)}
            </span>
          </div>

          {broadcasts.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-ink-muted">
              {lang === 'bn' ? 'এখনো কোনো ব্রডকাস্ট পাঠানো হয়নি।' : 'No official price alerts broadcast yet.'}
            </p>
          ) : (
            <ul className="max-h-[320px] divide-y divide-line overflow-y-auto">
              {broadcasts.map((item) => (
                <li key={item.id} className="space-y-1.5 px-4 py-3 text-xs sm:px-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{item.title}</p>
                      <p className="text-[11px] text-ink-muted">
                        {item.effectiveDate} · {item.createdByName} · {formatRelativeTime(item.createdAtMs, lang)}
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void onDeleteBroadcast(item.id)}
                        aria-label="Delete broadcast"
                        className="text-ink-muted hover:text-up"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <p className="whitespace-pre-line text-ink-muted">{item.message}</p>
                  {item.droppedItems.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {item.droppedItems.slice(0, 4).map((d) => (
                        <span
                          key={`${item.id}-${d.productId}`}
                          className="rounded-md bg-down-soft px-2 py-0.5 text-[11px] font-medium text-down tabular-nums"
                        >
                          {d.name}: {formatTaka(d.fromPrice, { lang })} → {formatTaka(d.toPrice, { lang })}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

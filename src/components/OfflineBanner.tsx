import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { Language } from '../types/market';

interface OfflineBannerProps {
  lang: Language;
}

export function OfflineBanner({ lang }: OfflineBannerProps) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-surface-subtle px-4 py-2.5 text-xs font-medium text-ink"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
      <span>
        {lang === 'bn'
          ? 'অফলাইন মোড — সংরক্ষিত ও ক্যাশ করা বাজার দর দেখানো হচ্ছে।'
          : 'Offline mode — showing cached prices and your saved list.'}
      </span>
    </div>
  );
}

import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/market';

interface PWAInstallButtonProps {
  lang: Language;
}

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-accent-soft px-3 text-xs font-semibold text-accent hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-opacity"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{lang === 'bn' ? 'অ্যাপ ইনস্টল' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-accent-soft px-3 text-xs font-semibold text-accent hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-opacity"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{lang === 'bn' ? 'হোমে যোগ করুন' : 'Install App'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'bn' ? 'আইফোনে ইনস্টল করুন' : 'Install on iPhone or iPad'}
          >
            <div className="animate-sheet-in w-full max-w-sm rounded-2xl border border-line bg-surface p-5 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-lg font-semibold text-ink">
                  {lang === 'bn' ? 'আইফোনে অ্যাপ যোগ করুন' : 'Add to iPhone Home Screen'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-3 space-y-2.5 text-sm text-ink-muted">
                <li className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-xs font-semibold text-ink">
                    1
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {lang === 'bn' ? 'সাফারির নিচে' : 'Tap the'}
                    <Share className="inline h-3.5 w-3.5 text-ink" aria-hidden="true" />
                    <strong className="text-ink">
                      {lang === 'bn' ? 'Share' : 'Share'}
                    </strong>
                    {lang === 'bn' ? 'বাটনে ট্যাপ করুন।' : 'button in Safari.'}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-xs font-semibold text-ink">
                    2
                  </span>
                  <span>
                    {lang === 'bn' ? 'নিচে স্ক্রল করে' : 'Scroll down and tap'}{' '}
                    <strong className="text-ink">
                      {lang === 'bn' ? 'Add to Home Screen' : 'Add to Home Screen'}
                    </strong>
                    {lang === 'bn' ? '।' : '.'}
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 flex min-h-[42px] w-full items-center justify-center rounded-xl bg-accent text-sm font-semibold text-accent-ink hover:opacity-95"
              >
                {lang === 'bn' ? 'বুঝেছি' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

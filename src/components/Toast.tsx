import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface ToastPayload {
  message: string;
  action?: {
    label: string;
    onPress: () => void;
  };
  durationMs?: number;
}

interface ActiveToast extends ToastPayload {
  id: number;
}

interface ToastContextValue {
  show: (payload: ToastPayload) => void;
  dismiss: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const timerRef = useRef<number | null>(null);
  const idRef = useRef(0);

  const dismiss = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const show = useCallback(
    (payload: ToastPayload) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      const nextId = ++idRef.current;
      setToast({ ...payload, id: nextId });
      timerRef.current = window.setTimeout(() => {
        setToast((curr) => (curr && curr.id === nextId ? null : curr));
        timerRef.current = null;
      }, payload.durationMs ?? 4200);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return (
    <ToastContext.Provider value={{ show, dismiss }}>
      {children}
      {toast && (
        <div
          className="fixed bottom-20 left-4 right-4 z-50 flex justify-center pointer-events-none lg:bottom-6 lg:left-auto lg:right-6"
          role="status"
          aria-live="polite"
        >
          <div
            key={toast.id}
            className="animate-toast-in pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-xl bg-ink px-4 py-3 text-surface shadow-lg"
          >
            <span className="text-sm font-medium leading-snug">{toast.message}</span>
            <div className="flex shrink-0 items-center gap-1">
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onPress();
                    dismiss();
                  }}
                  className="min-h-[36px] rounded-lg px-3 text-sm font-semibold text-[#7ae0b8] dark:text-[#0c5c3f] hover:bg-surface/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent whitespace-nowrap shrink-0 transition-colors"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dismiss notification"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-surface/70 hover:bg-surface/10 hover:text-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

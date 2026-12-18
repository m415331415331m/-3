import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-20 end-4 z-[70] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((item) => {
        const styles =
          item.kind === 'error'
            ? 'bg-red-50 dark:bg-red-950/90 border-red-300 dark:border-red-800 text-red-900 dark:text-red-100'
            : item.kind === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
              : 'bg-white dark:bg-[#1E222A] border-amber-300 dark:border-amber-700/60 text-stone-900 dark:text-stone-100';

        const Icon = item.kind === 'error' ? AlertTriangle : item.kind === 'success' ? CheckCircle2 : Info;

        return (
          <div
            key={item.id}
            className={`wesal-toast-enter pointer-events-auto rounded-xl border px-3.5 py-3 shadow-lg backdrop-blur flex items-start gap-2.5 text-xs font-medium ${styles}`}
          >
            <Icon className="w-4 h-4 shrink-0 mt-0.5 text-[#C59B27]" />
            <span className="flex-1 leading-relaxed">{item.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              aria-label="Dismiss toast"
              className="opacity-65 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

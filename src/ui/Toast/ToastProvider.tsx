import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Toast, type ToastTone } from './Toast';
import styles from './Toast.module.css';

/** How long a toast stays up (DESIGN_STYLE.md §9). */
export const TOAST_MS = 4000;
/** At most this many slips at once; the rest wait their turn. */
export const MAX_VISIBLE_TOASTS = 3;

interface QueuedToast {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastApi {
  show: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export interface ToastProviderProps {
  children: ReactNode;
  /**
   * Beyond the visible limit: 'queue' (default) makes new toasts wait their
   * turn; 'dropOldest' drops the oldest so the newest news shows at once
   * (the table, where a stale toast is worse than none).
   */
  overflow?: 'queue' | 'dropOldest';
}

/** Shows queued toasts in a polite live region. */
export function ToastProvider({ children, overflow = 'queue' }: ToastProviderProps) {
  const [toasts, setToasts] = useState<QueuedToast[]>([]);
  const nextId = useRef(1);

  const show = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = nextId.current++;
      setToasts((list) => {
        const next = [...list, { id, message, tone }];
        return overflow === 'dropOldest' ? next.slice(-MAX_VISIBLE_TOASTS) : next;
      });
    },
    [overflow],
  );

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const visible = toasts.slice(0, MAX_VISIBLE_TOASTS);
  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.region} role="status" aria-live="polite">
        {visible.map((toast) => (
          <TimedToast key={toast.id} toast={toast} onDone={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function TimedToast({ toast, onDone }: { toast: QueuedToast; onDone: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDone(toast.id), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast.id, onDone]);
  return <Toast message={toast.message} tone={toast.tone} onDismiss={() => onDone(toast.id)} />;
}

/** Queue a toast from anywhere under <ToastProvider>. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}

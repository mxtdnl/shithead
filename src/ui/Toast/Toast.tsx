import { X } from 'lucide-react';
import styles from './Toast.module.css';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastProps {
  message: string;
  tone?: ToastTone;
  onDismiss?: () => void;
}

/** One parchment slip. Never the sole carrier of game-critical information. */
export function Toast({ message, tone = 'info', onDismiss }: ToastProps) {
  return (
    <div
      className={[styles.toast, tone !== 'info' ? styles[tone] : ''].filter(Boolean).join(' ')}
      data-tone={tone}
    >
      <p className={styles.message}>{message}</p>
      {onDismiss && (
        <button type="button" className={styles.dismiss} aria-label="Dismiss" onClick={onDismiss}>
          <X strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

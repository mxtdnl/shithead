import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) =>
      !el.hasAttribute('inert') &&
      el.getAttribute('aria-hidden') !== 'true' &&
      el.getAttribute('tabindex') !== '-1',
  );
}

interface DialogOptions {
  /** Whether the dialog is mounted and modal. */
  active: boolean;
  /** Called on Escape when dismissible. */
  onDismiss?: () => void;
  dismissible: boolean;
}

/**
 * Modal behaviour for dialogs, drawers and sheets: moves focus in on open,
 * keeps Tab inside, closes on Escape when dismissible, and returns focus to
 * whatever had it before when the dialog closes.
 */
export function useDialog(
  ref: RefObject<HTMLElement | null>,
  { active, onDismiss, dismissible }: DialogOptions,
) {
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });

  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const first =
      root.querySelector<HTMLElement>('[data-autofocus]') ?? focusableWithin(root)[0] ?? root;
    first.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (!root) return;
      if (event.key === 'Escape') {
        if (dismissible) {
          event.stopPropagation();
          dismissRef.current?.();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusableWithin(root);
      if (items.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const firstItem = items[0] as HTMLElement;
      const lastItem = items[items.length - 1] as HTMLElement;
      const current = document.activeElement;
      if (event.shiftKey && (current === firstItem || !root.contains(current))) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && (current === lastItem || !root.contains(current))) {
        event.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previous && previous.isConnected) previous.focus();
    };
  }, [active, dismissible, ref]);
}

import styles from './UnreadBadge.module.css';

/** Ember count of unread messages; hidden from screen readers (the control's label says it). */
export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={[styles.badge, className ?? ''].filter(Boolean).join(' ')}
      aria-hidden="true"
      data-testid="unread-badge"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

/** "Chat" → "Chat, 3 unread". */
export function withUnread(label: string, count: number): string {
  return count > 0 ? `${label}, ${count} unread` : label;
}

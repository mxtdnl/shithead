import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'ember' | 'paper';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** Shows a spinner, sets aria-busy and ignores clicks; the label stays readable. */
  loading?: boolean;
  /** A lucide-react icon shown before the label. */
  icon?: ReactNode;
  fullWidth?: boolean;
  /** Forces the hover or pressed look. For the styleguide only. */
  appearance?: 'hover' | 'pressed';
}

/** Brass, oak, claret, ghost, ember or paper button (DESIGN_STYLE.md §9). */
export function Button({
  variant = 'primary',
  loading = false,
  icon,
  fullWidth = false,
  appearance,
  className,
  children,
  onClick,
  type = 'button',
  ...rest
}: ButtonProps) {
  const classes = [
    styles.button,
    styles[variant],
    fullWidth ? styles.fullWidth : '',
    appearance ? styles[appearance] : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      {...rest}
      type={type}
      className={classes}
      aria-busy={loading || undefined}
      aria-disabled={loading || rest['aria-disabled'] || undefined}
      onClick={(event) => {
        if (loading) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    >
      {loading ? (
        <LoaderCircle className={styles.spinner} strokeWidth={1.75} aria-hidden="true" />
      ) : (
        icon && (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        )
      )}
      {children}
    </button>
  );
}

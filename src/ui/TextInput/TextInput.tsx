import { useId, type InputHTMLAttributes } from 'react';
import styles from './TextInput.module.css';

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  /** Always shown above the field; never placeholder-only. */
  label: string;
  hint?: string;
  error?: string;
  /** The surface the field sits on, which sets the label and error colours. */
  surface?: 'wood' | 'paper';
  id?: string;
}

/** Parchment text field with a visible label, optional hint and error text (DESIGN_STYLE.md §9). */
export function TextInput({
  label,
  hint,
  error,
  surface = 'wood',
  id,
  className,
  type = 'text',
  ...rest
}: TextInputProps) {
  const autoId = useId();
  const inputId = id ?? `input${autoId}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={[styles.field, styles[surface], className ?? ''].filter(Boolean).join(' ')}>
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      <input
        {...rest}
        id={inputId}
        type={type}
        className={styles.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      />
      {error && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}

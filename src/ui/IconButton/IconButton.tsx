import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import styles from './IconButton.module.css';

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'children'
> {
  /** Accessible name; required because the button has no visible text. */
  label: string;
  /** A lucide-react icon (stroke 1.75) or one from src/ui/icons. */
  icon: ReactNode;
  /** Forces the hover look. For the styleguide only. */
  appearance?: 'hover';
  ref?: Ref<HTMLButtonElement>;
}

/** A 44px brass disc holding one icon. */
export function IconButton({
  label,
  icon,
  appearance,
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  const classes = [styles.iconButton, appearance ? styles[appearance] : '', className ?? '']
    .filter(Boolean)
    .join(' ');
  return (
    <button
      {...rest}
      type={type}
      className={classes}
      aria-label={label}
      title={rest.title ?? label}
    >
      {icon}
    </button>
  );
}

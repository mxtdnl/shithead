import { X } from 'lucide-react';
import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from '../IconButton/IconButton';
import { useDialog } from '../overlay/useDialog';
import styles from './Modal.module.css';

export interface ModalProps {
  open: boolean;
  title: string;
  children: ReactNode;
  /** Buttons along the bottom edge. */
  actions?: ReactNode;
  /** Called by Escape, the close button and the scrim. */
  onClose?: () => void;
  /** When false, Escape and the scrim do nothing and there is no close button. */
  dismissible?: boolean;
  /** Renders in place, without scrim, portal or focus trap. For the styleguide only. */
  inline?: boolean;
}

/** A parchment dialog in an oak frame; focus-trapped (DESIGN_STYLE.md §9). */
export function Modal({
  open,
  title,
  children,
  actions,
  onClose,
  dismissible = true,
  inline = false,
}: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = `modal-title${useId()}`;
  useDialog(ref, { active: open && !inline, onDismiss: onClose, dismissible });

  if (!open) return null;

  const panel = (
    <div
      ref={ref}
      className={styles.modal}
      role="dialog"
      aria-modal={inline ? undefined : true}
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {dismissible && onClose && (
          <IconButton
            label="Close"
            icon={<X strokeWidth={1.75} aria-hidden="true" />}
            onClick={onClose}
          />
        )}
      </div>
      <div className={styles.body}>{children}</div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );

  if (inline) return panel;

  return createPortal(
    // The scrim is a mouse convenience; Escape and the close button are the accessible routes.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      className={styles.scrim}
      onClick={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose?.();
      }}
    >
      {panel}
    </div>,
    document.body,
  );
}

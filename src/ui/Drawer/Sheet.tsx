import { X } from 'lucide-react';
import { useId, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from '../IconButton/IconButton';
import { useDialog } from '../overlay/useDialog';
import styles from './Sheet.module.css';

/** Dragging the handle this far towards the edge closes the sheet. */
const DRAG_CLOSE_PX = 96;

export interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Renders in place, without scrim, portal or focus trap. For the styleguide only. */
  inline?: boolean;
}

interface BaseProps extends SheetProps {
  placement: 'right' | 'bottom';
  /** Hides the visible title (tabs name the content instead); it still names the dialog. */
  hideTitle?: boolean;
}

/** Shared oak panel behind Drawer and BottomSheet: focus trap, Escape, drag handle, close button. */
export function Sheet({
  open,
  title,
  onClose,
  children,
  inline = false,
  placement,
  hideTitle = false,
}: BaseProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = `sheet-title${useId()}`;
  const [drag, setDrag] = useState<{ start: number; offset: number } | null>(null);
  useDialog(ref, { active: open && !inline, onDismiss: onClose, dismissible: true });

  if (!open) return null;

  const axis = placement === 'right' ? 'clientX' : 'clientY';
  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDrag({ start: event[axis], offset: 0 });
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (drag) setDrag({ ...drag, offset: Math.max(0, event[axis] - drag.start) });
  };
  const onPointerUp = () => {
    if (drag && drag.offset > DRAG_CLOSE_PX) onClose();
    setDrag(null);
  };
  const translate =
    drag && drag.offset > 0
      ? {
          transform:
            placement === 'right' ? `translateX(${drag.offset}px)` : `translateY(${drag.offset}px)`,
        }
      : undefined;

  const handle = (
    <button
      type="button"
      className={styles.handle}
      aria-label={`Close ${title}`}
      tabIndex={-1}
      onClick={() => {
        if (!drag) onClose();
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
    />
  );

  const panel = (
    <div
      ref={ref}
      className={[
        styles.sheet,
        styles[placement],
        inline ? styles.inline : styles.portal,
        drag ? styles.dragging : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={translate}
      role="dialog"
      aria-modal={inline ? undefined : true}
      aria-labelledby={titleId}
      tabIndex={-1}
    >
      {handle}
      <div className={styles.content}>
        <div className={styles.header}>
          <h2 id={titleId} className={hideTitle ? 'visually-hidden' : styles.title}>
            {title}
          </h2>
          <IconButton
            label="Close"
            icon={<X strokeWidth={1.75} aria-hidden="true" />}
            onClick={onClose}
          />
        </div>
        {children}
      </div>
    </div>
  );

  if (inline) return panel;

  return createPortal(
    <>
      <div className={styles.scrim} aria-hidden="true" onClick={onClose} />
      {panel}
    </>,
    document.body,
  );
}

export { styles as sheetStyles };

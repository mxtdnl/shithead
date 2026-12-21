import { Sheet, sheetStyles, type SheetProps } from './Sheet';

/** Oak drawer from the right edge: the tablet home of the chalkboard and chat. */
export function Drawer({ children, ...props }: SheetProps) {
  return (
    <Sheet {...props} placement="right">
      {/* The body scrolls, so it takes focus for keyboard scrolling (WCAG 2.1.1). */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className={sheetStyles.body} role="region" aria-label={props.title} tabIndex={0}>
        {children}
      </div>
    </Sheet>
  );
}

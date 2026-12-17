import { Sheet, sheetStyles, type SheetProps } from './Sheet';

/** Oak drawer from the right edge: the tablet home of the chalkboard and chat. */
export function Drawer({ children, ...props }: SheetProps) {
  return (
    <Sheet {...props} placement="right">
      <div className={sheetStyles.body}>{children}</div>
    </Sheet>
  );
}

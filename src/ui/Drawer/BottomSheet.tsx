import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Sheet, sheetStyles, type SheetProps } from './Sheet';

export interface SheetTab {
  id: string;
  label: string;
  content: ReactNode;
  /** Extra words for the tab's accessible name, e.g. "3 unread". */
  description?: string;
  /** Drawn after the label, e.g. an unread badge. */
  adornment?: ReactNode;
}

export interface BottomSheetProps extends Omit<SheetProps, 'children'> {
  /** Tabs across the top, e.g. Scores and Chat. */
  tabs: readonly SheetTab[];
  initialTab?: string;
  /** Controlled: the open tab. */
  activeTab?: string;
  onTabChange?: (id: string) => void;
}

/** Oak sheet from the bottom edge with tabs: the phone home of the chalkboard and chat. */
export function BottomSheet({
  tabs,
  initialTab,
  activeTab,
  onTabChange,
  ...props
}: BottomSheetProps) {
  const [own, setOwn] = useState(initialTab ?? tabs[0]?.id);
  const active = activeTab ?? own;
  const setActive = (id: string) => {
    setOwn(id);
    onTabChange?.(id);
  };
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const base = useId();
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = tabs.findIndex((tab) => tab.id === current?.id);
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    setActive(tab.id);
    tabRefs.current[tab.id]?.focus();
  }

  return (
    <Sheet {...props} placement="bottom" hideTitle={tabs.length > 1}>
      <div className={sheetStyles.tabs} role="tablist" aria-label={props.title}>
        {tabs.map((tab) => {
          const selected = tab.id === current?.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              className={sheetStyles.tab}
              onClick={() => setActive(tab.id)}
              onKeyDown={onKeyDown}
              aria-label={tab.description ? `${tab.label}, ${tab.description}` : undefined}
            >
              {tab.label}
              {tab.adornment}
            </button>
          );
        })}
      </div>
      {current && (
        <div
          role="tabpanel"
          id={`${base}-panel-${current.id}`}
          aria-labelledby={`${base}-tab-${current.id}`}
          tabIndex={0}
          className={`${sheetStyles.body} ${sheetStyles.tabPanel}`}
        >
          {current.content}
        </div>
      )}
    </Sheet>
  );
}

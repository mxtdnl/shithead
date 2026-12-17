import { IconBase, type IconProps } from './Icon';

/* Emblems and power marks drawn on a 24px grid (DESIGN_STYLE.md §8.1, §10). */

/** Jack emblem: a foaming pint tankard. */
export function TankardIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 8h10v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
      <path d="M15 10.5h2.25a2.25 2.25 0 0 1 2.25 2.25v2a2.25 2.25 0 0 1-2.25 2.25H15" />
      <path d="M4.5 8c0-1.7 1.3-2.9 2.9-2.9.6-1.2 1.8-2.1 3.3-2.1 1.5 0 2.7.9 3.2 2.1 1.5.1 2.6 1.3 2.6 2.9" />
      <path d="M8.5 11.5v6M11.5 11.5v6" />
    </IconBase>
  );
}

/** Queen emblem: a rose on a leafed stem. */
export function RoseIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 2.75c3.3 0 6 2.4 6 5.5S15.3 13.5 12 13.5 6 11.35 6 8.25s2.7-5.5 6-5.5z" />
      <path d="M12 5.75c1.5 0 2.6 1 2.6 2.3s-1.1 2.3-2.6 2.3-2.4-.9-2.4-2c0-.9.7-1.6 1.6-1.6" />
      <path d="M12 13.5v8" />
      <path d="M12 18.5c-1.2-1.8-3.2-2.4-5-2 .6 1.8 2.6 2.8 5 2z" />
      <path d="M12 16.75c1.2-1.6 3-2.1 4.6-1.7-.6 1.6-2.4 2.4-4.6 1.7z" />
    </IconBase>
  );
}

/** King emblem: a three-pointed crown on a band. */
export function CrownIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 17 2.75 7.5l5 4L12 4.5l4.25 7 5-4L20 17z" />
      <path d="M4 20.25h16" />
      <circle cx="12" cy="13.75" r="1" />
      <circle cx="7.5" cy="14.5" r=".75" />
      <circle cx="16.5" cy="14.5" r=".75" />
    </IconBase>
  );
}

/** The hearth flame: card-back medallion and burn counter. */
export function HearthFlameIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 2.5c.6 3-1.6 4.7-3.2 6.6C7.3 10.9 6 12.6 6 15c0 3.3 2.7 5.75 6 5.75s6-2.45 6-5.75c0-2.2-1-3.9-2.2-5.2.1 1.6-.6 2.9-1.8 3.4.4-3.9-.9-7.3-2-9.75z" />
      <path d="M12 20.75c-1.7 0-3-1.3-3-2.9 0-1.8 1.6-2.9 2.4-4.4.9 1.2 3.6 2.7 3.6 4.4 0 1.6-1.3 2.9-3 2.9z" />
      <path d="M4.5 22.25h15" />
    </IconBase>
  );
}

/** Power mark for 2: a circular arrow (reset). */
export function PowerResetIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 3.5v4.25h-4.25" />
    </IconBase>
  );
}

/** Power mark for 3: a dashed circle (invisible). */
export function PowerInvisibleIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8" strokeDasharray="3.1 3.2" />
    </IconBase>
  );
}

/** Power mark for 7: a down chevron (7 or lower). */
export function PowerSevenIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 8.5l7 7 7-7" strokeWidth={2.25} />
    </IconBase>
  );
}

/** Power mark for 10: a flame (burn). */
export function PowerBurnIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 2.5c.7 3.4-1.8 5.2-3.5 7.3C7.1 11.5 6 13.1 6 15.4 6 18.9 8.7 21.5 12 21.5s6-2.6 6-6.1c0-2.4-1.1-4.2-2.4-5.6.1 1.7-.6 3.1-2 3.7.5-4.1-.6-7.6-1.6-10z" />
    </IconBase>
  );
}

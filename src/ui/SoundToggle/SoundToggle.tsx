import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useSettings, type ChannelName } from '../../state';
import { IconButton } from '../IconButton/IconButton';
import styles from './SoundToggle.module.css';

export interface SoundToggleProps {
  /** Which edge of the button the popover lines up with. Default 'end' (right). */
  align?: 'start' | 'end';
  className?: string;
  /** Renders open, in place. For the styleguide only. */
  inline?: boolean;
}

const ROWS: readonly { channel: ChannelName; label: string }[] = [
  { channel: 'master', label: 'Sound' },
  { channel: 'effects', label: 'Effects' },
  { channel: 'ambience', label: 'Fire and room' },
];

/** Brass sound button; opens master, effects and ambience controls (DESIGN_STYLE.md §9, §12). */
export function SoundToggle({ align = 'end', className, inline = false }: SoundToggleProps) {
  const [open, setOpen] = useState(inline);
  const muted = useSettings((s) => !s.master.on || s.master.volume === 0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = `sound${useId()}`;

  useEffect(() => {
    if (!open || inline) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, inline]);

  return (
    <div
      ref={rootRef}
      className={[styles.root, inline ? styles.inline : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
    >
      <IconButton
        ref={buttonRef}
        label={muted ? 'Sound settings (muted)' : 'Sound settings'}
        icon={
          muted ? (
            <VolumeX aria-hidden="true" strokeWidth={1.75} />
          ) : (
            <Volume2 aria-hidden="true" strokeWidth={1.75} />
          )
        }
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      />
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Sound settings"
          className={[styles.panel, styles[align]].join(' ')}
        >
          {ROWS.map((row) => (
            <ChannelRow key={row.channel} {...row} />
          ))}
        </div>
      )}
    </div>
  );
}

function ChannelRow({ channel, label }: { channel: ChannelName; label: string }) {
  const { on, volume } = useSettings((s) => s[channel]);
  const masterOn = useSettings((s) => s.master.on);
  const setOn = useSettings((s) => s.setOn);
  const setVolume = useSettings((s) => s.setVolume);
  const id = useId();
  const percent = Math.round(volume * 100);
  const inactive = !on || (channel !== 'master' && !masterOn);
  return (
    <div className={styles.row} data-channel={channel}>
      <label className={styles.switch} htmlFor={`${id}-on`}>
        <input
          id={`${id}-on`}
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => setOn(channel, e.target.checked)}
        />
        <span>{label}</span>
      </label>
      <label className="visually-hidden" htmlFor={`${id}-volume`}>
        {`${label} volume`}
      </label>
      <input
        id={`${id}-volume`}
        className={[styles.slider, inactive ? styles.inactive : ''].filter(Boolean).join(' ')}
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        aria-valuetext={`${percent}%`}
        onChange={(e) => setVolume(channel, Number(e.target.value) / 100)}
      />
      <span className={styles.value} aria-hidden="true">
        {percent}%
      </span>
    </div>
  );
}

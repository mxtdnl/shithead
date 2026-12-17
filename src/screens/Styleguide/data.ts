// Documentation data for the styleguide. Values mirror src/styles/tokens.css and DESIGN_STYLE.md §3.

export const PRIMITIVES: ReadonlyArray<{
  family: string;
  steps: ReadonlyArray<[token: string, hex: string]>;
}> = [
  {
    family: 'Oak',
    steps: [
      ['--oak-950', '#1C120B'],
      ['--oak-900', '#2A1A10'],
      ['--oak-800', '#3B2416'],
      ['--oak-700', '#553420'],
      ['--oak-600', '#74492B'],
      ['--oak-550', '#835232'],
      ['--oak-500', '#96643C'],
      ['--oak-400', '#B5845A'],
      ['--oak-300', '#CFA77F'],
    ],
  },
  {
    family: 'Ember',
    steps: [
      ['--ember-700', '#8E2F12'],
      ['--ember-600', '#B4441E'],
      ['--ember-500', '#D9622B'],
      ['--ember-400', '#F08A3C'],
      ['--ember-300', '#F7B267'],
      ['--ember-200', '#FCD9A0'],
    ],
  },
  {
    family: 'Brass',
    steps: [
      ['--brass-700', '#6E5222'],
      ['--brass-600', '#8C6A2F'],
      ['--brass-500', '#B8913F'],
      ['--brass-400', '#D4AF5F'],
      ['--brass-300', '#E6CB8A'],
      ['--brass-200', '#F1E2B8'],
    ],
  },
  {
    family: 'Parchment',
    steps: [
      ['--parchment-50', '#FBF7EE'],
      ['--parchment-100', '#F6EEDD'],
      ['--parchment-200', '#EDE0C4'],
      ['--parchment-300', '#DFCBA4'],
      ['--parchment-400', '#C9B083'],
    ],
  },
  {
    family: 'Stout',
    steps: [
      ['--stout-900', '#17120E'],
      ['--stout-800', '#241C16'],
      ['--stout-700', '#3A2F27'],
      ['--stout-600', '#5A4C40'],
    ],
  },
  {
    family: 'Claret',
    steps: [
      ['--claret-800', '#5E1519'],
      ['--claret-700', '#7E1D22'],
      ['--claret-600', '#A3262B'],
      ['--claret-500', '#C23A3F'],
      ['--claret-300', '#EFA49D'],
    ],
  },
  {
    family: 'Racing green',
    steps: [
      ['--green-900', '#122A1F'],
      ['--green-800', '#1B3A2B'],
      ['--green-700', '#24503B'],
      ['--green-600', '#2F6A4D'],
      ['--green-400', '#6FA383'],
    ],
  },
  {
    family: 'Chalkboard',
    steps: [
      ['--slate-900', '#1E2326'],
      ['--slate-800', '#2A3135'],
      ['--chalk-100', '#ECEAE2'],
      ['--chalk-300', '#C9C6BC'],
      ['--chalk-yellow', '#F3DE8A'],
      ['--chalk-pink', '#F2A7A0'],
    ],
  },
  {
    family: 'Stone',
    steps: [
      ['--stone-400', '#5E564D'],
      ['--stone-500', '#4A433C'],
      ['--stone-900', '#2B2622'],
    ],
  },
];

export const SEMANTIC: ReadonlyArray<{
  group: string;
  tokens: ReadonlyArray<[token: string, source: string]>;
}> = [
  {
    group: 'Surfaces',
    tokens: [
      ['--color-room', 'oak-950'],
      ['--color-table', 'oak-700'],
      ['--color-table-edge', 'oak-900'],
      ['--color-panel-wood', 'oak-800'],
      ['--color-panel-paper', 'parchment-100'],
      ['--color-panel-paper-alt', 'parchment-200'],
      ['--color-chalkboard', 'slate-900'],
      ['--color-chalkboard-frame', 'oak-600'],
      ['--color-sign-board', 'oak-800'],
      ['--color-sign-bracket', 'brass-500'],
      ['--color-modal-frame', 'oak-800'],
      ['--color-beer-mat', 'parchment-200'],
      ['--color-beer-mat-ring', 'claret-700'],
    ],
  },
  {
    group: 'Text',
    tokens: [
      ['--color-text-on-wood', 'parchment-100'],
      ['--color-text-on-wood-muted', 'oak-300'],
      ['--color-text-on-wood-accent', 'brass-400'],
      ['--color-text-on-paper', 'stout-900'],
      ['--color-text-on-paper-muted', 'stout-600'],
      ['--color-text-on-chalk', 'chalk-100'],
      ['--color-text-on-chalk-muted', 'chalk-300'],
      ['--color-text-on-chalk-highlight', 'chalk-yellow'],
      ['--color-text-on-chalk-shithead', 'chalk-pink'],
      ['--color-text-on-brass', 'stout-900'],
      ['--color-text-on-ember', 'stout-900'],
      ['--color-text-on-danger', 'parchment-50'],
      ['--color-text-turn', 'ember-400'],
    ],
  },
  {
    group: 'Actions and feedback',
    tokens: [
      ['--color-action-primary', 'brass-400'],
      ['--color-action-primary-hover', 'brass-300'],
      ['--color-action-secondary', 'oak-600'],
      ['--color-action-secondary-hover', 'oak-550'],
      ['--color-action-danger', 'claret-600'],
      ['--color-action-danger-hover', 'claret-500'],
      ['--color-success', 'green-400'],
      ['--color-success-on-paper', 'green-700'],
      ['--color-danger-on-paper', 'claret-600'],
      ['--color-danger-on-dark', 'claret-300'],
      ['--color-warning', 'ember-400'],
      ['--color-turn', 'ember-400'],
    ],
  },
  {
    group: 'Presence',
    tokens: [
      ['--color-presence-online', 'green-400'],
      ['--color-presence-away', 'ember-400'],
      ['--color-presence-bot', 'brass-400'],
    ],
  },
  {
    group: 'Cards',
    tokens: [
      ['--color-card-face', 'parchment-50'],
      ['--color-suit-red', 'claret-600'],
      ['--color-suit-black', 'stout-900'],
      ['--color-card-back', 'green-800'],
      ['--color-card-back-pattern', 'brass-400'],
      ['--color-card-back-border', 'parchment-50'],
      ['--color-card-back-medallion', 'green-900'],
      ['--color-card-flourish', 'brass-400'],
      ['--color-card-power-mark', 'stout-600'],
      ['--color-court-frame-red', 'claret-700'],
      ['--color-court-frame-black', 'stout-800'],
    ],
  },
  {
    group: 'Fire and table',
    tokens: [
      ['--color-flame-core', 'ember-200'],
      ['--color-flame-mid', 'ember-400'],
      ['--color-flame-edge', 'ember-600'],
      ['--color-ember-spark', 'ember-300'],
      ['--color-log', 'oak-900'],
      ['--color-log-crack', 'ember-500'],
      ['--color-firebox', 'oak-950'],
      ['--color-stone', 'stone-400'],
      ['--color-stone-dark', 'stone-500'],
      ['--color-mortar', 'stone-900'],
      ['--color-lintel', 'oak-800'],
      ['--color-skirting', 'oak-900'],
      ['--color-text-fire-count', 'ember-400'],
      ['--color-pile-three-outline', 'parchment-100'],
    ],
  },
  {
    group: 'Focus',
    tokens: [
      ['--color-focus-inner', 'oak-950'],
      ['--color-focus-outer', 'ember-300'],
    ],
  },
];

/** DESIGN_STYLE.md §3.2. `text: false` marks the non-text focus ring. */
export const CONTRAST_PAIRS: ReadonlyArray<{
  fg: string;
  bg: string;
  ratio: string;
  use: string;
  text?: false;
}> = [
  { fg: 'parchment-100', bg: 'oak-700', ratio: '9.58', use: 'Text on table' },
  { fg: 'parchment-100', bg: 'oak-800', ratio: '12.55', use: 'Text on wood panels' },
  { fg: 'parchment-100', bg: 'oak-600', ratio: '6.66', use: 'Secondary button label' },
  { fg: 'parchment-100', bg: 'oak-550', ratio: '5.65', use: 'Secondary button label, hover' },
  { fg: 'oak-300', bg: 'oak-700', ratio: '5.00', use: 'Muted text on table' },
  { fg: 'brass-400', bg: 'oak-700', ratio: '5.32', use: 'Accent text on table' },
  { fg: 'stout-900', bg: 'parchment-50', ratio: '17.39', use: 'Card ink, black suits' },
  { fg: 'stout-600', bg: 'parchment-100', ratio: '7.16', use: 'Muted text on paper' },
  { fg: 'claret-600', bg: 'parchment-50', ratio: '6.84', use: 'Red suits' },
  { fg: 'claret-600', bg: 'parchment-100', ratio: '6.34', use: 'Errors on paper' },
  { fg: 'claret-300', bg: 'oak-800', ratio: '7.22', use: 'Errors on wood' },
  { fg: 'green-700', bg: 'parchment-100', ratio: '7.96', use: 'Success on paper' },
  { fg: 'green-400', bg: 'oak-800', ratio: '5.00', use: 'Success / online on wood' },
  { fg: 'ember-400', bg: 'oak-800', ratio: '5.80', use: 'Warning / away on wood' },
  { fg: 'stout-900', bg: 'brass-400', ratio: '8.94', use: 'Primary button label' },
  { fg: 'stout-900', bg: 'ember-400', ratio: '7.44', use: 'Text on ember' },
  { fg: 'parchment-50', bg: 'claret-600', ratio: '6.84', use: 'Danger button label' },
  { fg: 'chalk-100', bg: 'slate-900', ratio: '13.17', use: 'Chalkboard text' },
  { fg: 'chalk-yellow', bg: 'slate-900', ratio: '11.81', use: 'Chalkboard highlight' },
  { fg: 'chalk-pink', bg: 'slate-900', ratio: '8.17', use: 'Chalkboard "shithead" mark' },
  {
    fg: 'ember-300',
    bg: 'oak-800',
    ratio: '7.94',
    use: 'Focus ring (non-text, ≥ 3:1)',
    text: false,
  },
];

export const WEAK_PAIRS: ReadonlyArray<{ fg: string; bg: string; ratio: string }> = [
  { fg: 'stout-900', bg: 'brass-600', ratio: '3.73' },
  { fg: 'claret-500', bg: 'oak-900', ratio: '3.17' },
  { fg: 'parchment-100', bg: 'oak-500', ratio: '4.35' },
];

export const TYPE_SCALE: ReadonlyArray<[token: string, size: string]> = [
  ['--font-size-display', '44–80px'],
  ['--font-size-3xl', '32–48px'],
  ['--font-size-2xl', '24–32px'],
  ['--font-size-xl', '20–24px'],
  ['--font-size-lg', '18px'],
  ['--font-size-md', '16px'],
  ['--font-size-sm', '14px'],
  ['--font-size-xs', '12px'],
];

export const SPACES = [
  '--space-1',
  '--space-2',
  '--space-3',
  '--space-4',
  '--space-5',
  '--space-6',
  '--space-7',
  '--space-8',
];
export const RADII = ['--radius-xs', '--radius-sm', '--radius-md', '--radius-lg', '--radius-pill'];
export const SHADOWS = [
  '--shadow-card',
  '--shadow-card-lifted',
  '--shadow-panel',
  '--shadow-modal',
  '--shadow-inset-wood',
];
export const GLOWS = ['--glow-turn', '--glow-select', '--glow-playable', '--focus-ring'];

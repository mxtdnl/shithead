import { Bot, MessageSquare, Settings, Volume2, X } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { SUITS, fullDeck, pileRequirement, type Card as CardCode } from '../../engine';
import {
  ActionBar,
  BeerMat,
  BottomSheet,
  Button,
  Card,
  CardBack,
  Chalkboard,
  ChatPanel,
  CrownIcon,
  Drawer,
  HearthFlameIcon,
  IconButton,
  Modal,
  PileStatus,
  PowerBurnIcon,
  PowerInvisibleIcon,
  PowerResetIcon,
  PowerSevenIcon,
  PubSign,
  RoomCode,
  RoseIcon,
  SeatPlaque,
  SoundToggle,
  SuitIcon,
  SUIT_NAMES,
  TankardIcon,
  TextInput,
  Toast,
  ToastProvider,
  useDocumentTitle,
  UnreadBadge,
  useToast,
  WinnerSign,
  type CardSize,
  type CardState,
} from '../../ui';
import {
  CONTRAST_PAIRS,
  GLOWS,
  PRIMITIVES,
  RADII,
  SEMANTIC,
  SHADOWS,
  SPACES,
  TYPE_SCALE,
  WEAK_PAIRS,
} from './data';
import { ScenePlayground } from './ScenePlayground';
import styles from './Styleguide.module.css';

/** Points a local custom property at a token, so CSS can use it without hard-coding a value. */
function tokenVar(name: string, token: string): CSSProperties {
  return { [name]: `var(${token})` } as CSSProperties;
}

const SECTIONS = [
  ['colour', 'Colour'],
  ['type', 'Type'],
  ['space', 'Space and shape'],
  ['elevation', 'Shadows and glows'],
  ['materials', 'Materials'],
  ['icons', 'Icons'],
  ['card-states', 'Card states'],
  ['cards', 'Cards'],
  ['buttons', 'Buttons'],
  ['inputs', 'Inputs'],
  ['seats', 'Seats'],
  ['pile', 'Pile and actions'],
  ['feedback', 'Toasts'],
  ['overlays', 'Overlays'],
  ['signs', 'Boards and signs'],
  ['chat', 'Chat and sound'],
  ['scene', 'Scene'],
] as const;

type SectionId = (typeof SECTIONS)[number][0];

function Section({ id, children, note }: { id: SectionId; children: ReactNode; note?: string }) {
  const title = SECTIONS.find(([key]) => key === id)?.[1];
  return (
    <section id={id} className={styles.section} aria-labelledby={`${id}-title`} data-visual={id}>
      <h2 id={`${id}-title`} className={styles.sectionTitle}>
        {title}
      </h2>
      {note && <p className={styles.note}>{note}</p>}
      {children}
    </section>
  );
}

function Demo({
  label,
  children,
  surface,
}: {
  label: string;
  children: ReactNode;
  surface?: 'table' | 'room';
}) {
  return (
    <figure className={[styles.demo, surface ? styles[surface] : ''].filter(Boolean).join(' ')}>
      <div className={styles.demoBody}>{children}</div>
      <figcaption className={styles.caption}>{label}</figcaption>
    </figure>
  );
}

/* ── Colour ─────────────────────────────────────── */

function ColourSection() {
  return (
    <Section
      id="colour"
      note="Components use semantic tokens only; primitives are listed for reference."
    >
      <h3 className={styles.subTitle}>Primitives</h3>
      <div className={styles.families}>
        {PRIMITIVES.map(({ family, steps }) => (
          <div key={family} className={styles.family}>
            <h4 className={styles.familyName}>{family}</h4>
            <ul className={styles.swatches}>
              {steps.map(([token, hex]) => (
                <li key={token} className={styles.swatch}>
                  <span className={styles.chip} style={tokenVar('--chip', token)} />
                  <code>{token.slice(2)}</code>
                  <span className={styles.hex}>{hex}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <h3 className={styles.subTitle}>Semantic</h3>
      <div className={styles.families}>
        {SEMANTIC.map(({ group, tokens }) => (
          <div key={group} className={styles.family}>
            <h4 className={styles.familyName}>{group}</h4>
            <ul className={styles.swatches}>
              {tokens.map(([token, source]) => (
                <li key={token} className={styles.swatch}>
                  <span className={styles.chip} style={tokenVar('--chip', token)} />
                  <code>{token.slice(2)}</code>
                  <span className={styles.hex}>{source}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <h3 className={styles.subTitle}>Verified contrast pairs</h3>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable regions must be keyboard reachable */}
      <div className={styles.tableWrap} role="region" aria-label="Contrast pairs" tabIndex={0}>
        <table className={styles.contrast}>
          <thead>
            <tr>
              <th scope="col">Sample</th>
              <th scope="col">Foreground / background</th>
              <th scope="col">Ratio</th>
              <th scope="col">Use</th>
            </tr>
          </thead>
          <tbody>
            {CONTRAST_PAIRS.map(({ fg, bg, ratio, use, text }) => (
              <tr key={`${fg}-${bg}`}>
                <td>
                  <span
                    className={text === false ? styles.ringSample : styles.textSample}
                    style={{ ...tokenVar('--fg', `--${fg}`), ...tokenVar('--bg', `--${bg}`) }}
                  >
                    {text === false ? '' : 'Aa Beat 9'}
                  </span>
                </td>
                <td>
                  <code>{fg}</code> on <code>{bg}</code>
                </td>
                <td className={styles.ratio}>{ratio}:1</td>
                <td>{use}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className={styles.subTitle}>Weak pairs — never for text</h3>
      <ul className={styles.weak}>
        {WEAK_PAIRS.map(({ fg, bg, ratio }) => (
          <li key={`${fg}-${bg}`}>
            <span className={styles.pairChips} aria-hidden="true">
              <span className={styles.chip} style={tokenVar('--chip', `--${fg}`)} />
              <span className={styles.chip} style={tokenVar('--chip', `--${bg}`)} />
            </span>
            <code>{fg}</code> on <code>{bg}</code> — {ratio}:1
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ── Type ───────────────────────────────────────── */

function TypeSection() {
  return (
    <Section id="type">
      <div className={styles.typeFamilies}>
        <p className={styles.displaySample}>Fraunces — display</p>
        <p className={styles.uiSample}>Source Sans 3 — interface and body copy</p>
        <p className={styles.chalkSample}>Caveat — chalk scores</p>
        <p className={styles.indexSample}>10 J Q K A — card index, crisp</p>
      </div>
      <ul className={styles.scale}>
        {TYPE_SCALE.map(([token, size]) => (
          <li key={token} className={styles.scaleRow}>
            <span className={styles.scaleMeta}>
              <code>{token.slice(2)}</code> {size}
            </span>
            <span className={styles.scaleSample} style={tokenVar('--size', token)}>
              Pull up a chair
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ── Space, radii, elevation ────────────────────── */

function SpaceSection() {
  return (
    <Section id="space">
      <h3 className={styles.subTitle}>Spacing (4px base)</h3>
      <ul className={styles.spaces}>
        {SPACES.map((token) => (
          <li key={token} className={styles.spaceRow}>
            <code>{token.slice(2)}</code>
            <span className={styles.spaceBar} style={tokenVar('--w', token)} />
          </li>
        ))}
      </ul>
      <h3 className={styles.subTitle}>Radii</h3>
      <ul className={styles.tiles}>
        {RADII.map((token) => (
          <li key={token} className={styles.tileItem}>
            <span className={styles.radiusTile} style={tokenVar('--r', token)} />
            <code>{token.slice(2)}</code>
          </li>
        ))}
        <li className={styles.tileItem}>
          <Card card="AS" size="table" />
          <code>card-radius-ratio</code>
        </li>
      </ul>
    </Section>
  );
}

function ElevationSection() {
  return (
    <Section id="elevation">
      <ul className={styles.tiles}>
        {[...SHADOWS, ...GLOWS].map((token) => (
          <li key={token} className={styles.tileItem}>
            <span className={styles.shadowTile} style={tokenVar('--s', token)} />
            <code>{token.slice(2)}</code>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ── Materials ──────────────────────────────────── */

function MaterialsSection() {
  return (
    <Section id="materials">
      <ul className={styles.materials}>
        <li>
          <span className={`${styles.material} ${styles.matTable}`} />
          <code>material-table</code>
        </li>
        <li>
          <span className={`${styles.material} ${styles.matBrass}`} />
          <code>material-brass</code>
        </li>
        <li>
          <span className={`${styles.material} ${styles.matBrassHover}`} />
          <code>material-brass-hover</code>
        </li>
        <li>
          <span className={`${styles.material} ${styles.matPaper}`} />
          <code>material-paper</code>
        </li>
        <li>
          <span className={`${styles.material} ${styles.matChalk}`} />
          <code>material-chalkboard</code>
        </li>
        <li>
          <span className={`${styles.material} ${styles.matTable} ${styles.matHasMat}`}>
            <BeerMat />
          </span>
          <code>beer mat</code>
        </li>
      </ul>
    </Section>
  );
}

/* ── Icons ──────────────────────────────────────── */

const ICONS = [
  ['Tankard (Jack)', TankardIcon],
  ['Rose (Queen)', RoseIcon],
  ['Crown (King)', CrownIcon],
  ['Hearth flame', HearthFlameIcon],
  ['Reset (2)', PowerResetIcon],
  ['Invisible (3)', PowerInvisibleIcon],
  ['7 or lower (7)', PowerSevenIcon],
  ['Burn (10)', PowerBurnIcon],
] as const;

function IconsSection() {
  return (
    <Section
      id="icons"
      note="Custom icons on a 24px grid; everything else comes from lucide-react at stroke 1.75."
    >
      <ul className={styles.icons}>
        {ICONS.map(([label, Icon]) => (
          <li key={label} className={styles.iconItem}>
            <span className={styles.iconTile}>
              <Icon />
            </span>
            {label}
          </li>
        ))}
        {SUITS.map((suit) => (
          <li key={suit} className={styles.iconItem}>
            <span
              className={`${styles.iconTile} ${styles.suitTile}`}
              data-red={suit === 'H' || suit === 'D' || undefined}
            >
              <SuitIcon suit={suit} />
            </span>
            {SUIT_NAMES[suit]}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ── Cards ──────────────────────────────────────── */

const STATES: ReadonlyArray<[CardState | 'faceDown', string]> = [
  ['resting', 'Resting'],
  ['hover', 'Hover / focus'],
  ['playable', 'Playable'],
  ['unplayable', 'Unplayable'],
  ['selected', 'Selected'],
  ['faceDown', 'Face down'],
];

function CardStatesSection() {
  const [selected, setSelected] = useState(true);
  return (
    <Section
      id="card-states"
      note="Hand-size cards on the table. Tab through them: the unplayable card stays focusable."
    >
      <ul className={`${styles.stateRow} ${styles.table}`}>
        {STATES.map(([state, label]) => (
          <li key={state} className={styles.stateItem}>
            {state === 'faceDown' ? (
              <Card size="hand" faceDown label="Face-down card 1 of 3" onActivate={() => {}} />
            ) : state === 'selected' ? (
              <Card
                card="9H"
                size="hand"
                state={selected ? 'selected' : 'playable'}
                onActivate={() => setSelected((s) => !s)}
              />
            ) : (
              <Card
                card={state === 'unplayable' ? '4C' : '9H'}
                size="hand"
                state={state}
                onActivate={() => {}}
              />
            )}
            <span className={styles.caption}>{label}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const SIZES: ReadonlyArray<[CardSize, string]> = [
  ['hand', 'Hand — card-w-hand'],
  ['pile', 'Wastepile — card-w-pile'],
  ['table', 'Up/down cards — card-w-table'],
  ['opponent', 'Opponents — card-w-opponent'],
];

const DECK: CardCode[] = fullDeck();

function CardsSection() {
  return (
    <Section id="cards" note="All 52 cards and the back at each size.">
      {SIZES.map(([size, label]) => (
        <div key={size} className={styles.deckBlock}>
          <h3 className={styles.subTitle}>{label}</h3>
          <ul className={styles.deck} data-size={size}>
            {DECK.map((card) => (
              <li key={card}>
                <Card card={card} size={size} />
              </li>
            ))}
            <li>
              <Card size={size} label="Card back" />
            </li>
          </ul>
        </div>
      ))}
    </Section>
  );
}

/* ── Buttons and inputs ─────────────────────────── */

function ButtonsSection() {
  const variants = ['primary', 'secondary', 'danger', 'ghost'] as const;
  const labels = {
    primary: 'Start a table',
    secondary: 'Join a table',
    danger: 'Leave room',
    ghost: 'House rules',
  };
  return (
    <Section id="buttons">
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable regions must be keyboard reachable */}
      <div className={styles.tableWrap} role="region" aria-label="Button states" tabIndex={0}>
        <table className={styles.matrix}>
          <thead>
            <tr>
              <th scope="col">Variant</th>
              <th scope="col">Resting</th>
              <th scope="col">Hover</th>
              <th scope="col">Pressed</th>
              <th scope="col">Disabled</th>
              <th scope="col">Loading</th>
            </tr>
          </thead>
          <tbody>
            {variants.map((variant) => (
              <tr key={variant}>
                <th scope="row">{variant}</th>
                <td>
                  <Button variant={variant}>{labels[variant]}</Button>
                </td>
                <td>
                  <Button variant={variant} appearance="hover">
                    {labels[variant]}
                  </Button>
                </td>
                <td>
                  <Button variant={variant} appearance="pressed">
                    {labels[variant]}
                  </Button>
                </td>
                <td>
                  <Button variant={variant} disabled>
                    {labels[variant]}
                  </Button>
                </td>
                <td>
                  <Button variant={variant} loading>
                    {labels[variant]}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className={styles.subTitle}>Icon buttons</h3>
      <div className={styles.row}>
        <Demo label="Resting">
          <IconButton
            label="Sound settings"
            icon={<Volume2 strokeWidth={1.75} aria-hidden="true" />}
          />
        </Demo>
        <Demo label="Hover">
          <IconButton
            label="Settings"
            appearance="hover"
            icon={<Settings strokeWidth={1.75} aria-hidden="true" />}
          />
        </Demo>
        <Demo label="Disabled">
          <IconButton label="Close" disabled icon={<X strokeWidth={1.75} aria-hidden="true" />} />
        </Demo>
        <Demo label="With an icon">
          <Button variant="secondary" icon={<Bot strokeWidth={1.75} />}>
            Add a bot
          </Button>
        </Demo>
      </div>
    </Section>
  );
}

function InputsSection() {
  return (
    <Section id="inputs">
      <div className={styles.grid2}>
        <TextInput label="Your name" hint="Shown to everyone at the table" defaultValue="Sam" />
        <TextInput label="Room code" defaultValue="ABQ" error="Room codes are four letters" />
        <div className={styles.paperPanel}>
          <TextInput surface="paper" label="Your name" placeholder="e.g. Sam" />
          <TextInput
            surface="paper"
            label="Room code"
            defaultValue="ZZZZ"
            error="No table with that code"
          />
        </div>
        <TextInput label="Disabled" defaultValue="Landlord" disabled />
      </div>
      <h3 className={styles.subTitle}>Room code</h3>
      <RoomCode code="BREW" url="https://shithead.example/room/BREW" />
    </Section>
  );
}

/* ── Seats, pile, actions ───────────────────────── */

function SeatsSection() {
  return (
    <Section id="seats">
      <div className={`${styles.row} ${styles.table} ${styles.seatRow}`}>
        <SeatPlaque
          name="Sam"
          presence="online"
          handCount={5}
          downCount={3}
          upcards={['9H', 'KS', '4D']}
        />
        <SeatPlaque
          name="Alex"
          presence="online"
          isTurn
          handCount={3}
          downCount={3}
          upcards={['TC', 'TD']}
        />
        <SeatPlaque
          name="Landlord"
          presence="online"
          isBot
          handCount={4}
          downCount={2}
          upcards={['AS']}
        />
        <SeatPlaque
          name="Jo"
          presence="away"
          awaySecondsLeft={38}
          handCount={6}
          downCount={3}
          upcards={['7H', '2S', 'QC']}
        />
        <SeatPlaque
          name="Priya"
          presence="takeover"
          isTurn
          handCount={2}
          downCount={1}
          upcards={[]}
        />
      </div>
    </Section>
  );
}

function PileSection() {
  const piles: ReadonlyArray<[CardCode[], string]> = [
    [[], 'Empty pile'],
    [['9H'], 'Normal'],
    [['7C'], 'Seven'],
    [['9H', '3S'], 'Hidden by a 3'],
    [['7C', '3D'], 'Seven under a 3'],
    [['2C'], 'Two on top'],
  ];
  const noop = () => {};
  return (
    <Section id="pile">
      <div className={`${styles.row} ${styles.table}`}>
        {piles.map(([pile, label]) => (
          <Demo key={label} label={label}>
            <PileStatus requirement={pileRequirement(pile)} />
          </Demo>
        ))}
      </div>
      <h3 className={styles.subTitle}>Action bar</h3>
      <div className={styles.stack}>
        <Demo label="Nothing selected">
          <ActionBar selection={null} canPlay={false} canPickUp onPlay={noop} onPickUp={noop} />
        </Demo>
        <Demo label="One card, legal">
          <ActionBar
            selection={{ count: 1, rank: '9' }}
            canPlay
            canPickUp
            onPlay={noop}
            onPickUp={noop}
          />
        </Demo>
        <Demo label="Two cards, legal">
          <ActionBar
            selection={{ count: 2, rank: '9' }}
            canPlay
            canPickUp
            onPlay={noop}
            onPickUp={noop}
          />
        </Demo>
        <Demo label="Illegal selection, empty pile">
          <ActionBar
            selection={{ count: 1, rank: '4' }}
            canPlay={false}
            canPickUp={false}
            onPlay={noop}
            onPickUp={noop}
          />
        </Demo>
      </div>
    </Section>
  );
}

function ToastTrigger() {
  const toast = useToast();
  const messages = [
    'Into the fire!',
    "Sam's back at the table",
    'Lost the connection. Trying again…',
  ] as const;
  const [n, setN] = useState(0);
  return (
    <Button
      variant="secondary"
      onClick={() => {
        toast.show(
          messages[n % messages.length] ?? '',
          n % 3 === 1 ? 'success' : n % 3 === 2 ? 'error' : 'info',
        );
        setN(n + 1);
      }}
    >
      Show a toast
    </Button>
  );
}

function FeedbackSection() {
  return (
    <Section id="feedback">
      <div className={styles.stack}>
        <Toast message="Four of a kind — into the fire!" />
        <Toast message="Sam's back at the table" tone="success" onDismiss={() => {}} />
        <Toast message="Lost the connection. Trying again…" tone="error" onDismiss={() => {}} />
      </div>
      <div className={styles.row}>
        <ToastTrigger />
      </div>
    </Section>
  );
}

/* ── Overlays ───────────────────────────────────── */

const SCORES = [
  { name: 'Sam', wins: 3, shitheads: 1, games: 6 },
  { name: 'Alex', wins: 2, shitheads: 2, games: 6 },
  { name: 'Jo', wins: 1, shitheads: 3, games: 6 },
];

function OverlaysSection() {
  const [modal, setModal] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const tabs = [
    { id: 'scores', label: 'Scores', content: <Chalkboard roomCode="BREW" scores={SCORES} /> },
    {
      id: 'chat',
      label: 'Chat',
      content: <ChatPanel messages={CHAT} myUid="me" onSend={() => {}} variant="sheet" />,
    },
  ];
  const modalBody = <p>Your seat is kept for a minute, then the landlord plays for you.</p>;
  const modalActions = (close: () => void) => (
    <>
      <Button variant="secondary" onClick={close}>
        Stay
      </Button>
      <Button variant="danger" onClick={close}>
        Leave room
      </Button>
    </>
  );
  return (
    <Section
      id="overlays"
      note="Shown in place below; the buttons open the real, focus-trapped versions."
    >
      <div className={styles.row}>
        <Button variant="secondary" onClick={() => setModal(true)}>
          Open modal
        </Button>
        <Button variant="secondary" onClick={() => setDrawer(true)}>
          Open drawer
        </Button>
        <Button variant="secondary" onClick={() => setSheet(true)}>
          Open bottom sheet
        </Button>
      </div>
      <div className={styles.overlayRow}>
        <Modal
          open
          inline
          title="Leave the table?"
          onClose={() => {}}
          actions={modalActions(() => {})}
        >
          {modalBody}
        </Modal>
        <Drawer open inline title="The chalkboard" onClose={() => {}}>
          <Chalkboard roomCode="BREW" scores={SCORES} />
        </Drawer>
        <BottomSheet open inline title="The snug" onClose={() => {}} tabs={tabs} />
      </div>
      <Modal
        open={modal}
        title="Leave the table?"
        onClose={() => setModal(false)}
        actions={modalActions(() => setModal(false))}
      >
        {modalBody}
      </Modal>
      <Drawer open={drawer} title="The chalkboard" onClose={() => setDrawer(false)}>
        <Chalkboard roomCode="BREW" scores={SCORES} />
      </Drawer>
      <BottomSheet open={sheet} title="The snug" onClose={() => setSheet(false)} tabs={tabs} />
    </Section>
  );
}

/* ── Boards and signs ───────────────────────────── */

function SignsSection() {
  const [key, setKey] = useState(0);
  return (
    <Section id="signs">
      <div className={styles.row}>
        <Chalkboard roomCode="BREW" scores={SCORES} />
        <Chalkboard roomCode="NEWT" scores={[]} />
      </div>
      <h3 className={styles.subTitle}>Winner sign</h3>
      <div className={styles.row}>
        <Button variant="ghost" onClick={() => setKey((k) => k + 1)}>
          Swing it again
        </Button>
      </div>
      <div className={`${styles.signs} ${styles.table}`}>
        <WinnerSign
          key={key}
          winnerName="Alex"
          shitheads={[{ name: 'Sam', cards: 7 }]}
          isHost
          onRematch={() => {}}
          onLeave={() => {}}
        />
        <WinnerSign
          winnerName="Jo"
          shitheads={[
            { name: 'Sam', cards: 4 },
            { name: 'Priya', cards: 4 },
          ]}
          isHost={false}
          onLeave={() => {}}
        />
      </div>
      <h3 className={styles.subTitle}>Pub sign</h3>
      <PubSign level={2} />
      <div className={styles.row}>
        <Demo label="Card back on its own">
          <CardBack size="pile" />
        </Demo>
      </div>
    </Section>
  );
}

/* ── Chat and sound ─────────────────────────────── */

const CHAT = [
  { id: 'a', uid: 'sam', name: 'Sam', text: 'Evening all', ts: 1 },
  { id: 'b', uid: 'jo', name: 'Jo', text: 'Your round', ts: 2 },
  { id: 'c', uid: 'me', name: 'Alex', text: 'Cheers!', ts: 3 },
  {
    id: 'd',
    uid: 'sam',
    name: 'Sam',
    text: 'Four of a kind and straight into the fire — that’s how it’s done',
    ts: 4,
  },
  { id: 'e', uid: 'me', name: 'Alex', text: 'Don’t be the shithead', ts: 5 },
];

function ChatSection() {
  return (
    <Section
      id="chat"
      note="Chat on the oak rail: others' notes on parchment-100, yours right-aligned on parchment-200. The sound popover is shown open."
    >
      <div className={styles.row}>
        <Demo label="ChatPanel">
          <div className={styles.rail}>
            <ChatPanel messages={CHAT} myUid="me" onSend={() => {}} />
          </div>
        </Demo>
        <Demo label="ChatPanel — empty">
          <div className={styles.rail}>
            <ChatPanel messages={[]} myUid="me" onSend={() => {}} />
          </div>
        </Demo>
        <div className={styles.stack}>
          <Demo label="Unread badge">
            <span className={styles.badged}>
              <IconButton
                label="Scores and chat, 3 unread"
                icon={<MessageSquare aria-hidden="true" strokeWidth={1.75} />}
              />
              <UnreadBadge count={3} className={styles.badge} />
            </span>
          </Demo>
          <Demo label="SoundToggle, open">
            <SoundToggle inline />
          </Demo>
        </div>
      </div>
    </Section>
  );
}

/* ── Scene ──────────────────────────────────────── */

function SceneSection() {
  return (
    <Section
      id="scene"
      note="The table scene with the fire and the motion layer, driven by made-up states rather than the engine."
    >
      <ScenePlayground />
    </Section>
  );
}

export function Styleguide() {
  useDocumentTitle('Styleguide');
  return (
    <ToastProvider>
      <div className={styles.viewport}>
        <main className={styles.page}>
          <header className={styles.header}>
            <h1>Styleguide</h1>
            <p className={styles.lede}>Every token and component of “The Snug”, in every state.</p>
            <Link to="/" className={styles.back}>
              Back to the bar
            </Link>
            <nav aria-label="Styleguide sections">
              <ul className={styles.nav}>
                {SECTIONS.map(([id, title]) => (
                  <li key={id}>
                    <a href={`#${id}`}>{title}</a>
                  </li>
                ))}
              </ul>
            </nav>
          </header>
          <ColourSection />
          <TypeSection />
          <SpaceSection />
          <ElevationSection />
          <MaterialsSection />
          <IconsSection />
          <CardStatesSection />
          <CardsSection />
          <ButtonsSection />
          <InputsSection />
          <SeatsSection />
          <PileSection />
          <FeedbackSection />
          <OverlaysSection />
          <SignsSection />
          <ChatSection />
          <SceneSection />
        </main>
      </div>
    </ToastProvider>
  );
}

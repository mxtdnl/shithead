import { DoorOpen, MessageSquare, PanelRightOpen } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  cardCounts,
  describeAction,
  shitheads,
  type Card as CardCode,
  type GameState,
  type Move,
  type SeatId,
} from '../../engine';
import type { GameDriver, SeatMeta } from '../../drivers';
import { connectDriver, useGameView, useSelection, type GameView } from '../../state';
import {
  BottomSheet,
  Button,
  Chalkboard,
  Drawer,
  IconButton,
  Modal,
  pileStatusText,
  RearrangeTray,
  TableScene,
  ToastProvider,
  useBreakpoint,
  useToast,
  WinnerSign,
  type MotionCue,
  type Presence,
  type SceneSeat,
  type ScoreRow,
} from '../../ui';
import { cueFor } from './cues';
import {
  LEAVE_BODY,
  LEAVE_TITLE,
  MUST_PICK_UP,
  REARRANGE_LINE,
  roundLine,
  seatToasts,
  toastFor,
} from './copy';
import { PlayArea } from './PlayArea';
import styles from './Table.module.css';

export interface TableProps {
  driver: GameDriver;
  /** Shown on the WinnerSign when given (the host's button). */
  onRematch?: () => void;
  onLeave: () => void;
  /**
   * Live tables: offer a Leave button during the game, behind a confirmation
   * (the landlord plays the seat to the end).
   */
  confirmLeave?: boolean;
  /** Room code for the chalkboard; local games have none. */
  roomCode?: string;
  scores?: readonly ScoreRow[];
  /** Extra controls drawn over the table (the dev table's panel). */
  children?: ReactNode;
}

/** The table screen: the scene, the viewer's cards and every phase of a game. */
export function Table(props: TableProps) {
  return (
    <ToastProvider overflow="dropOldest">
      <TableView {...props} />
    </ToastProvider>
  );
}

function presenceOf(meta: SeatMeta | undefined): Presence {
  if (!meta || meta.kind === 'bot') return 'online';
  if (meta.controller === 'bot') return 'takeover';
  return meta.presence === 'online' ? 'online' : 'away';
}

function namesOf(view: GameView): Partial<Record<SeatId, string>> {
  const names: Partial<Record<SeatId, string>> = {};
  for (const seat of view.state.order) names[seat] = view.seats[seat]?.name ?? seat;
  return names;
}

/** What the live region says after a move (DESIGN_STYLE.md §14). */
function announcementFor(view: GameView, names: Partial<Record<SeatId, string>>): string {
  const { state, viewerSeat } = view;
  const parts: string[] = [];
  if (state.last) parts.push(describeAction(state.last, names, state.winner));
  if (state.phase === 'play') {
    parts.push(
      state.turn === viewerSeat
        ? `Your round. ${pileStatusText(view.requirement)}.`
        : `${names[state.turn] ?? 'Someone'}'s round.`,
    );
  }
  return parts.map((p) => (/[.!?]$/.test(p) ? p : `${p}.`)).join(' ');
}

function TableView({
  driver,
  onRematch,
  onLeave,
  confirmLeave = false,
  roomCode,
  scores = [],
  children,
}: TableProps) {
  useEffect(() => connectDriver(driver), [driver]);
  const view = useGameView((s) => s.view);
  const selection = useSelection((s) => s.cards);
  const toggle = useSelection((s) => s.toggle);
  const toast = useToast();
  const bp = useBreakpoint();
  const [railOpen, setRailOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [announcement, setAnnouncement] = useState({ text: '', n: 0 });

  // Motion cue from the change in state (state.last), derived during render.
  const [prev, setPrev] = useState<GameState | null>(null);
  const [cue, setCue] = useState<MotionCue | null>(null);
  const state = view?.state ?? null;
  if (state !== prev) {
    setPrev(state);
    setCue(state ? cueFor(prev, state) : null);
  }

  const announce = useCallback((text: string) => {
    setAnnouncement((a) => ({ text, n: a.n + 1 }));
  }, []);

  // Toasts and announcements once per new state.
  const seen = useRef<{
    state: GameState;
    viewer: SeatId;
    seats: GameView['seats'];
  } | null>(null);
  useEffect(() => {
    if (!view) return;
    const before = seen.current;
    seen.current = { state: view.state, viewer: view.viewerSeat, seats: view.seats };
    if (!before) return;
    const names = namesOf(view);
    // Players stepping outside, the landlord stepping in, and players coming back.
    for (const line of seatToasts(before.seats, view.seats, view.state.order)) {
      toast.show(line, 'info');
      announce(line);
    }
    const moved = before.state !== view.state && view.state.version > before.state.version;
    if (moved) {
      const t = toastFor(view.state.last, names);
      if (t) toast.show(t.message, t.tone);
      announce(announcementFor(view, names));
    }
    const nowMyTurn =
      view.isViewerTurn &&
      (moved || before.viewer !== view.viewerSeat || before.state !== view.state);
    if (
      nowMyTurn &&
      view.legalMoves.length > 0 &&
      view.legalMoves.every((m) => m.type === 'pickup')
    ) {
      toast.show(MUST_PICK_UP, 'error');
    }
  }, [view, toast, announce]);

  const submit = useCallback(
    async (move: Move) => {
      const result = await driver.submit(move);
      if (!result.ok) {
        // Another move landed first: a gentle word, not an error.
        toast.show(
          result.error.message,
          result.error.code === 'STALE_OR_ILLEGAL' ? 'info' : 'error',
        );
      }
    },
    [driver, toast],
  );

  // Move focus to the winner's sign when the game ends.
  const signRef = useRef<HTMLDivElement>(null);
  const finished = state?.phase === 'finished';
  useEffect(() => {
    if (finished) signRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [finished]);

  if (!view || !state) return null;

  const { viewerSeat, seats } = view;
  const names = namesOf(view);
  const viewerIndex = state.order.indexOf(viewerSeat);
  const me = state.players[viewerSeat];

  const sceneSeats: SceneSeat[] = state.order.map((seat) => {
    const p = state.players[seat];
    const meta = seats[seat];
    return {
      name: meta?.name ?? seat,
      presence: presenceOf(meta),
      isBot: meta?.kind === 'bot',
      awaySecondsLeft: meta?.awaySecondsLeft,
      awayGraceSeconds: meta?.awayGraceSeconds,
      handCount: p.hand.length,
      downCount: p.down.filter((c) => c !== null).length,
      upcards: p.up,
    };
  });

  const seat = viewerSeat;
  let viewer: ReactNode;
  if (state.phase === 'rearrange') {
    viewer = (
      <div className={styles.rearrange}>
        <p className={styles.roundLine}>{REARRANGE_LINE}</p>
        <RearrangeTray
          hand={me.hand}
          up={me.up}
          down={me.down}
          seat={viewerIndex}
          canSwap={!me.ready}
          viewerReady={me.ready}
          onSwap={(handCard, upCard) => void submit({ type: 'swap', seat, handCard, upCard })}
          onReady={() => void submit({ type: 'ready', seat })}
          compact={bp === 'phone'}
          readyList={state.order.map((s) => ({
            name: names[s] ?? s,
            ready: state.players[s].ready,
          }))}
        />
      </div>
    );
  } else {
    viewer = (
      <PlayArea
        view={view}
        selection={selection}
        roundLine={state.phase === 'play' ? roundLine(state.turn, viewerSeat, names) : null}
        onToggle={toggle}
        onPlay={(cards: readonly CardCode[]) =>
          void submit({ type: 'play', seat, cards: [...cards] })
        }
        onPlayDown={(slot) => void submit({ type: 'playDown', seat, slot })}
        onPickUp={() => void submit({ type: 'pickup', seat })}
        onReadPile={() => announce(pileStatusText(view.requirement))}
      />
    );
  }

  const counts = cardCounts(state);
  const winnerName = state.winner ? (names[state.winner] ?? state.winner) : '';
  const scoreBoard = roomCode ? (
    <Chalkboard roomCode={roomCode} scores={scores} />
  ) : (
    <p className={styles.note}>Scores are kept at live tables.</p>
  );
  const chat = <p className={styles.note}>Chat opens at live tables.</p>;

  return (
    <div className={[styles.screen, styles[bp]].join(' ')} data-phase={state.phase}>
      <main className={styles.main}>
        <h1 className="visually-hidden">Shithead table</h1>
        <TableScene
          seats={sceneSeats}
          viewerSeat={viewerIndex}
          turnSeat={state.phase === 'play' ? state.order.indexOf(state.turn) : null}
          stockCount={state.stock.length}
          pile={state.pile}
          requirement={view.requirement}
          burnedCount={state.burnedCount}
          viewer={viewer}
          cue={cue}
          breakpoint={bp}
        />
        {finished && state.winner && (
          <div className={styles.winner} ref={signRef}>
            <WinnerSign
              winnerName={winnerName}
              shitheads={shitheads(state).map((s) => ({
                name: names[s] ?? s,
                cards: counts[s],
              }))}
              isHost={onRematch !== undefined}
              onRematch={onRematch}
              onLeave={onLeave}
            />
          </div>
        )}
        {confirmLeave && !finished && (
          <IconButton
            className={styles.leaveButton}
            label="Leave the table"
            icon={<DoorOpen aria-hidden="true" strokeWidth={1.75} />}
            onClick={() => setLeaving(true)}
          />
        )}
        {bp === 'tablet' && (
          <button
            type="button"
            className={styles.railTab}
            onClick={() => setRailOpen(true)}
            aria-label="Scores and chat"
          >
            <PanelRightOpen aria-hidden="true" strokeWidth={1.75} />
          </button>
        )}
        {bp === 'phone' && (
          <IconButton
            className={styles.sheetButton}
            label="Scores and chat"
            icon={<MessageSquare aria-hidden="true" strokeWidth={1.75} />}
            onClick={() => setRailOpen(true)}
          />
        )}
      </main>

      {bp === 'desktop' && (
        <aside className={styles.rail} aria-label="Scores and chat">
          {scoreBoard}
          <section className={styles.chat} aria-label="Chat">
            <h2 className={styles.chatHeading}>Chat</h2>
            {chat}
          </section>
        </aside>
      )}
      {bp === 'tablet' && (
        <Drawer open={railOpen} title="Scores and chat" onClose={() => setRailOpen(false)}>
          {scoreBoard}
          {chat}
        </Drawer>
      )}
      {bp === 'phone' && (
        <BottomSheet
          open={railOpen}
          title="Scores and chat"
          onClose={() => setRailOpen(false)}
          tabs={[
            { id: 'scores', label: 'Scores', content: scoreBoard },
            { id: 'chat', label: 'Chat', content: chat },
          ]}
        />
      )}

      <Modal
        open={leaving && !finished}
        title={LEAVE_TITLE}
        onClose={() => setLeaving(false)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setLeaving(false)}>
              Stay
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setLeaving(false);
                onLeave();
              }}
            >
              Leave
            </Button>
          </>
        }
      >
        <p>{LEAVE_BODY}</p>
      </Modal>

      <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        <span key={announcement.n} data-announcement="">
          {announcement.text}
        </span>
      </div>
      {children}
    </div>
  );
}

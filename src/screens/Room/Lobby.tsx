import { Bot, Play, UserMinus } from 'lucide-react';
import { SEAT_IDS, type SeatId } from '../../engine';
import {
  MAX_SEATS,
  MIN_PLAYERS,
  type DbMeta,
  type DbPresenceMap,
  type DbSeats,
} from '../../net/types';
import { Button, Chalkboard, type ScoreRow } from '../../ui';
import styles from './Lobby.module.css';

export const WAITING_COPY = 'Pull up a chair — share the code below';

export interface LobbyProps {
  code: string;
  myUid: string;
  meta: DbMeta;
  seats: DbSeats;
  presence: DbPresenceMap;
  /** The room scoreboard, derived from results. */
  scores?: readonly ScoreRow[];
  busy?: boolean;
  onAddBot: () => void;
  onRemoveBot: (seat: SeatId) => void;
  onStart: () => void;
  onLeave: () => void;
}

type SeatPresence = 'online' | 'away' | 'bot';

const PRESENCE_LABEL: Record<SeatPresence, string> = {
  online: 'At the table',
  away: 'Stepped outside',
  bot: 'Bot',
};

/** The lobby: code, link and scores on the chalkboard, seats, and the host's controls. */
export function Lobby({
  code,
  myUid,
  meta,
  seats,
  presence,
  scores = [],
  busy = false,
  onAddBot,
  onRemoveBot,
  onStart,
  onLeave,
}: LobbyProps) {
  const isHost = meta.hostUid === myUid;
  const taken = SEAT_IDS.filter((id) => seats[id]);
  const count = taken.length;
  const canStart = count >= MIN_PLAYERS;
  const playing = meta.status === 'playing';

  return (
    <main className={styles.page}>
      <div className={styles.panel}>
        <h1 className={styles.title}>{`Table ${code}`}</h1>

        {playing ? (
          <p className={styles.copy} role="status">
            There’s a game on. You’re in for the next one.
          </p>
        ) : (
          (!isHost || count < MIN_PLAYERS) && <p className={styles.copy}>{WAITING_COPY}</p>
        )}

        <Chalkboard roomCode={code} scores={scores} className={styles.board} />

        <section aria-labelledby="seats-heading" className={styles.seatsSection}>
          <h2 id="seats-heading" className={styles.heading}>
            {`At the table (${count} of ${MAX_SEATS})`}
          </h2>
          <ul className={styles.seats}>
            {SEAT_IDS.map((id) => {
              const seat = seats[id];
              if (!seat) {
                return (
                  <li key={id} className={`${styles.seat} ${styles.empty}`} data-seat={id}>
                    <span className={styles.name}>Empty chair</span>
                  </li>
                );
              }
              const kind: SeatPresence =
                seat.kind === 'bot'
                  ? 'bot'
                  : seat.uid && presence[seat.uid]?.online
                    ? 'online'
                    : 'away';
              const you = seat.uid === myUid;
              const host = seat.kind === 'human' && seat.uid === meta.hostUid;
              return (
                <li
                  key={id}
                  className={`${styles.seat} ${styles[kind]}`}
                  data-seat={id}
                  data-presence={kind}
                >
                  <span className={styles.name}>{seat.name}</span>
                  {you && <span className={styles.tag}>You</span>}
                  {host && <span className={styles.tag}>Host</span>}
                  {kind === 'bot' ? (
                    <span className={styles.badge}>Bot</span>
                  ) : (
                    <span className={styles.presence}>
                      <span className={styles.dot} aria-hidden="true" />
                      {PRESENCE_LABEL[kind]}
                    </span>
                  )}
                  {isHost && kind === 'bot' && !playing && (
                    <Button
                      variant="ghost"
                      className={styles.remove}
                      icon={<UserMinus strokeWidth={1.75} aria-hidden="true" />}
                      aria-label={`Remove ${seat.name}`}
                      disabled={busy}
                      onClick={() => onRemoveBot(id)}
                    >
                      Remove
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {isHost && !playing && (
          <div className={styles.controls}>
            <Button
              variant="secondary"
              icon={<Bot strokeWidth={1.75} aria-hidden="true" />}
              disabled={busy || count >= MAX_SEATS}
              onClick={onAddBot}
            >
              Add bot
            </Button>
            <Button
              icon={<Play strokeWidth={1.75} aria-hidden="true" />}
              disabled={busy || !canStart}
              aria-describedby={canStart ? undefined : 'start-hint'}
              onClick={onStart}
            >
              Start game
            </Button>
            {!canStart && (
              <p id="start-hint" className={styles.hint}>
                Needs at least two at the table — invite a friend or add a bot.
              </p>
            )}
          </div>
        )}

        <Button variant="danger" className={styles.leave} disabled={busy} onClick={onLeave}>
          Leave the table
        </Button>
      </div>
    </main>
  );
}

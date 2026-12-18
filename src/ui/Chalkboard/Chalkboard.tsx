import { RoomCode } from '../RoomCode/RoomCode';
import styles from './Chalkboard.module.css';

export interface ScoreRow {
  /** Stable key (a uid, or the bot's name); defaults to the name. */
  id?: string;
  name: string;
  wins: number;
  /** Rounds finished as the Shithead. */
  shitheads: number;
  games: number;
}

export interface ChalkboardProps {
  roomCode: string;
  scores: readonly ScoreRow[];
  roomUrl?: string;
  className?: string;
}

/** The room code, then the scores in chalk (DESIGN_STYLE.md §9). */
export function Chalkboard({ roomCode, scores, roomUrl, className }: ChalkboardProps) {
  return (
    <section
      className={[styles.board, className ?? ''].filter(Boolean).join(' ')}
      aria-label={`Chalkboard for table ${roomCode.toUpperCase()}`}
    >
      <RoomCode code={roomCode} url={roomUrl} framed={false} />
      <h2 className={styles.heading}>Scores</h2>
      {scores.length === 0 ? (
        <p className={styles.empty}>No games yet</p>
      ) : (
        <table className={styles.scores}>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Wins</th>
              <th scope="col" className={styles.shithead}>
                Shithead
              </th>
              <th scope="col">Games</th>
            </tr>
          </thead>
          <tbody>
            {scores.map((row) => (
              <tr key={row.id ?? row.name}>
                <th scope="row">{row.name}</th>
                <td>{row.wins}</td>
                <td className={styles.shithead}>{row.shitheads}</td>
                <td>{row.games}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

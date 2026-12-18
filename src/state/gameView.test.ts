import { afterEach, describe, expect, it } from 'vitest';
import { player, playState } from '../engine/testUtils';
import { LocalDriver } from '../drivers';
import type { DriverSnapshot } from '../drivers';
import type { GameState } from '../engine';
import { connectDriver } from './connect';
import { deriveView, useGameView } from './gameView';
import { useSelection } from './selection';

const seats = {
  s0: { name: 'Sam', kind: 'human', presence: 'online', controller: 'self' },
} as const;
const snap = (state: GameState): DriverSnapshot => ({ state, seats, viewerSeat: 's0' });

describe('deriveView: the source switches hand → up → down', () => {
  it('plays from the hand while it holds cards', () => {
    const v = deriveView(
      snap(playState({ players: { s0: player(['9H'], ['KD'], ['2C', '3C', '4C']) } })),
    );
    expect(v.source).toBe('hand');
    expect(v.legalMoves).toContainEqual({ type: 'play', seat: 's0', cards: ['9H'] });
    expect(v.legalMoves.some((m) => m.type === 'play' && m.cards.includes('KD'))).toBe(false);
  });

  it('plays from the upcards once the hand and stock are empty', () => {
    const v = deriveView(
      snap(playState({ players: { s0: player([], ['KD', 'KS'], ['2C', '3C', '4C']) } })),
    );
    expect(v.source).toBe('up');
    expect(v.legalMoves).toContainEqual({ type: 'play', seat: 's0', cards: ['KD', 'KS'] });
  });

  it('plays a downcard once the upcards are gone', () => {
    const v = deriveView(snap(playState({ players: { s0: player([], [], [null, '3C', '4C']) } })));
    expect(v.source).toBe('down');
    expect(v.legalMoves).toEqual([
      { type: 'playDown', seat: 's0', slot: 1 },
      { type: 'playDown', seat: 's0', slot: 2 },
    ]);
  });

  it('goes back to the hand after picking up', () => {
    const v = deriveView(
      snap(playState({ players: { s0: player(['5D'], [], [null, '3C', '4C']) } })),
    );
    expect(v.source).toBe('hand');
  });

  it('derives the pile requirement and whose turn it is', () => {
    const v = deriveView(snap(playState({ pile: ['7D', '3S'], turn: 's1' })));
    expect(v.requirement).toEqual({ kind: 'sevenOrLower', rank: '7', hiddenByThree: true });
    expect(v.isViewerTurn).toBe(false);
    expect(v.legalMoves).toEqual([]);
  });
});

describe('connectDriver', () => {
  afterEach(() => {
    useGameView.getState().reset();
    useSelection.getState().clear();
  });

  it('feeds the store and clears the selection after every state change', async () => {
    const driver = new LocalDriver({ seats: [{ name: 'Sam' }, { name: 'Alex' }], seed: 3 });
    const disconnect = connectDriver(driver);
    const view = useGameView.getState().view;
    expect(view?.viewerSeat).toBe('s0');
    expect(view?.state.phase).toBe('rearrange');

    const [handCard] = driver.value.state.players.s0.hand;
    const [upCard] = driver.value.state.players.s0.up;
    if (!handCard || !upCard) throw new Error('Bad deal');
    useSelection.setState({ cards: [handCard] });
    await driver.submit({ type: 'swap', seat: 's0', handCard, upCard });
    expect(useSelection.getState().cards).toEqual([]);
    expect(useGameView.getState().view?.state.version).toBe(driver.value.state.version);

    useSelection.setState({ cards: ['AS'] });
    driver.setViewerSeat('s1');
    expect(useSelection.getState().cards).toEqual([]);
    expect(useGameView.getState().view?.viewerSeat).toBe('s1');

    disconnect();
    expect(useGameView.getState().view).toBeNull();
  });
});

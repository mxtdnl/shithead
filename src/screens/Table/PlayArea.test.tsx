import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Card, GameState } from '../../engine';
import { player, playState } from '../../engine/testUtils';
import { deriveView } from '../../state';
import { PlayArea, sortHand } from './PlayArea';

const seats = {
  s0: { name: 'Sam', kind: 'human', presence: 'online', controller: 'self' },
} as const;

function setup(state: GameState, selection: Card[] = []) {
  const handlers = {
    onToggle: vi.fn(),
    onPlay: vi.fn(),
    onPlayDown: vi.fn(),
    onPickUp: vi.fn(),
    onReadPile: vi.fn(),
  };
  const view = deriveView({ state, seats, viewerSeat: 's0' });
  const utils = render(
    <PlayArea view={view} selection={selection} roundLine="Your round" {...handlers} />,
  );
  return { ...handlers, ...utils };
}

const playButton = () => screen.getByRole('button', { name: /^Play/ });
const pickUpButton = () => screen.getByRole('button', { name: 'Pick up' });

describe('PlayArea: action bar', () => {
  const hand = player(['9H', '9S', '4C', 'KD']);

  it('disables both actions when it is not your round', () => {
    setup(playState({ turn: 's1', pile: ['8D'], players: { s0: hand } }));
    expect(playButton()).toBeDisabled();
    expect(pickUpButton()).toBeDisabled();
  });

  it('enables Pick up only when the pile is not empty', () => {
    setup(playState({ pile: [], players: { s0: hand } }));
    expect(pickUpButton()).toBeDisabled();
  });

  it('enables Pick up on a non-empty pile', () => {
    setup(playState({ pile: ['8D'], players: { s0: hand } }));
    expect(pickUpButton()).toBeEnabled();
  });

  it('enables Play only for a legal selection', () => {
    const state = playState({ pile: ['8D'], players: { s0: hand } });
    const { unmount } = setup(state);
    expect(playButton()).toBeDisabled();
    unmount();
    const legal = setup(state, ['9H', '9S']);
    expect(playButton()).toBeEnabled();
    expect(playButton()).toHaveTextContent('Play 2 × 9');
    legal.unmount();
    setup(state, ['4C']);
    expect(playButton()).toBeDisabled();
  });

  it('plays the selection', async () => {
    const { onPlay } = setup(playState({ pile: ['8D'], players: { s0: hand } }), ['KD']);
    await userEvent.click(playButton());
    expect(onPlay).toHaveBeenCalledWith(['KD']);
  });
});

describe('PlayArea: card states and sources', () => {
  it('marks hand cards playable, unplayable and selected', () => {
    setup(playState({ pile: ['8D'], players: { s0: player(['9H', '9S', '4C']) } }), ['9H']);
    expect(screen.getByRole('button', { name: 'Nine of hearts, selected' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nine of spades, playable' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Four of clubs, not playable' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('hand → upcards: upcards are buttons only when they are the source', () => {
    const { unmount } = setup(
      playState({ players: { s0: player(['5H'], ['KD', 'QC'], ['2C', '3C', '4C']) } }),
    );
    expect(screen.getByRole('group', { name: 'Your hand' })).toContainElement(
      screen.getByRole('button', { name: /Five of hearts/ }),
    );
    expect(screen.queryByRole('button', { name: /King of diamonds/ })).not.toBeInTheDocument();
    unmount();

    setup(
      playState({ pile: ['JD'], players: { s0: player([], ['KD', '5C'], ['2C', '3C', '4C']) } }),
    );
    const up = screen.getByRole('group', { name: 'Your upcards' });
    expect(up).toContainElement(screen.getByRole('button', { name: 'King of diamonds, playable' }));
    expect(screen.getByRole('button', { name: 'Five of clubs, not playable' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Face-down/ })).not.toBeInTheDocument();
  });

  it('upcards → downcards: tap one to play it blind', async () => {
    const { onPlayDown, onToggle } = setup(
      playState({ pile: ['JD'], players: { s0: player([], [], [null, '3C', '4C']) } }),
    );
    expect(
      screen.getByRole('group', { name: 'Your downcards: choose one to turn over' }),
    ).toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: /^Face-down card/ });
    expect(buttons).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Face-down card 3 of 3' }));
    expect(onPlayDown).toHaveBeenCalledWith(2);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('toggles the tapped hand card against the hand', async () => {
    const { onToggle } = setup(playState({ players: { s0: player(['9H', '4C']) } }));
    await userEvent.click(screen.getByRole('button', { name: /Nine of hearts/ }));
    expect(onToggle).toHaveBeenCalledWith('9H', ['4C', '9H']);
  });

  it('sorts the hand by rank', () => {
    expect(sortHand(['AS', '4C', 'TD', '4H', '2C'])).toEqual(['2C', '4C', '4H', 'TD', 'AS']);
  });
});

describe('PlayArea: keyboard (DESIGN_STYLE.md §14)', () => {
  const state = playState({ pile: ['8D'], players: { s0: player(['9H', '9S', 'KD']) } });

  it('Tab enters the hand at one card; arrows, Home and End move focus', async () => {
    setup(state);
    const user = userEvent.setup();
    await user.tab();
    expect(screen.getByRole('button', { name: /Nine of hearts/ })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: /Nine of spades/ })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('button', { name: /King of diamonds/ })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: /King of diamonds/ })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('button', { name: /Nine of hearts/ })).toHaveFocus();
    // Only one card in the tab order: the next Tab leaves the hand.
    await user.tab();
    expect(screen.getByRole('button', { name: 'Pick up' })).toHaveFocus();
  });

  it('Space toggles the focused card', async () => {
    const { onToggle } = setup(state);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard(' ');
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith('9H', ['9H', '9S', 'KD']);
  });

  it('Enter plays the selection, or the focused card alone', async () => {
    const withSelection = setup(state, ['9H', '9S']);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard('{Enter}');
    expect(withSelection.onPlay).toHaveBeenCalledWith(['9H', '9S']);
    expect(withSelection.onToggle).not.toHaveBeenCalled();
    withSelection.unmount();

    const none = setup(state);
    await user.tab();
    await user.keyboard('{End}{Enter}');
    expect(none.onPlay).toHaveBeenCalledWith(['KD']);
  });

  it('P picks up and R reads the pile', async () => {
    const { onPickUp, onReadPile } = setup(state);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard('p');
    expect(onPickUp).toHaveBeenCalledTimes(1);
    await user.keyboard('r');
    expect(onReadPile).toHaveBeenCalledTimes(1);
  });

  it('P does nothing on an empty pile', async () => {
    const { onPickUp } = setup(playState({ players: { s0: player(['9H']) } }));
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard('p');
    expect(onPickUp).not.toHaveBeenCalled();
  });

  it('Space on a downcard turns it over', async () => {
    const { onPlayDown } = setup(
      playState({ pile: ['JD'], players: { s0: player([], [], ['2C', '3C', null]) } }),
    );
    const user = userEvent.setup();
    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Face-down card 1 of 3' })).toHaveFocus();
    await user.keyboard('{ArrowRight} ');
    expect(onPlayDown).toHaveBeenCalledWith(1);
  });
});

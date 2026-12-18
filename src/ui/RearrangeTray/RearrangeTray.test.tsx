import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RearrangeTray, type RearrangeTrayProps } from './RearrangeTray';

function setup(props: Partial<RearrangeTrayProps> = {}) {
  const onSwap = vi.fn();
  const onReady = vi.fn();
  render(
    <RearrangeTray
      hand={['4C', '9H', 'KD']}
      up={['2S', '5D', 'AH']}
      down={['3C', '3D', '3H']}
      seat={0}
      canSwap
      viewerReady={false}
      onSwap={onSwap}
      onReady={onReady}
      readyList={[
        { name: 'Sam', ready: false },
        { name: 'Alex', ready: true },
      ]}
      {...props}
    />,
  );
  return { onSwap, onReady };
}

describe('RearrangeTray', () => {
  it('swaps a hand card with an upcard, tapped in either order', async () => {
    const { onSwap } = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Four of clubs' }));
    expect(screen.getByRole('button', { name: 'Four of clubs, selected' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ace of hearts' }));
    expect(onSwap).toHaveBeenCalledWith('4C', 'AH');

    await user.click(screen.getByRole('button', { name: 'Two of spades' }));
    await user.click(screen.getByRole('button', { name: 'King of diamonds' }));
    expect(onSwap).toHaveBeenLastCalledWith('KD', '2S');
  });

  it('a second card from the same side replaces the first; tapping again deselects', async () => {
    const { onSwap } = setup();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Four of clubs' }));
    await user.click(screen.getByRole('button', { name: 'Nine of hearts' }));
    expect(screen.getByRole('button', { name: 'Nine of hearts, selected' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Four of clubs' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Nine of hearts, selected' }));
    expect(screen.queryByRole('button', { name: /selected/ })).not.toBeInTheDocument();
    expect(onSwap).not.toHaveBeenCalled();
  });

  it('shows the downcards face down and who is ready', () => {
    setup();
    expect(screen.getAllByRole('img', { name: /^Face-down card/ })).toHaveLength(3);
    const list = screen.getByRole('list', { name: "Who's ready" });
    expect(list).toHaveTextContent('Sam, choosing');
    expect(list).toHaveTextContent('Alex, ready');
  });

  it('presses Ready', async () => {
    const { onReady } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Ready' }));
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('locks the cards once ready and says who it is waiting for', () => {
    setup({ canSwap: false, viewerReady: true });
    expect(screen.queryByRole('button', { name: 'Four of clubs' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ready — waiting' })).toBeDisabled();
    expect(screen.getByText('Waiting for Sam…')).toBeInTheDocument();
  });
});

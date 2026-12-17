import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ActionBar, playLabel } from './ActionBar';

describe('playLabel', () => {
  it('summarises the selection', () => {
    expect(playLabel(null)).toBe('Play');
    expect(playLabel({ count: 1, rank: '9' })).toBe('Play 9');
    expect(playLabel({ count: 2, rank: '9' })).toBe('Play 2 × 9');
    expect(playLabel({ count: 3, rank: 'T' })).toBe('Play 3 × 10');
    expect(playLabel({ count: 2, rank: 'K' })).toBe('Play 2 × King');
  });
});

describe('ActionBar', () => {
  const noop = () => {};

  it('is a labelled group with Play and Pick up', () => {
    render(<ActionBar selection={null} canPlay={false} canPickUp onPlay={noop} onPickUp={noop} />);
    expect(screen.getByRole('group', { name: 'Actions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Pick up' })).toBeEnabled();
  });

  it('enables Play for a legal selection and plays from the keyboard', async () => {
    const onPlay = vi.fn();
    render(
      <ActionBar
        selection={{ count: 2, rank: '9' }}
        canPlay
        canPickUp
        onPlay={onPlay}
        onPickUp={noop}
      />,
    );
    await userEvent.tab();
    const play = screen.getByRole('button', { name: 'Play 2 × 9' });
    expect(play).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onPlay).toHaveBeenCalledOnce();
  });

  it('keeps Play disabled for an illegal selection', () => {
    render(
      <ActionBar
        selection={{ count: 1, rank: '4' }}
        canPlay={false}
        canPickUp
        onPlay={noop}
        onPickUp={noop}
      />,
    );
    expect(screen.getByRole('button', { name: 'Play 4' })).toBeDisabled();
  });

  it('disables Pick up when the pile is empty and tabs past it', async () => {
    const onPickUp = vi.fn();
    render(
      <ActionBar
        selection={null}
        canPlay={false}
        canPickUp={false}
        onPlay={noop}
        onPickUp={onPickUp}
      />,
    );
    expect(screen.getByRole('button', { name: 'Pick up' })).toBeDisabled();
    await userEvent.tab();
    expect(document.body).toHaveFocus();
  });

  it('picks up with Space', async () => {
    const onPickUp = vi.fn();
    render(
      <ActionBar selection={null} canPlay={false} canPickUp onPlay={noop} onPickUp={onPickUp} />,
    );
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Pick up' })).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(onPickUp).toHaveBeenCalledOnce();
  });
});

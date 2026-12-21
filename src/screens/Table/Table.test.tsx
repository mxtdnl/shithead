import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  LocalDriver,
  type DriverListener,
  type DriverSnapshot,
  type GameDriver,
  type SeatMeta,
  type SubmitResult,
} from '../../drivers';
import { legalMoves, type Move, type SeatId } from '../../engine';
import { audio } from '../sound';
import { Table, type TableChat } from './Table';

const seats = [{ name: 'Sam' }, { name: 'Alex' }];

describe('Table', () => {
  it('opens the House rules from the table menu without leaving the game', async () => {
    const driver = new LocalDriver({ seats, seed: 11 });
    render(<Table driver={driver} onLeave={() => {}} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'House rules' }));
    const dialog = screen.getByRole('dialog', { name: 'House rules' });
    expect(within(dialog).getByRole('heading', { name: 'The specials' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'House rules' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Set out your table cards').length).toBeGreaterThan(0);
  });

  it('runs a game from rearrange to the first play', async () => {
    const driver = new LocalDriver({ seats, seed: 11, firstSeat: 0 });
    render(<Table driver={driver} onLeave={() => {}} />);
    const user = userEvent.setup();
    expect(screen.getAllByText('Set out your table cards').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Ready' }));
    expect(screen.getByRole('button', { name: 'Ready — waiting' })).toBeDisabled();

    await act(() => driver.submit({ type: 'ready', seat: 's1' }));
    expect(screen.getByText('Your round')).toBeInTheDocument();

    const hand = screen.getByRole('group', { name: 'Your hand' });
    const first = within(hand).getAllByRole('button', { name: /playable$/ })[0];
    if (!first) throw new Error('Nothing playable');
    await user.click(first);
    await user.click(screen.getByRole('button', { name: /^Play / }));
    expect(driver.value.state.last).toMatchObject({ type: 'play', seat: 's0' });
    expect(screen.getAllByText("Alex's round").length).toBeGreaterThan(0);
    expect(screen.getByText(/^Sam played .+\. Alex's round\.$/)).toBeInTheDocument();
  });

  it('shows the WinnerSign with Rematch and Leave when the game is over', async () => {
    const driver = new LocalDriver({ seats, seed: 11 });
    const onRematch = vi.fn();
    const onLeave = vi.fn();
    // Play the game out with the first non-pickup move each turn, then sit down.
    for (const seat of ['s0', 's1'] as const) await driver.submit({ type: 'ready', seat });
    for (let i = 0; i < 2000 && driver.value.state.phase === 'play'; i++) {
      const s = driver.value.state;
      const moves = legalMoves(s, s.turn);
      const move = moves.find((m) => m.type !== 'pickup') ?? moves[0];
      if (!move) break;
      await driver.submit(move);
    }
    render(<Table driver={driver} onRematch={onRematch} onLeave={onLeave} />);
    expect(driver.value.state.phase).toBe('finished');
    const sign = screen.getByRole('group', { name: 'Game over' });
    expect(within(sign).getByRole('heading', { name: /wins!$/ })).toBeInTheDocument();
    expect(within(sign).getByText(/^Shithead: /)).toBeInTheDocument();
    await userEvent.click(within(sign).getByRole('button', { name: 'Rematch' }));
    expect(onRematch).toHaveBeenCalledTimes(1);
    await userEvent.click(within(sign).getByRole('button', { name: 'Leave' }));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});

/** A LocalDriver whose seat metadata a test can change, as a live table's would. */
class LiveishDriver implements GameDriver {
  readonly local = new LocalDriver({ seats, seed: 11, firstSeat: 0 });
  private meta: Partial<Record<SeatId, SeatMeta>> = {};
  private readonly listeners = new Set<DriverListener>();
  refuse = false;

  private snap(): DriverSnapshot {
    const base = this.local.value;
    const merged: Partial<Record<SeatId, SeatMeta>> = { ...base.seats };
    for (const [seat, over] of Object.entries(this.meta)) {
      merged[seat as SeatId] = { ...(base.seats[seat as SeatId] as SeatMeta), ...over };
    }
    return { ...base, seats: merged };
  }
  setSeat(seat: SeatId, over: Partial<SeatMeta>) {
    this.meta = { ...this.meta, [seat]: { ...this.meta[seat], ...over } };
    for (const l of this.listeners) l(this.snap());
  }
  subscribe(listener: DriverListener) {
    this.listeners.add(listener);
    listener(this.snap());
    return () => void this.listeners.delete(listener);
  }
  async submit(move: Move): Promise<SubmitResult> {
    if (this.refuse) {
      return {
        ok: false,
        error: { code: 'STALE_OR_ILLEGAL', message: 'Too slow — the table moved on.' },
      };
    }
    const r = await this.local.submit(move);
    for (const l of this.listeners) l(this.snap());
    return r;
  }
  dispose() {}
}

describe('Table at a live table', () => {
  it('asks before leaving during a game', async () => {
    const onLeave = vi.fn();
    render(<Table driver={new LiveishDriver()} onLeave={onLeave} confirmLeave />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Leave the table' }));
    const dialog = screen.getByRole('dialog', { name: 'Leave the table?' });
    await user.click(within(dialog).getByRole('button', { name: 'Stay' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onLeave).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Leave the table' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Leave the table?' })).getByRole('button', {
        name: 'Leave',
      }),
    );
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('has no Leave button at a practice table', () => {
    render(<Table driver={new LiveishDriver()} onLeave={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Leave the table' })).not.toBeInTheDocument();
  });

  it('shows a player stepping outside, the landlord stepping in, and their return', () => {
    const driver = new LiveishDriver();
    render(<Table driver={driver} onLeave={() => {}} />);
    const alex = () => screen.getByRole('region', { name: "Alex's seat" });

    act(() => driver.setSeat('s1', { presence: 'offline', awaySecondsLeft: 42 }));
    expect(within(alex()).getByText('Stepped outside')).toBeInTheDocument();
    expect(within(alex()).getByText('42 seconds before the landlord steps in')).toBeInTheDocument();
    expect(screen.getAllByText('Alex stepped outside').length).toBeGreaterThan(0);

    act(() => driver.setSeat('s1', { controller: 'bot', awaySecondsLeft: undefined }));
    expect(alex()).toHaveAttribute('data-presence', 'takeover');
    expect(within(alex()).getByText("The landlord's playing for Alex")).toBeInTheDocument();

    act(() => driver.setSeat('s1', { controller: 'self', presence: 'online' }));
    expect(alex()).toHaveAttribute('data-presence', 'online');
    expect(screen.getAllByText("Alex's back at the table").length).toBeGreaterThan(0);
  });

  it('turns a refused move into a gentle toast', async () => {
    const driver = new LiveishDriver();
    driver.refuse = true;
    render(<Table driver={driver} onLeave={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ready' }));
    expect(await screen.findByText('Too slow — the table moved on.')).toBeInTheDocument();
  });

  it('plays the game’s sounds as the state moves on', async () => {
    const play = vi.spyOn(audio, 'play');
    try {
      const driver = new LocalDriver({ seats, seed: 11, firstSeat: 0 });
      render(<Table driver={driver} onLeave={() => {}} />);
      await act(() => driver.submit({ type: 'ready', seat: 's0' }));
      await act(() => driver.submit({ type: 'ready', seat: 's1' }));
      // The game opens on your turn.
      expect(play.mock.calls.map((c) => c[0])).toEqual(['chime']);
      const move = legalMoves(driver.value.state, 's0').find((m) => m.type === 'play');
      if (!move) throw new Error('No play');
      await act(() => driver.submit(move));
      expect(play.mock.calls.map((c) => c[0])).toContain('snap');
    } finally {
      play.mockRestore();
    }
  });

  it('shows live chat in the rail, with an unread count while it is folded away', async () => {
    const chat: TableChat = {
      messages: [{ id: 'a', uid: 'u2', name: 'Alex', text: 'Evening', ts: 1 }],
      myUid: 'me',
      send: vi.fn(() => Promise.resolve()),
    };
    const driver = new LocalDriver({ seats, seed: 11 });
    const { rerender } = render(<Table driver={driver} onLeave={() => {}} chat={chat} />);
    expect(screen.getByRole('log', { name: 'Chat messages' })).toHaveTextContent('Evening');

    await userEvent.click(screen.getByRole('button', { name: 'Chat' }));
    expect(screen.getByRole('button', { name: 'Chat' })).toHaveAttribute('aria-expanded', 'false');
    const more = {
      ...chat,
      messages: [
        ...(chat.messages ?? []),
        { id: 'b', uid: 'u2', name: 'Alex', text: 'Ouch', ts: 2 },
      ],
    };
    rerender(<Table driver={driver} onLeave={() => {}} chat={more} />);
    expect(screen.getByRole('button', { name: 'Chat, 1 unread' })).toBeInTheDocument();
    expect(screen.getByTestId('unread-badge')).toHaveTextContent('1');

    await userEvent.click(screen.getByRole('button', { name: 'Chat, 1 unread' }));
    expect(screen.getByRole('button', { name: 'Chat' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByTestId('unread-badge')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Cheers!' }));
    expect(chat.send).toHaveBeenCalledWith('Cheers!');
  });
});

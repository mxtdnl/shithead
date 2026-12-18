import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { DbMeta, DbSeats } from '../../net/types';
import { Lobby, WAITING_COPY, type LobbyProps } from './Lobby';

const meta: DbMeta = { hostUid: 'alice', createdAt: 1, status: 'lobby', gameNumber: 0 };
const two: DbSeats = {
  s0: { kind: 'human', uid: 'alice', name: 'Alice', joinedAt: 1, controller: 'self' },
  s1: { kind: 'human', uid: 'bob', name: 'Bob', joinedAt: 2, controller: 'self' },
};

function renderLobby(props: Partial<LobbyProps> = {}) {
  const handlers = {
    onAddBot: vi.fn(),
    onRemoveBot: vi.fn(),
    onStart: vi.fn(),
    onLeave: vi.fn(),
  };
  render(
    <Lobby
      code="KTRB"
      myUid="alice"
      meta={meta}
      seats={two}
      presence={{ alice: { online: true, lastChanged: 1 }, bob: { online: false, lastChanged: 1 } }}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

const seatRow = (name: string) => screen.getByText(name).closest('li') as HTMLElement;

describe('Lobby', () => {
  it('shows the room code on the chalkboard', () => {
    renderLobby();
    expect(screen.getByRole('heading', { level: 1, name: 'Table KTRB' })).toBeInTheDocument();
    expect(screen.getByTestId('room-code')).toHaveTextContent('KTRB');
  });

  it('lists seats with presence, host and you', () => {
    renderLobby();
    expect(screen.getByRole('heading', { name: 'At the table (2 of 5)' })).toBeInTheDocument();
    expect(within(seatRow('Alice')).getByText('At the table')).toBeInTheDocument();
    expect(within(seatRow('Alice')).getByText('You')).toBeInTheDocument();
    expect(within(seatRow('Alice')).getByText('Host')).toBeInTheDocument();
    expect(within(seatRow('Bob')).getByText('Stepped outside')).toBeInTheDocument();
    expect(screen.getAllByText('Empty chair')).toHaveLength(3);
  });

  it('gives the host Add bot and Start game, and Start needs two seats', async () => {
    const one = renderLobby({ seats: { s0: two.s0 } });
    expect(screen.getByRole('button', { name: 'Start game' })).toBeDisabled();
    expect(screen.getByText(WAITING_COPY)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add bot' }));
    expect(one.onAddBot).toHaveBeenCalled();
  });

  it('starts with two seats', async () => {
    const handlers = renderLobby();
    await userEvent.click(screen.getByRole('button', { name: 'Start game' }));
    expect(handlers.onStart).toHaveBeenCalled();
  });

  it('badges bots and lets the host remove them', async () => {
    const handlers = renderLobby({
      seats: { ...two, s2: { kind: 'bot', name: 'Landlord', joinedAt: 3 } },
    });
    expect(within(seatRow('Landlord')).getByText('Bot')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove Landlord' }));
    expect(handlers.onRemoveBot).toHaveBeenCalledWith('s2');
  });

  it('disables Add bot at five seats', () => {
    renderLobby({
      seats: {
        ...two,
        s2: { kind: 'bot', name: 'Landlord', joinedAt: 3 },
        s3: { kind: 'bot', name: 'Barmaid', joinedAt: 4 },
        s4: { kind: 'bot', name: 'Old Tom', joinedAt: 5 },
      },
    });
    expect(screen.getByRole('button', { name: 'Add bot' })).toBeDisabled();
  });

  it('shows others the waiting copy and no host controls', async () => {
    const handlers = renderLobby({ myUid: 'bob' });
    expect(screen.getByText(WAITING_COPY)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add bot' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start game' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Leave the table' }));
    expect(handlers.onLeave).toHaveBeenCalled();
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoomCode } from './RoomCode';

afterEach(() => {
  vi.restoreAllMocks();
  // Remove the share stub so later tests see the clipboard path.
  delete (navigator as { share?: unknown }).share;
});

describe('RoomCode', () => {
  it('shows the code in capitals', () => {
    render(<RoomCode code="abcd" />);
    expect(screen.getByTestId('room-code')).toHaveTextContent('ABCD');
    expect(screen.getByText('Room code')).toBeInTheDocument();
  });

  it('copies the link to the clipboard when sharing is unavailable', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<RoomCode code="ABCD" url="https://example.test/room/ABCD" />);
    await user.tab();
    const button = screen.getByRole('button', { name: 'Copy link to table ABCD' });
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(writeText).toHaveBeenCalledWith('https://example.test/room/ABCD');
    expect(await screen.findByRole('status')).toHaveTextContent('Link copied');
  });

  it('uses the share sheet where available', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    render(<RoomCode code="WXYZ" url="https://example.test/room/WXYZ" />);
    await userEvent.click(screen.getByRole('button', { name: 'Share link to table WXYZ' }));
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://example.test/room/WXYZ' }),
    );
  });

  it('stays quiet when the share sheet is dismissed', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('cancelled', 'AbortError'));
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    render(<RoomCode code="WXYZ" />);
    await userEvent.click(screen.getByRole('button', { name: 'Share link to table WXYZ' }));
    expect(screen.getByRole('status')).toHaveTextContent('');
  });
});

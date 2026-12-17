import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';
import { Drawer } from './Drawer';

function DrawerHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Scores
      </button>
      <Drawer open={open} title="The chalkboard" onClose={() => setOpen(false)}>
        <p>Sam 2 wins</p>
      </Drawer>
    </>
  );
}

const tabs = [
  { id: 'scores', label: 'Scores', content: <p>Sam 2 wins</p> },
  { id: 'chat', label: 'Chat', content: <p>Cheers!</p> },
];

describe('Drawer', () => {
  it('opens as a named dialog, closes on Escape and restores focus', async () => {
    const user = userEvent.setup();
    render(<DrawerHarness />);
    const opener = screen.getByRole('button', { name: 'Scores' });
    await user.click(opener);
    expect(screen.getByRole('dialog', { name: 'The chalkboard' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('closes when the handle is dragged far enough', () => {
    const onClose = vi.fn();
    render(
      <Drawer open title="The chalkboard" onClose={onClose}>
        <p>Scores</p>
      </Drawer>,
    );
    const handle = screen.getByRole('button', { name: 'Close The chalkboard' });
    fireEvent.pointerDown(handle, { clientX: 0, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 40, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(handle, { clientX: 0, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 200, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('BottomSheet', () => {
  it('shows tabs and switches with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<BottomSheet open title="The snug" onClose={() => {}} tabs={tabs} />);
    expect(screen.getByRole('dialog', { name: 'The snug' })).toBeInTheDocument();
    const scores = screen.getByRole('tab', { name: 'Scores' });
    expect(scores).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Scores' })).toHaveTextContent('Sam 2 wins');
    scores.focus();
    await user.keyboard('{ArrowRight}');
    const chat = screen.getByRole('tab', { name: 'Chat' });
    expect(chat).toHaveFocus();
    expect(chat).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Chat' })).toHaveTextContent('Cheers!');
    await user.keyboard('{ArrowRight}');
    expect(scores).toHaveFocus();
  });

  it('closes from its close button', async () => {
    const onClose = vi.fn();
    render(<BottomSheet open title="The snug" onClose={onClose} tabs={tabs} />);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

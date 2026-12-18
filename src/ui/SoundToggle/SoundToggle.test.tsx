import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { SETTINGS_KEY, useSettings } from '../../state';
import { SoundToggle } from './SoundToggle';

beforeEach(() => {
  localStorage.clear();
  useSettings.getState().reload();
});

describe('SoundToggle', () => {
  it('opens a popover with a switch and slider for each channel', async () => {
    render(<SoundToggle />);
    const button = screen.getByRole('button', { name: 'Sound settings' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('switch', { name: 'Sound' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Effects' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Fire and room' })).not.toBeChecked();
    expect(screen.getByRole('slider', { name: 'Sound volume' })).toHaveValue('80');
    expect(screen.getByRole('slider', { name: 'Effects volume' })).toHaveValue('70');
    expect(screen.getByRole('slider', { name: 'Fire and room volume' })).toHaveValue('50');
  });

  it('mutes at once and shows it on the button', async () => {
    render(<SoundToggle />);
    await userEvent.click(screen.getByRole('button', { name: 'Sound settings' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Sound' }));
    expect(useSettings.getState().master.on).toBe(false);
    expect(screen.getByRole('button', { name: 'Sound settings (muted)' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}').master.on).toBe(false);
  });

  it('sets volumes from the sliders', async () => {
    render(<SoundToggle />);
    await userEvent.click(screen.getByRole('button', { name: 'Sound settings' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Effects volume' }), {
      target: { value: '35' },
    });
    expect(useSettings.getState().effects.volume).toBeCloseTo(0.35);
  });

  it('closes on Escape, returning focus to the button, and on a click outside', async () => {
    render(
      <>
        <SoundToggle />
        <p>Outside</p>
      </>,
    );
    const button = screen.getByRole('button', { name: 'Sound settings' });
    await userEvent.click(button);
    await userEvent.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
    await userEvent.click(button);
    await userEvent.click(screen.getByText('Outside'));
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TextInput } from './TextInput';

describe('TextInput', () => {
  it('has a visible label tied to the field', () => {
    render(<TextInput label="Your name" />);
    const input = screen.getByRole('textbox', { name: 'Your name' });
    expect(screen.getByText('Your name').tagName).toBe('LABEL');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('describes the field with its hint and error', () => {
    render(<TextInput label="Room code" hint="Four letters" error="No table with that code" />);
    const input = screen.getByRole('textbox', { name: 'Room code' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Four letters No table with that code');
  });

  it('takes focus from the keyboard and accepts typing', async () => {
    render(<TextInput label="Your name" />);
    await userEvent.tab();
    const input = screen.getByRole('textbox', { name: 'Your name' });
    expect(input).toHaveFocus();
    await userEvent.keyboard('Sam');
    expect(input).toHaveValue('Sam');
  });

  it('focuses the field when the label is clicked', async () => {
    render(<TextInput label="Your name" />);
    await userEvent.click(screen.getByText('Your name'));
    expect(screen.getByRole('textbox', { name: 'Your name' })).toHaveFocus();
  });
});

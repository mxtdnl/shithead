import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toast } from './Toast';
import { MAX_VISIBLE_TOASTS, TOAST_MS, ToastProvider, useToast } from './ToastProvider';

const holder: { api?: ReturnType<typeof useToast> } = {};
function Grab() {
  const api = useToast();
  useEffect(() => {
    holder.api = api;
  });
  return null;
}
const api = {
  show: (...args: Parameters<ReturnType<typeof useToast>['show']>) => holder.api?.show(...args),
};

describe('Toast', () => {
  it('shows its message and an optional dismiss button', () => {
    const onDismiss = vi.fn();
    render(<Toast message="Into the fire!" onDismiss={onDismiss} />);
    expect(screen.getByText('Into the fire!')).toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'Dismiss' }).click());
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

describe('ToastProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('announces toasts in a polite live region and clears them after 4 s', () => {
    render(
      <ToastProvider>
        <Grab />
      </ToastProvider>,
    );
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    act(() => api.show("Sam's back at the table"));
    expect(region).toHaveTextContent("Sam's back at the table");
    act(() => vi.advanceTimersByTime(TOAST_MS));
    expect(region).toHaveTextContent('');
  });

  it('queues beyond the visible limit', () => {
    render(
      <ToastProvider>
        <Grab />
      </ToastProvider>,
    );
    act(() => {
      for (let i = 1; i <= MAX_VISIBLE_TOASTS + 1; i++) api.show(`Toast ${i}`);
    });
    expect(screen.queryByText(`Toast ${MAX_VISIBLE_TOASTS + 1}`)).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(TOAST_MS));
    expect(screen.getByText(`Toast ${MAX_VISIBLE_TOASTS + 1}`)).toBeInTheDocument();
    expect(screen.queryByText('Toast 1')).not.toBeInTheDocument();
  });

  it('can drop the oldest instead of queueing', () => {
    render(
      <ToastProvider overflow="dropOldest">
        <Grab />
      </ToastProvider>,
    );
    act(() => {
      for (let i = 1; i <= MAX_VISIBLE_TOASTS + 1; i++) api.show(`Toast ${i}`);
    });
    expect(screen.getByText(`Toast ${MAX_VISIBLE_TOASTS + 1}`)).toBeInTheDocument();
    expect(screen.queryByText('Toast 1')).not.toBeInTheDocument();
  });

  it('throws outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Grab />)).toThrow(/ToastProvider/);
  });
});

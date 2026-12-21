import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SeatPlaque } from './SeatPlaque';

describe('SeatPlaque', () => {
  it('names the seat and shows presence, counts and upcards', () => {
    render(
      <SeatPlaque
        name="Sam"
        presence="online"
        handCount={5}
        downCount={3}
        upcards={['9H', 'KS']}
      />,
    );
    const seat = screen.getByRole('region', { name: "Sam's seat" });
    expect(within(seat).getByText('At the table')).toBeInTheDocument();
    expect(within(seat).getByText('5 cards in hand, 3 face down')).toBeInTheDocument();
    const upcards = within(seat).getByRole('list', { name: 'Upcards' });
    expect(within(upcards).getByRole('img', { name: 'Nine of hearts' })).toBeInTheDocument();
    expect(within(upcards).getByRole('img', { name: 'King of spades' })).toBeInTheDocument();
  });

  it('draws the hand as a fan of backs, capped with a remainder', () => {
    const { container, rerender } = render(
      <SeatPlaque name="Sam" presence="online" handCount={4} downCount={3} upcards={[]} />,
    );
    const fan = () => container.querySelector('[data-zone="hand"]') as HTMLElement;
    expect(fan().querySelectorAll(':scope > svg')).toHaveLength(4);
    rerender(<SeatPlaque name="Sam" presence="online" handCount={14} downCount={3} upcards={[]} />);
    expect(fan().querySelectorAll(':scope > svg')).toHaveLength(10);
    expect(fan()).toHaveTextContent('+4');
    rerender(
      <SeatPlaque name="Sam" presence="online" compact handCount={14} downCount={3} upcards={[]} />,
    );
    expect(fan().querySelectorAll(':scope > svg')).toHaveLength(6);
    expect(fan()).toHaveTextContent('+8');
  });

  it('marks the active turn with text as well as the glow', () => {
    render(
      <SeatPlaque name="Alex" presence="online" isTurn handCount={1} downCount={0} upcards={[]} />,
    );
    expect(screen.getByText("Alex's round")).toBeInTheDocument();
    expect(screen.getByText('1 card in hand, 0 face down')).toBeInTheDocument();
  });

  it('shows the bot badge', () => {
    render(
      <SeatPlaque
        name="Landlord"
        presence="online"
        isBot
        handCount={3}
        downCount={3}
        upcards={[]}
      />,
    );
    expect(screen.getByText('Bot')).toBeInTheDocument();
  });

  it('counts down while a player has stepped outside', () => {
    render(
      <SeatPlaque
        name="Jo"
        presence="away"
        awaySecondsLeft={42}
        handCount={3}
        downCount={3}
        upcards={[]}
      />,
    );
    expect(screen.getByText('Stepped outside')).toBeInTheDocument();
    expect(screen.getByText('42 seconds before the landlord steps in')).toBeInTheDocument();
  });

  it('says when the landlord has taken over', () => {
    render(<SeatPlaque name="Jo" presence="takeover" handCount={3} downCount={3} upcards={[]} />);
    expect(screen.getByText("The landlord's playing for Jo")).toBeInTheDocument();
  });
});

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Card, PileRequirement } from '../../engine';
import { TableScene, type SceneSeat } from './TableScene';

const seat = (name: string, upcards: Card[] = []): SceneSeat => ({
  name,
  presence: 'online',
  handCount: 3,
  downCount: 3,
  upcards,
});

const beatNine: PileRequirement = { kind: 'beat', rank: '9', hiddenByThree: true };

function renderScene(props: Partial<Parameters<typeof TableScene>[0]> = {}) {
  return render(
    <TableScene
      seats={[seat('You'), seat('Sam', ['KS']), seat('Alex'), seat('Jo')]}
      viewerSeat={0}
      turnSeat={1}
      stockCount={20}
      pile={['5C', '7D', '8S', '9H', '3S']}
      requirement={beatNine}
      burnedCount={12}
      breakpoint="desktop"
      {...props}
    />,
  );
}

describe('TableScene', () => {
  it('lays out every opponent and the viewer per DESIGN_STYLE.md §2.1', () => {
    const { container } = renderScene();
    const slots = [...container.querySelectorAll<HTMLElement>('[data-slot]')].map((el) => [
      el.dataset.seatAnchor,
      el.dataset.slot,
    ]);
    expect(slots).toEqual([
      ['1', 'left'],
      ['2', 'top'],
      ['3', 'right'],
      ['0', 'bottom'],
    ]);
    expect(screen.getByRole('region', { name: "Sam's seat" })).toBeInTheDocument();
    expect(screen.getByText("Sam's round")).toBeInTheDocument();
  });

  it('shows the stock count, the fire count and the pile rule', () => {
    renderScene();
    expect(screen.getByRole('img', { name: 'Stock, 20 cards left' })).toBeInTheDocument();
    expect(screen.getByText('20 in the stock')).toBeInTheDocument();
    expect(screen.getByText('12 in the fire')).toBeInTheDocument();
    expect(screen.getByText('Beat 9 (under the 3)')).toBeInTheDocument();
  });

  it('draws the top four cards of the pile, the 3 marked as not counting', () => {
    renderScene();
    const pile = screen.getByRole('group', { name: 'Wastepile, 5 cards, Three of spades on top' });
    const cards = within(pile)
      .getAllByRole('img')
      .filter((el) => el.hasAttribute('data-motion-key'));
    expect(cards.map((c) => c.dataset.motionKey)).toEqual(['7D', '8S', '9H', '3S']);
    expect(cards[3]?.className).toMatch(/three/);
    expect(cards[2]?.className).not.toMatch(/three/);
  });

  it("says the stock's dry when it is empty", () => {
    renderScene({ stockCount: 0, pile: [], requirement: { kind: 'any', hiddenByThree: false } });
    expect(screen.getByText("Last orders — stock's dry")).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Wastepile, empty' })).toBeInTheDocument();
    expect(screen.getByText('Anything goes')).toBeInTheDocument();
  });

  it('puts opponents in one compact row on phones, in turn order', () => {
    const { container } = renderScene({ breakpoint: 'phone', viewerSeat: 2 });
    const row = [...container.querySelectorAll<HTMLElement>('[data-slot="row"]')];
    expect(row.map((el) => el.dataset.seatAnchor)).toEqual(['3', '0', '1']);
  });
});

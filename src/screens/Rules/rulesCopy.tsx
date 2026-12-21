import type { ReactNode } from 'react';
import type { Card } from '../../engine';

/**
 * The House rules (README.md, the canonical specification) in the landlord's voice.
 * Each section names the README heading it retells in `readme`; Rules.test.ts checks that
 * every README heading has exactly one section, so a rule change cannot skip this screen.
 */
export interface RuleSection {
  /** Anchor id on the Rules screen. */
  id: string;
  /** The "### " heading under README.md "## House rules" that this section retells. */
  readme: string;
  title: string;
  body: ReactNode;
  /** A small illustration: a row of cards, face up (null = face down). */
  cards?: readonly (Card | null)[];
  /** What the illustration shows, for its caption. */
  caption?: string;
}

export const RULE_SECTIONS: readonly RuleSection[] = [
  {
    id: 'the-pack',
    readme: 'Cards',
    title: 'The pack',
    body: (
      <>
        <p>
          One ordinary pack of 52, no jokers. Aces are high, so the cards run 2, 3, 4 and so on up
          to 10, then Jack, Queen, King, Ace.
        </p>
        <p>Four cards have tricks up their sleeve: the 2, 3, 7 and 10. More on those below.</p>
      </>
    ),
    cards: ['2H', '3S', '7D', 'TC', 'AS'],
    caption: 'The specials, and the ace on top',
  },
  {
    id: 'the-deal',
    readme: 'Deal',
    title: 'The deal',
    body: (
      <>
        <p>Two to five round the table. Play goes clockwise.</p>
        <p>
          Everyone gets three <strong>downcards</strong> face down in a row, three{' '}
          <strong>upcards</strong> face up on top of them, then three cards in hand. The rest go in
          the middle, face down, as the <strong>stock</strong>.
        </p>
      </>
    ),
    cards: [null, null, null, 'KH', '5C', '9D'],
    caption: 'Three downcards, three upcards',
  },
  {
    id: 'setting-out',
    readme: 'Rearranging',
    title: 'Setting out your cards',
    body: (
      <>
        <p>
          Before anyone plays, swap any of your hand cards with any of your upcards, as often as you
          like. Your downcards stay where they are, and no peeking.
        </p>
        <p>
          Press <strong>Ready</strong> when you’re happy. The game starts once everyone is; the bots
          are always ready.
        </p>
      </>
    ),
  },
  {
    id: 'who-goes-first',
    readme: 'Who goes first',
    title: 'Who goes first',
    body: (
      <>
        <p>The first game at a table: whoever fate picks.</p>
        <p>
          After that, last game’s Shithead leads off: the one who was left holding the most cards. A
          tie is settled at random, and if the Shithead’s gone home, it’s random again.
        </p>
      </>
    ),
  },
  {
    id: 'where-you-play-from',
    readme: 'Card sources',
    title: 'Where you play from',
    body: (
      <>
        <p>Each round you play from one place only:</p>
        <ol>
          <li>Your hand, while you have any cards in it.</li>
          <li>Your upcards, once your hand is empty and the stock has run dry.</li>
          <li>Your downcards, once your hand and upcards are both gone.</li>
        </ol>
        <p>
          Never mix them: your last hand card can’t go down with a matching upcard, however much
          you’d like it to.
        </p>
      </>
    ),
  },
  {
    id: 'the-card-that-counts',
    readme: 'The effective top card',
    title: 'The card that counts',
    body: (
      <>
        <p>
          You play against the top card of the pile that isn’t a 3. A 3 is see-through, so look
          underneath it.
        </p>
        <p>If the pile is empty, or nothing but 3s, there’s nothing to beat: anything goes.</p>
      </>
    ),
    cards: ['9C', '3H'],
    caption: 'A 3 on a 9: you still have to beat the 9',
  },
  {
    id: 'what-you-can-play',
    readme: 'A legal play',
    title: 'What you can play',
    body: (
      <>
        <p>
          Put down one card, or several of the same rank. From your downcards it’s exactly one,
          turned over blind.
        </p>
        <ul>
          <li>A 2, a 3 or a 10 can always go down.</li>
          <li>On an empty pile, or on a 2, anything goes.</li>
          <li>On a 7, it must be 7 or lower.</li>
          <li>Otherwise, match or beat the card that counts.</li>
        </ul>
      </>
    ),
    cards: ['8D', '8S', '8H'],
    caption: 'Three eights together: a fine play on a 6',
  },
  {
    id: 'the-specials',
    readme: 'Special cards',
    title: 'The specials',
    body: (
      <ul>
        <li>
          <strong>2, the reset.</strong> Goes on anything, and anything can follow it.
        </li>
        <li>
          <strong>3, the invisible.</strong> Goes on anything. The next player plays against the
          card beneath it.
        </li>
        <li>
          <strong>7, seven or lower.</strong> The next card must be a 2 to 7, or a 10. It still
          holds with a 3 on top.
        </li>
        <li>
          <strong>10, the burn.</strong> Goes on anything, even an empty pile. The whole pile, 10
          and all, goes into the fire, and you go again.
        </li>
        <li>
          <strong>Four of a kind, the burn.</strong> When the top four cards of the pile are the
          same rank, the pile burns just as for a 10, whether one player laid all four or they built
          up over several rounds. They must be four in a row: a 3 between them breaks the run, so 8,
          8, 3, 8 and another 8 won’t burn. Four 3s, four 2s and four 7s burn like any other four.
        </li>
      </ul>
    ),
    cards: ['2C', '3D', '7S', 'TH'],
    caption: 'Reset, invisible, seven or lower, burn',
  },
  {
    id: 'after-you-play',
    readme: 'Resolving a play, in order',
    title: 'After you play, in order',
    body: (
      <ol>
        <li>Your cards go on the pile.</li>
        <li>If you played a 10, or the top four cards are four of a kind, the pile burns.</li>
        <li>
          Holding fewer than three in your hand? Draw from the stock until you have three, or the
          stock runs dry.
        </li>
        <li>No cards left anywhere? You win, and the game ends there and then.</li>
        <li>
          After a burn you go again, from wherever you’re playing, onto the empty pile. Otherwise
          it’s the next player’s round, clockwise.
        </li>
      </ol>
    ),
  },
  {
    id: 'picking-up',
    readme: 'Picking up',
    title: 'Picking up',
    body: (
      <>
        <p>
          Instead of playing, you can pick up the whole pile whenever there’s something on it, and
          you must when you’ve nothing you can play.
        </p>
        <p>
          Picking up ends your round. With an empty pile you can always play something, so you’ll
          never be made to pick up.
        </p>
      </>
    ),
  },
  {
    id: 'your-upcards',
    readme: 'Upcards',
    title: 'Your upcards',
    body: (
      <>
        <p>
          Once your hand is empty and the stock has run dry, play from your upcards: one, or several
          of the same rank.
        </p>
        <p>
          Can’t play one, or would rather not? Pick up the pile. Then play your hand down to nothing
          before you go back to your upcards.
        </p>
      </>
    ),
    cards: ['QS', 'QD', '4H'],
    caption: 'A pair of queens can go down together',
  },
  {
    id: 'your-downcards',
    readme: 'Downcards',
    title: 'Your downcards',
    body: (
      <>
        <p>
          With your hand and upcards gone, choose a downcard without looking. It’s turned face up
          onto the pile.
        </p>
        <p>
          If it’s a legal play, it counts like any other, burns included; after a burn you turn over
          another. If it isn’t, you pick up the whole pile, that card too, and your round ends. Then
          play your hand down to nothing before you try another downcard.
        </p>
      </>
    ),
    cards: [null, null, null],
    caption: 'Three downcards, chosen blind',
  },
  {
    id: 'last-orders',
    readme: 'End of the game',
    title: 'Last orders',
    body: (
      <>
        <p>The game ends the moment someone has no cards left. They win.</p>
        <p>
          Whoever is holding the most cards at that moment is the round’s <strong>Shithead</strong>{' '}
          (if it’s a tie, everyone tied shares the honour), and they lead the next game.
        </p>
      </>
    ),
  },
];

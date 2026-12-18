import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playCue } from './choreography';
import { measure, KEY_ATTR } from './flip';
import { readMotionTokens } from './motionTokens';

/*
 * A card that leaves the table becomes a ghost in the motion layer. React may reuse the
 * leaving card's DOM node for the card now in its place (an upcard is played and the
 * downcard beneath becomes the button): the ghost must not take that node away.
 */
describe('ghosts of cards that left', () => {
  let original: typeof Element.prototype.animate | undefined;
  beforeEach(() => {
    original = Element.prototype.animate;
    Element.prototype.animate = vi.fn(
      () => ({ finished: new Promise(() => {}), cancel() {} }) as unknown as Animation,
    );
  });
  afterEach(() => {
    if (original) Element.prototype.animate = original;
    else delete (Element.prototype as Partial<Element>).animate;
    document.body.innerHTML = '';
  });

  for (const reduced of [true, false]) {
    it(`leave a reused node in the scene (${reduced ? 'reduced' : 'full'} motion)`, () => {
      document.body.innerHTML = `
        <div id="root">
          <div data-motion-anchor="pile"></div>
          <div data-zone="up" id="slot"><button ${KEY_ATTR}="TH">10</button></div>
          <div data-motion-layer id="layer"></div>
        </div>`;
      const root = document.getElementById('root') as HTMLElement;
      const layer = document.getElementById('layer') as HTMLElement;
      const before = measure(root);
      // React re-renders the same <button> as the downcard now on top.
      const button = root.querySelector('button') as HTMLButtonElement;
      button.setAttribute(KEY_ATTR, 'down:0:0');
      const after = measure(root);

      playCue(
        root,
        layer,
        { id: 1, kind: 'burn', seat: 0 },
        before,
        after,
        readMotionTokens(),
        reduced,
      );

      expect(button.parentElement?.id).toBe('slot');
      expect(button.getAttribute(KEY_ATTR)).toBe('down:0:0');
      expect(layer.querySelectorAll('[data-motion-ghost]').length).toBeGreaterThan(0);
    });
  }
});

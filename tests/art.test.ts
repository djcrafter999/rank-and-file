import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { clientOf, drawn, itemsOf, PROJECT } from '../modules/board/drawing.ts';
import { BADGES } from '../modules/board/overlay.ts';
import { boardGame, greenOf, seated } from '../modules/board/testing.ts';
import { KINDS } from '../modules/chess/rules.ts';
import { draw, matchesGolden, readPng } from './golden.ts';

/** The Well Dispute with its rope and a row over it. */
const WELL_AREA = { x: 20, y: 15, w: 11, h: 11 };
const BADGE = 16;

const badges = readPng(new URL('../content/sprites/badges.png', import.meta.url));
/** Which pixels of a badge are drawn on. */
const shapeOf = (frame: number): boolean[] =>
  Array.from({ length: BADGE * BADGE }, (_, i) => {
    const [x, y] = [(frame % 6) * BADGE + (i % BADGE), Math.floor(frame / 6) * BADGE + Math.floor(i / BADGE)];
    return (badges.data[(y * badges.width + x) * 4 + 3] ?? 0) > 0;
  });

test('each piece has an outline of its own, the same on both sides', () => {
  const shapes = KINDS.map((_, i) => shapeOf(i));
  for (const [i, a] of shapes.entries()) {
    expect(shapeOf(i + KINDS.length), KINDS[i] ?? '').toEqual(a);
    for (const [j, b] of shapes.entries()) {
      if (j <= i) continue;
      // Of 256 pixels, filled in one and empty in the other.
      const apart = a.filter((full, k) => full !== b[k]).length;
      expect(apart, `${KINDS[i]} and ${KINDS[j]}`).toBeGreaterThanOrEqual(20);
    }
  }
});

scenario('the Well Dispute at the start looks as it should, and no badge is on a name', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e2', bea: 'd2', cat: 'f1', sid: 'e7', tom: 'd8' });
  await world.advance({ ticks: 2 });
  const client = clientOf(ann);
  const { picture, tags } = draw(PROJECT, greenOf(world), WELL_AREA, itemsOf(client));
  expect(tags.map((tag) => tag.name)).toEqual(expect.arrayContaining(['ann', 'bea', 'cat', 'sid', 'tom']));
  for (const { name, x, y, w, h } of tags)
    for (const badge of drawn(client, BADGES)) {
      // The last row of a badge is empty, and the line round the hat may touch the plate.
      const [left, right, top, bottom] = [badge.x - 0.5, badge.x + 0.5, badge.y - 0.25, badge.y + 0.2];
      expect(left < x + w && right > x && top < y + h && bottom - 0.1 > y, `${name} is under a badge`).toBe(false);
    }
  matchesGolden(picture, 'well-dispute-start');
});

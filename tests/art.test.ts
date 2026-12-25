import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { clientOf, drawn, itemsAfter, itemsOf, PROJECT } from '../modules/board/drawing.ts';
import { BADGES, HEADS, MARKERS } from '../modules/board/overlay.ts';
import { boardGame, greenOf, offer, playMove, seated } from '../modules/board/testing.ts';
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

  await offer(ann, 'e2e4');
  await world.advance({ ticks: 2 });
  matchesGolden(draw(PROJECT, greenOf(world), WELL_AREA, itemsAfter(clientOf(ann), 2000)).picture, 'well-dispute-offer');
});

scenario('an offer, the last move, a call and a ribbon look as they should', async (t) => {
  const world = await boardGame(t);
  const { ann, sid } = await seated(world, { ann: 'e2', bea: 'd2', sid: 'e7', tom: 'd8' });
  for (const [by, move] of [[ann, 'a2a3'], [sid, 'g8f6'], [ann, 'h2h3'], [sid, 'b8c6']] as const) {
    await playMove(world, by, move);
    await world.advance({ ticks: 1 });
  }
  await offer(ann, 'g1f3');
  expect(await sid.intent('crowd:call', { square: 'g1' })).toEqual({ ok: true });
  await world.advance({ ticks: 2 });
  const client = clientOf(sid);
  const count = (frame: number) => drawn(client, MARKERS).filter((i) => i.frame === frame).length;
  // Number 1, the last move's two squares, the call, and a ribbon a side.
  expect([1, 10, 12, 13].map(count)).toEqual([1, 2, 1, 2]);
  matchesGolden(draw(PROJECT, greenOf(world), WELL_AREA, itemsAfter(client, 2000)).picture, 'well-dispute-marks');
});

test('each arrow head points its own way, clockwise from east', () => {
  // Each head is lopsided along its own way: more of it lies behind its point than ahead.
  const markers = readPng(new URL('../content/sprites/markers.png', import.meta.url));
  for (const [i, frame] of HEADS.entries()) {
    let [x, y] = [0, 0];
    for (let k = 0; k < 32 * 32; k++)
      if ((markers.data[(Math.floor(k / 32) * markers.width + frame * 32 + (k % 32)) * 4 + 3] ?? 0) > 0) {
        x += 15.5 - (k % 32);
        y += 15.5 - Math.floor(k / 32);
      }
    const way = (Math.round((Math.atan2(y, x) / Math.PI) * 8) + 16) % 16;
    expect(way, `frame ${frame}`).toBe(i);
  }
});

test('each Umpire has a figure of their own', () => {
  const sheet = readPng(new URL('../content/sprites/umpire.png', import.meta.url));
  const animations = PROJECT.sprites.get('rank-and-file:umpire' as never)?.animations ?? {};
  const pictures = ['hob', 'ottoline', 'pip', 'marrow', 'wenna'].map((name) => {
    const [frame = -1] = animations[name]?.frames ?? [];
    return Array.from({ length: 32 }, (_, y) => Buffer.from(sheet.data.subarray((y * sheet.width + frame * 32) * 4, (y * sheet.width + frame * 32 + 32) * 4)).toString('hex')).join();
  });
  expect(new Set(pictures).size).toBe(5);
});

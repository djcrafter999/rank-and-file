import type { Bot } from '@flagstone-engine/bots';
import type { EffectItem, HeadlessClient } from '@flagstone-engine/client';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { clientOf, itemsOf } from '../modules/board/drawing.ts';
import { glows } from '../modules/board/motion.ts';
import { BoardState } from '../modules/board/shared.ts';
import { boardGame, FLOOR, FORCED, greenOf, offer, playMove, RULES, run, seated, tileOf, WELL } from '../modules/board/testing.ts';
import { boardView } from '../modules/board/view.ts';

/** A browser of which only the particles are looked at, and that is sent on what its bot gets. */
class Watcher {
  private readonly client: HeadlessClient;
  private read: number;
  private now = 0;

  constructor(private readonly bot: Bot, less = () => false) {
    this.client = clientOf(bot, { only: ['board'], less });
    this.read = bot.received.length;
    this.pass(5000); // whatever burst before is over
  }

  /** What is drawn some time after the news since the last look has come in, at ten frames a second. */
  pass(ms: number): readonly EffectItem[] {
    for (const message of this.bot.received.slice(this.read)) this.client.receive(message);
    this.read = this.bot.received.length;
    let items = this.look();
    for (const end = this.now + ms; this.now < end; ) {
      this.now += 100;
      items = this.look();
    }
    return items;
  }

  /** One frame. A particle has its floor; the marks of the board's overlay have none. */
  private look(): readonly EffectItem[] {
    this.client.setClock(this.now);
    this.client.frame(this.now);
    return itemsOf(this.client, this.now).filter((i) => 'floor' in i);
  }
}

/** The items within some tiles of the middle of a square. */
const near = (items: readonly EffectItem[], square: string, reach: number): EffectItem[] => {
  const { x, y } = tileOf(square);
  return items.filter((i) => 'x' in i && Math.hypot(i.x - x - 0.5, i.y - y - 0.5) <= reach);
};

scenario('a capture, a check, a promotion and a mate each burst at their own square', async (t) => {
  const world = await boardGame(t);
  const eve = await world.bot('eve');
  run(world, 'teleport eve 32 20');
  const { ann, sid } = await seated(world, { ann: 'c7', sid: 'h8' }, '3r3k/2P5/1R6/8/8/8/8/K5R1 w');
  await world.advance(FLOOR);
  const watcher = new Watcher(eve);
  expect(watcher.pass(100)).toEqual([]);

  // The pawn takes on d8, becomes a queen there and gives check to h8.
  await playMove(world, ann, 'c7d8');
  let items = watcher.pass(100);
  expect(near(items, 'd8', 1)).toHaveLength(14 + 20);
  expect(near(items, 'h8', 0.1)).toMatchObject([{ kind: 'sprite', sprite: 'rank-and-file:markers', frame: 14 }]);
  expect(items).toHaveLength(35);
  expect(watcher.pass(3000)).toEqual([]);

  // The king has one move, which plays itself.
  await world.advance(FORCED);
  expect(world.server.modules.use('board').pieceOn(WELL, 'h7')).toBe(sid.self().id);
  expect(watcher.pass(100)).toEqual([]);
  await playMove(world, ann, 'd8g8');
  items = watcher.pass(100);
  // The result follows once the move has been seen, with 70 scraps in each side's colours.
  expect(near(items, 'h7', 0.1).filter((i) => i.kind === 'sprite')).toHaveLength(1);
  expect(items).toHaveLength(1 + 140);
  const [a8, h1] = [tileOf('a8'), tileOf('h1')];
  for (const i of items) {
    if (!('x' in i)) throw new Error('A scrap has a place.');
    expect(i.x > a8.x - 1 && i.x < h1.x + 2 && i.y > a8.y - 1.5 && i.y < h1.y + 2).toBe(true);
  }
  expect(watcher.pass(4000)).toEqual([]);
});

/** The squares that glow in a side's colour, from what the browser draws: every one of them, and nothing beside them. */
function expectGlow(items: readonly EffectItem[], side: 'chalk' | 'soot', squares: readonly string[]): void {
  for (const square of squares) expect(near(items, square, 0.8).length, square).toBeGreaterThan(0);
  for (const item of items) {
    if (item.kind !== 'circle' || typeof item.color !== 'number') throw new Error('A glow is made of circles.');
    expect(squares.some((square) => near([item], square, 0.8).length === 1)).toBe(true);
    const [red, blue] = [item.color >> 16, item.color & 255];
    expect(red < blue ? 'chalk' : 'soot').toBe(side);
  }
}

scenario('each offer glows on its square in the colour of its side until the turn ends, and nine offers are few particles', async (t) => {
  const world = await boardGame(t);
  const chalk = { ann: 'a2', bea: 'b2', cat: 'c2', dan: 'd2', eli: 'e2' };
  const { sid, ...side } = await seated(world, { ...chalk, sid: 'e7' });
  /** Every square of the board that glows, and how. */
  const glowing = () => {
    const { entities } = greenOf(world);
    const state = entities.with(BoardState).map((id) => entities.get(id, BoardState)).find((s) => s?.board === WELL);
    const view = state === undefined ? null : boardView(state);
    return view === null ? null : glows(view, 0, 1000).map(({ id, at }) => `${id} ${at.x},${at.y}`);
  };
  const glow = (id: string, square: string) => `rank-and-file:${id} ${tileOf(square).x},${tileOf(square).y}`;
  const watcher = new Watcher(sid);
  expect(glowing()).toEqual([]);
  expect(watcher.pass(100)).toEqual([]);

  // Two offers to one square have one glow.
  await offer(side.ann, 'b1c3');
  await world.advance({ ticks: 2 });
  await offer(side.bea, 'c2c3');
  await world.advance({ ticks: 2 });
  expect(glowing()).toEqual([glow('offer_glow', 'c3')]);
  expectGlow(watcher.pass(1000), 'chalk', ['c3']);
  await offer(side.ann, 'a2a3');
  await offer(side.bea, 'b2b4');
  await offer(side.cat, 'c2c4');
  await offer(side.cat, 'd2d4');
  await offer(side.dan, 'e2e4');
  await offer(side.dan, 'f2f4');
  await offer(side.eli, 'g2g4');
  await world.advance({ ticks: 2 });
  expect(world.server.modules.use('board').offers(WELL)).toHaveLength(9);
  expect(glowing()).toHaveLength(8);
  const all = watcher.pass(3000);
  expectGlow(all, 'chalk', ['c3', 'a3', 'b4', 'c4', 'd4', 'e4', 'f4', 'g4']);
  expect(all.length).toBeGreaterThan(20);
  expect(all.length).toBeLessThan(200);

  // The clock runs out, and the glow goes with the turn.
  await world.advance({ ms: RULES.well.clockMs + 2000 });
  expect(glowing()).toEqual([]);
  expect(watcher.pass(3000)).toEqual([]);

  await offer(sid, 'e7e5');
  await world.advance({ ticks: 2 });
  expect(glowing()).toEqual([glow('offer_glow_soot', 'e5')]);
  expectGlow(watcher.pass(1000), 'soot', ['e5']);
  // A match that ends in the middle of a turn leaves none either, once the last have faded.
  run(world, 'board:reset well_dispute');
  await world.advance({ ticks: 2 });
  expect(glowing()).toEqual([]);
  expect(watcher.pass(2200)).toEqual([]);
});

scenario('a player whose system asks for less motion sees no glow and no confetti, and still sees the check', async (t) => {
  let less = true;
  const world = await boardGame(t);
  const { ann, bea } = await seated(world, { ann: 'h1', bea: 'a1', sid: 'a8' }, 'k7/8/1K6/8/8/8/8/R6Q w');
  const watcher = new Watcher(bea, () => less);
  await offer(ann, 'h1h8');
  await world.advance({ ticks: 2 });
  expect(watcher.pass(1000)).toEqual([]);
  // The setting is read as it is now, not as it was when the page opened.
  less = false;
  expectGlow(watcher.pass(1000), 'chalk', ['h8']);
  less = true;
  expect(watcher.pass(2200)).toEqual([]);
  await playMove(world, ann, 'h1h8');
  await world.advance({ ticks: 2 });
  expect(world.server.modules.use('board').phase(WELL)).toBe('finished');
  expect(watcher.pass(100)).toMatchObject([{ kind: 'sprite', sprite: 'rank-and-file:markers', frame: 14 }]);
});

scenario('a player whose system asks for less motion still sees a capture, a check and a promotion', async (t) => {
  const world = await boardGame(t);
  const { ann, sid } = await seated(world, { ann: 'c7', sid: 'h8' }, '3r3k/2P5/1R6/8/8/8/8/K5R1 w');
  await world.advance(FLOOR);
  const watcher = new Watcher(sid, () => true);
  await playMove(world, ann, 'c7d8');
  const items = watcher.pass(100);
  expect(near(items, 'd8', 1)).toHaveLength(14 + 20);
  expect(near(items, 'h8', 0.1)).toHaveLength(1);
});

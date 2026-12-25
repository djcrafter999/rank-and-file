import type { Bot } from '@flagstone-engine/bots';
import type { EffectItem, HeadlessClient } from '@flagstone-engine/client';
import { Emitters } from '@flagstone-engine/particles/shared';
import { Position } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { clientOf, itemsOf } from '../modules/board/drawing.ts';
import { boardGame, FLOOR, FORCED, greenOf, offer, playMove, RULES, run, seated, tileOf, WELL } from '../modules/board/testing.ts';

/** A browser that draws only the particles, and is sent on what its bot gets. */
class Watcher {
  private readonly client: HeadlessClient;
  private read: number;
  private now = 0;

  constructor(private readonly bot: Bot) {
    this.client = clientOf(bot, { only: ['particles'] });
    this.read = bot.received.length;
    this.pass(20_000); // whatever burst before is over
  }

  /** What is drawn some time after the news since the last look has come in. */
  pass(ms: number): readonly EffectItem[] {
    for (const message of this.bot.received.slice(this.read)) this.client.receive(message);
    this.read = this.bot.received.length;
    this.now += ms;
    this.client.setClock(this.now);
    return itemsOf(this.client, this.now);
  }

  get count(): number {
    return this.client.use('particles').count();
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

scenario('each offer glows on its square in the colour of its side until the turn ends, and nine offers are few particles', async (t) => {
  const world = await boardGame(t);
  const chalk = { ann: 'a2', bea: 'b2', cat: 'c2', dan: 'd2', eli: 'e2' };
  const { sid, ...side } = await seated(world, { ...chalk, sid: 'e7' });
  const glows = () => {
    const { entities } = greenOf(world);
    return entities.with(Emitters, Position).map((id) => {
      const { x, y } = entities.get(id, Position) ?? { x: 0, y: 0 };
      return `${entities.get(id, Emitters)?.ids.join()} ${x},${y}`;
    });
  };
  const glow = (id: string, square: string) => `rank-and-file:${id} ${tileOf(square).x},${tileOf(square).y}`;
  expect(glows()).toEqual([]);

  // Two offers to one square have one glow.
  await offer(side.ann, 'b1c3');
  await offer(side.bea, 'c2c3');
  await world.advance({ ticks: 1 });
  expect(glows()).toEqual([glow('offer_glow', 'c3')]);
  await offer(side.ann, 'a2a3');
  await offer(side.bea, 'b2b4');
  await offer(side.cat, 'c2c4');
  await offer(side.cat, 'd2d4');
  await offer(side.dan, 'e2e4');
  await offer(side.dan, 'f2f4');
  await offer(side.eli, 'g2g4');
  await world.advance({ ticks: 2 });
  expect(world.server.modules.use('board').offers(WELL)).toHaveLength(9);
  expect(glows()).toHaveLength(8);
  const watcher = new Watcher(sid);
  watcher.pass(1000);
  expect(watcher.count).toBeGreaterThan(20);
  expect(watcher.count).toBeLessThan(200);

  // The clock runs out, and the glow goes with the turn.
  await world.advance({ ms: RULES.well.clockMs + 2000 });
  expect(glows()).toEqual([]);
  watcher.pass(3000);
  expect(watcher.count).toBe(0);

  await offer(sid, 'e7e5');
  await world.advance({ ticks: 1 });
  expect(glows()).toEqual([glow('offer_glow_soot', 'e5')]);
  // A match that ends in the middle of a turn leaves none either.
  run(world, 'board:reset well_dispute');
  await world.advance({ ticks: 1 });
  expect(glows()).toEqual([]);
});

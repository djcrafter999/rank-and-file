import type { Bot } from '@flagstone-engine/bots';
import { Position } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { rosterContent } from '../board/roster.ts';
import { BoardRoster, BoardState } from '../board/shared.ts';
import { at, boardGame, offer, onBench, playMove, run, seated, WELL } from '../board/testing.ts';
import { boardView } from '../board/view.ts';
import { type Kind, KINDS } from '../chess/rules.ts';
import { honoursContent, tagsOf } from './honours-panel.ts';
import { ribbons } from './overlay.ts';
import { type Honour, Standing } from './shared.ts';

const standing = (bot: Bot) => {
  const found = bot.entities().map((e) => e.get(Standing)).find((s) => s !== undefined);
  if (found === undefined) throw new Error('No standing in view.');
  return found;
};
/** Who a bot sees wearing the ribbons, Chalk's first. */
const worn = (bot: Bot) => [standing(bot).ribbons.chalk?.name ?? null, standing(bot).ribbons.soot?.name ?? null];
const board = (world: TestWorld) => world.server.modules.use('board');

/** Plays a move of one side offered by one of its players and backed by the others. */
async function carried(world: TestWorld, by: Bot, others: readonly Bot[], move: string): Promise<void> {
  await offer(by, move);
  for (const bot of others) await bot.intent('board:back', { offer: 1 });
  while (board(world).phase(WELL) !== 'playing') await world.advance({ ticks: 1 });
  while (board(world).phase(WELL) === 'playing') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
}

scenario('R34: the ribbon comes at 2 offers played, stays on a tie and moves when it is passed', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, sid } = await seated(world, { ann: 'e2', bea: 'd2', sid: 'e7' });
  const eve = await world.bot('eve');
  run(world, 'teleport eve 17 20');
  await world.advance({ ticks: 1 });
  const chalk = [ann, bea];
  const turn = async (by: Bot, move: string, reply: string) => {
    await carried(world, by, chalk.filter((b) => b !== by), move);
    // Soot's one player is the only offerer of the side.
    await playMove(world, sid, reply);
    await world.advance({ ticks: 1 });
  };
  await turn(ann, 'a2a3', 'a7a6');
  expect(worn(eve)).toEqual([null, null]);
  await turn(ann, 'a3a4', 'a6a5');
  expect(worn(eve)).toEqual(['ann', 'sid']);
  await turn(bea, 'b2b3', 'b7b6');
  await turn(bea, 'h2h3', 'h7h6');
  expect(worn(eve)).toEqual(['ann', 'sid']); // two each: Ann was first
  await turn(bea, 'h3h4', 'h6h5');
  expect(worn(eve)).toEqual(['bea', 'sid']);
  // Someone who leaves takes no ribbon along.
  await bea.intent('board:leave', {});
  await world.advance({ ticks: 1 });
  expect(worn(eve)).toEqual(['ann', 'sid']);
});

scenario('R34: a benched player can wear the ribbon, drawn on them where they stand', async (t) => {
  const world = await boardGame(t);
  const { ann, sid } = await seated(world, { ann: 'e4', sid: 'e8' }, '4k3/8/8/5p2/4P3/8/P6P/4K3 w');
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'a2a3');
  await playMove(world, sid, 'e8e7');
  await playMove(world, ann, 'a3a4');
  await playMove(world, sid, 'f5e4');
  await world.advance({ ticks: 1 });
  expect(onBench('chalk', at(world, ann.self().id))).toBe(true);
  expect(worn(sid)).toEqual(['ann', 'sid']);
  const where = (id: number) => sid.see(id)?.get(Position);
  const bench = at(world, ann.self().id) ?? { x: 0, y: 0 };
  expect(ribbons(standing(sid), where)).toMatchObject([
    { frame: 13, x: bench.x + 0.22, y: bench.y + 0.74 },
    { frame: 13, x: 25.22, y: 18.74 }, // e7
  ]);
});

scenario('titles: 10, 50 and 250 offers played show as Loud, Caller and Voice of the Green in the Players panel', async (t) => {
  const world = await boardGame(t);
  const places = { ann: 'e2', bea: 'd2', cat: 'c2', dee: 'b2', sid: 'e7' };
  const bots = await seated(world, places);
  for (const [name, n] of Object.entries({ ann: 10, bea: 50, cat: 250, dee: 9 }))
    run(world, `flags:set ${name} rank-and-file:offers_played ${n}`);
  await world.advance({ ticks: 1 });
  const { sid } = bots;
  const state = sid.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
  const players = sid.entities().map((e) => e.get(BoardRoster)).find((r) => r !== undefined)?.players;
  const view = state && boardView(state, players);
  if (!view) throw new Error('No board in view.');
  const names = Object.fromEntries(KINDS.map((k) => [k, k])) as Record<Kind, string>;
  const content = rosterContent({ view, names, forfeitAt: 3, switches: undefined, tags: (name) => tagsOf(standing(sid), name) });
  const tags = content.sides.flatMap((s) => s.players.map((p) => [p.name, p.tags]));
  expect(Object.fromEntries(tags)).toEqual({
    ann: ['Loud'],
    bea: ['Caller'],
    cat: ['Voice of the Green'],
    dee: [],
    sid: [],
  });
});

test('the honours panel lists the fourteen honours, the title and what the next one takes', () => {
  const panel = (played: number) => honoursContent((honour: Honour) => (honour === 'offers_played' ? played : 1));
  expect(panel(0)).toMatchObject({ title: 'No title yet', next: 'Loud at 10 offers played. You have 0.' });
  expect(panel(10)).toMatchObject({ title: 'Loud', next: 'Caller at 50 offers played. You have 10.' });
  expect(panel(249)).toMatchObject({ title: 'Caller', next: 'Voice of the Green at 250 offers played. You have 249.' });
  expect(panel(250)).toMatchObject({ title: 'Voice of the Green', next: '' });
  expect(panel(3).rows).toHaveLength(14);
  expect(panel(3).rows).toContainEqual({ name: 'Offers played', count: 3 });
});

test('the Players panel names the ribbon beside the title', () => {
  const s = { board: WELL, ribbons: { chalk: { entity: 1, name: 'ann' }, soot: null }, titles: { ann: 'Loud' } };
  expect(tagsOf(s, 'ann')).toEqual(['Loud', "Caller's ribbon"]);
  expect(tagsOf(s, 'bea')).toEqual([]);
});

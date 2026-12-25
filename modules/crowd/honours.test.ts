import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { WELCOMED } from '../board/shared.ts';
import { back, boardGame, offer, playMove, run, seated, WELL } from '../board/testing.ts';
import type { Honour } from './shared.ts';

type Counts = Partial<Record<Honour, number>>;

/** A bot's honours, without the flag prefix. That they were shown the welcome panel is not one (docs/content.md). */
function honours(world: TestWorld, bot: Bot): Counts {
  const all = world.server.modules.use('flags').all(bot.self().id as never, 'rank-and-file:');
  const { [WELCOMED]: _, ...counted } = all;
  return Object.fromEntries(Object.entries(counted).map(([flag, n]) => [flag.slice('rank-and-file:'.length), n]));
}

/** Runs something and gives what it added to each bot's honours: nothing is left out. */
async function added(world: TestWorld, bots: readonly Bot[], doing: () => Promise<unknown>): Promise<Counts[]> {
  const before = bots.map((b) => honours(world, b));
  await doing();
  return bots.map((bot, i) =>
    Object.fromEntries(
      Object.entries(honours(world, bot))
        .map(([k, n]) => [k, n - (before[i]?.[k as Honour] ?? 0)] as const)
        .filter(([, n]) => n !== 0),
    ),
  );
}

const phase = (world: TestWorld) => world.server.modules.use('board').phase(WELL);
/** Waits until a move is chosen, whoever chooses it. */
const chosen = async (world: TestWorld) => {
  while (phase(world) !== 'playing') await world.advance({ ticks: 1 });
};
const settled = async (world: TestWorld) => {
  await chosen(world);
  while (phase(world) === 'playing') await world.advance({ ticks: 1 });
};
/** What offering a move and having it played gives its offerer. */
const PLAYED = { offers_played: 1, backed_right: 1 };

scenario('R35: offers_made goes up for a new offer, not for a repeat of a live one', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cat, sid } = await seated(world, { ann: 'e2', bea: 'd2', cat: 'c2', sid: 'e7' });
  const all = [ann, bea, cat, sid];
  expect(await added(world, all, () => offer(ann, 'e2e4'))).toEqual([{ offers_made: 1 }, {}, {}, {}]);
  expect(await added(world, all, () => offer(bea, 'e2e4'))).toEqual([{}, {}, {}, {}]);
  expect(await added(world, all, () => offer(ann, 'e2e5'))).toEqual([{}, {}, {}, {}]);
});

scenario('R35: offers_played goes up for who offered the move, not for the piece that moved', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cat, sid } = await seated(world, { ann: 'e2', bea: 'd2', cat: 'c2', sid: 'e7' });
  await world.advance({ seconds: 3 });
  await offer(ann, 'd2d4');
  // Ann moves their own back away, so only the offer is theirs.
  await offer(ann, 'g1f3');
  await back(bea, 1);
  const got = await added(world, [ann, bea, cat, sid], async () => {
    await back(cat, 1);
    await chosen(world);
  });
  expect(got).toEqual([{ offers_played: 1 }, { backed_right: 1 }, { backed_right: 1 }, {}]);
});

scenario('R35: backed_right goes up for a back on the move played, and not for another back', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cat, sid } = await seated(world, { ann: 'e2', bea: 'd2', cat: 'c2', sid: 'e7' });
  await world.advance({ seconds: 3 });
  await offer(ann, 'g1f3');
  await offer(cat, 'b1c3');
  const got = await added(world, [ann, bea, cat, sid], async () => {
    await back(bea, 1);
    await chosen(world);
  });
  expect(got).toEqual([PLAYED, { backed_right: 1 }, {}, {}]);
});

scenario('R35: captures and times_taken go up for the taker and the taken', async (t) => {
  const world = await boardGame(t);
  // Bea offers; Ann is the pawn that takes, and Sid the pawn that is taken.
  const { ann, bea, sid, tom } = await seated(world, { ann: 'e4', bea: 'e1', sid: 'd5', tom: 'e8' }, '4k3/8/8/3p4/4P3/8/P7/4K3 w');
  await world.advance({ seconds: 3 });
  await offer(bea, 'e4d5');
  const got = await added(world, [ann, bea, sid, tom], async () => {
    await back(ann, 1);
    await chosen(world);
  });
  expect(got).toEqual([{ captures: 1, backed_right: 1 }, PLAYED, { times_taken: 1 }, {}]);
});

scenario("R35: a statue's capture is nobody's", async (t) => {
  const world = await boardGame(t);
  const { bea } = await seated(world, { bea: 'e1', tom: 'e8' }, '4k3/8/8/3p4/4P3/8/P7/4K3 w');
  await world.advance({ seconds: 3 });
  expect(await added(world, [bea], () => offer(bea, 'e4d5'))).toEqual([{ offers_made: 1, ...PLAYED }]);
});

scenario('R35: promotions goes up for the pawn, not for who offered it', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, sid } = await seated(world, { ann: 'b7', bea: 'e1', sid: 'h7' }, '8/1P5k/8/8/8/8/8/4K3 w');
  await world.advance({ seconds: 3 });
  await offer(bea, 'b7b8', 'rook');
  const got = await added(world, [ann, bea, sid], async () => {
    await back(ann, 1);
    await chosen(world);
  });
  expect(got).toEqual([{ promotions: 1, backed_right: 1 }, PLAYED, {}]);
});

scenario('R35: checks_given goes up for the piece whose move gives check', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, sid } = await seated(world, { ann: 'a1', bea: 'g1', sid: 'e8' }, '4k3/8/8/8/8/8/8/R5K1 w');
  await world.advance({ seconds: 3 });
  await offer(bea, 'a1a8');
  const got = await added(world, [ann, bea, sid], async () => {
    await back(ann, 1);
    await chosen(world);
  });
  expect(got).toEqual([{ checks_given: 1, backed_right: 1 }, PLAYED, {}]);
});

scenario('R35: mates_delivered goes up for the piece that mates, and a mate is a check; the win is counted when the match ends', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, sid } = await seated(world, { ann: 'a1', bea: 'g6', sid: 'g8' }, '6k1/8/6K1/8/8/8/8/R7 w');
  await world.advance({ seconds: 3 });
  await offer(bea, 'a1a8');
  const mate = await added(world, [ann, bea, sid], async () => {
    await back(ann, 1);
    await chosen(world);
  });
  expect(mate).toEqual([{ mates_delivered: 1, checks_given: 1, backed_right: 1 }, PLAYED, {}]);
  const end = await added(world, [ann, bea, sid], () => settled(world));
  expect(end).toEqual([{ games_played: 1, games_won: 1 }, { games_played: 1, games_won: 1 }, { games_played: 1 }]);
});

scenario('R35: games_played goes up for everyone seated when a match ends, and games_won for the winners', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, sid } = await seated(world, { ann: 'e2', bea: 'd2', sid: 'e7' });
  const eve = await world.bot('eve');
  run(world, 'teleport eve 17 20');
  // Bea leaves before the end, so the match is not one they finished.
  await bea.intent('board:leave', {});
  const got = await added(world, [ann, bea, sid, eve], () => sid.intent('board:switch', { which: 'flag', on: true }));
  expect(phase(world)).toBe('finished');
  expect(got).toEqual([{ games_played: 1, games_won: 1 }, {}, { games_played: 1 }, {}]);
});

scenario('R35: games_drawn goes up for both sides of a draw', async (t) => {
  const world = await boardGame(t);
  const { ann, sid } = await seated(world, { ann: 'e2', sid: 'e7' });
  await ann.intent('board:switch', { which: 'shake', on: true });
  const got = await added(world, [ann, sid], () => sid.intent('board:switch', { which: 'shake', on: true }));
  expect(got).toEqual([
    { games_played: 1, games_drawn: 1 },
    { games_played: 1, games_drawn: 1 },
  ]);
});

scenario('R35: called_it goes up for a right call and not for a wrong one', async (t) => {
  const world = await boardGame(t);
  const { ann, sid, tom } = await seated(world, { ann: 'e2', sid: 'e7', tom: 'd7' });
  await world.advance({ seconds: 3 });
  await sid.intent('crowd:call', { square: 'e2' });
  await tom.intent('crowd:call', { square: 'd2' });
  const got = await added(world, [ann, sid, tom], () => offer(ann, 'e2e4'));
  expect(got).toEqual([{ offers_made: 1, ...PLAYED }, { called_it: 1 }, {}]);
});

scenario('R35: points_of_order goes up for one raised, and not for one refused', async (t) => {
  const world = await boardGame(t);
  const { ann, bea } = await seated(world, { ann: 'e2', bea: 'd2', sid: 'e7' });
  const raise = (bot: Bot) => bot.intent('crowd:pointOfOrder', {});
  expect(await added(world, [ann, bea], () => raise(ann))).toEqual([{ points_of_order: 1 }, {}]);
  expect(await added(world, [ann, bea], () => raise(bea))).toEqual([{}, {}]);
});

scenario('R35: stepped_in goes up for taking a statue, from the bench or as a late arrival', async (t) => {
  const world = await boardGame(t);
  const { ann, sid } = await seated(world, { ann: 'e2', sid: 'e7' });
  const eve = await world.bot('eve');
  run(world, 'teleport eve 21 27');
  await world.advance({ ticks: 1 });
  const got = await added(world, [ann, sid, eve], () => eve.intent('board:stepIn', { square: 'a1' }));
  expect(got).toEqual([{}, {}, { stepped_in: 1 }]);
});

scenario("R12, R35: the Umpire's move for a dithering side is nobody's offer", async (t) => {
  const world = await boardGame(t);
  const { ann, sid } = await seated(world, { ann: 'e1', sid: 'e8' }, '4k3/8/8/8/8/8/P7/4K3 w');
  expect(await added(world, [ann, sid], () => settled(world))).toEqual([{}, {}]);
});

scenario('R35: a reset changes no honour, and honours are still there after logging out and in', async (t) => {
  const world = await boardGame(t);
  const { ann, sid } = await seated(world, { ann: 'e2', sid: 'e7' });
  await world.advance({ seconds: 3 });
  await playMove(world, ann, 'e2e4');
  expect(await added(world, [ann, sid], async () => run(world, 'board:reset well_dispute'))).toEqual([{}, {}]);
  const mine = { offers_made: 1, ...PLAYED };
  expect(honours(world, ann)).toEqual(mine);
  ann.close();
  await world.advance({ seconds: 11 });
  expect(honours(world, await world.bot('ann'))).toEqual(mine);
  world.restart();
  expect(honours(world, await world.bot('ann'))).toEqual(mine);
});

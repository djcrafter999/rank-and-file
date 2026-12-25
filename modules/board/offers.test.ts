import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { Ballot, BoardState } from './shared.ts';
import { back, boardGame, offer, run, seated, WELL } from './testing.ts';

const OKAY = { ok: true };
const no = (code: string) => ({ ok: false, code });

scenario('R7, R15: any seated player of the side to move may offer any legal move of its pieces', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cal } = await seated(world, { ann: 'e2', bea: 'd2', cal: 'e7' });
  const eve = await world.bot('eve');
  const offers = () => world.server.modules.use('board').offers(WELL).map((o) => `${o.number} ${o.from}${o.to} ${o.by}`);
  expect(await offer(ann, 'g1f3')).toEqual(OKAY); // a statue
  expect(await offer(ann, 'd2d4')).toEqual(OKAY); // another player
  expect(offers()).toEqual(['1 g1f3 ann', '2 d2d4 ann']);

  expect(await offer(cal, 'e7e5')).toEqual(no('not_your_turn'));
  expect(await back(cal, 1)).toEqual(no('not_your_turn'));
  expect(await offer(eve, 'e2e4')).toEqual(no('not_seated'));
  expect(await back(eve, 1)).toEqual(no('not_seated'));
  expect(await offer(bea, 'e7e5')).toEqual(no('not_your_piece'));
  expect(await offer(bea, 'e2e5')).toEqual(no('cannot_go_there'));
  expect(await offer(bea, 'a1a3')).toEqual(no('blocked'));
  expect(await offer(bea, 'z9a3')).toEqual(no('invalid_data'));
  expect(await back(bea, 3)).toEqual(no('no_such_offer'));
  expect(offers()).toHaveLength(2);
});

scenario('R15: an offer that leaves the king in check is refused and counts for nothing', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e1' }, '4r2k/8/8/8/8/8/P3N3/4K3 w');
  for (let i = 0; i < 3; i++) expect(await offer(ann, 'e2c3')).toEqual(no('king_in_check'));
  expect(await offer(ann, 'a2a4')).toEqual(OKAY);
  expect(await offer(ann, 'a2a3')).toEqual(OKAY);
});

scenario('R7: two new offers a player and nine a turn, and a repeat is a back', async (t) => {
  const world = await boardGame(t);
  const names = { p1: 'a2', p2: 'b2', p3: 'c2', p4: 'd2', p5: 'e2' };
  const bots = await seated(world, names);
  const board = world.server.modules.use('board');
  const files = ['a', 'b', 'c', 'd'];
  for (const [i, bot] of [bots.p1, bots.p2, bots.p3, bots.p4].entries()) {
    expect(await offer(bot, `${files[i]}2${files[i]}3`)).toEqual(OKAY);
    expect(await offer(bot, `${files[i]}2${files[i]}4`)).toEqual(OKAY);
    expect(await offer(bot, 'g1f3')).toEqual(no('offers_spent'));
  }
  // Offering a live move again is a back, even with no offers left.
  expect(await offer(bots.p1, 'd2d4')).toEqual(OKAY);
  expect(board.offers(WELL)).toHaveLength(8);
  expect(board.offers(WELL)[7]).toMatchObject({ number: 8, backs: 2, by: 'p4' });
  expect(await offer(bots.p5, 'e2e4')).toEqual(OKAY);
  expect(await offer(bots.p5, 'e2e3')).toEqual(no('offers_full'));
  expect(board.offers(WELL).map((o) => o.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

scenario('R8, R9: one back each, worth 2 on your own piece', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, dee } = await seated(world, { ann: 'e2', bea: 'd2', dee: 'h2', cal: 'e7' });
  const board = world.server.modules.use('board');
  const tally = () => board.offers(WELL).map((o) => [o.from + o.to, o.backs, o.weight]);
  await offer(ann, 'e2e4');
  expect(tally()).toEqual([['e2e4', 1, 2]]); // her own neck
  await offer(bea, 'g1f3');
  await back(dee, 1);
  expect(tally()).toEqual([
    ['e2e4', 2, 3],
    ['g1f3', 1, 1],
  ]);
  for (const n of [2, 1, 2, 2]) expect(await back(ann, n)).toEqual(OKAY);
  expect(tally()).toEqual([
    ['e2e4', 1, 1],
    ['g1f3', 2, 2],
  ]);
  // A new offer moves the back to it.
  await offer(ann, 'b1c3');
  expect(tally()).toEqual([
    ['e2e4', 1, 1],
    ['g1f3', 1, 1],
    ['b1c3', 1, 1],
  ]);
  // Someone who leaves takes their back along; the offer stays.
  run(world, 'board:seat well_dispute dee off');
  expect(tally()[0]).toEqual(['e2e4', 0, 0]);
});

scenario('R8: everyone near sees the counts, and only the own side who backed what', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cal } = await seated(world, { ann: 'e2', bea: 'd2', cal: 'e7' });
  const eve = await world.bot('eve');
  world.command('teleport eve 32 20');
  await offer(ann, 'e2e4');
  await back(bea, 1);
  await world.advance({ ticks: 2 });
  for (const bot of [ann, cal, eve]) {
    const state = bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
    expect(state?.offers).toEqual([{ number: 1, from: 'e2', to: 'e4', by: 'ann', backs: 2, weight: 3 }]);
  }
  expect(bea.self().get(Ballot)).toEqual({
    mine: 1,
    offersLeft: 2,
    backs: [
      { name: 'bea', offer: 1 },
      { name: 'ann', offer: 1 },
    ],
  });
  // Nothing sent to the other side or the stands says that Bea backed anything.
  expect(cal.self().get(Ballot)?.backs).toEqual([]);
  for (const bot of [cal, eve]) {
    const told = JSON.stringify(bot.received);
    expect(told).not.toContain('"name":"bea","offer"');
    expect(told).not.toContain('"mine":1');
  }
});

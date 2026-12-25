import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { MoveBacked } from './shared.ts';
import { back, boardGame, greenOf, middle, offer, playMove, run, seated, spot, WELL } from './testing.ts';

/** The match events a player was sent, by name without the prefix, and the last event of a name. */
const names = (bot: Bot) => bot.events().filter((e) => e.name.startsWith('board:') && !['board:umpireSays', 'board:welcome'].includes(e.name)).map((e) => e.name.slice(6));
const last = (bot: Bot, name: string) => bot.events().filter((e) => e.name === `board:${name}`).at(-1)?.data;

scenario('a match with a capture, a check and a mate raises each event once, at its moment', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const backed: unknown[] = [];
  greenOf(world).events.on(MoveBacked, (data) => backed.push(data));
  const { ann, bea, sid, tom } = await seated(
    world,
    { ann: 'a1', bea: 'h1', sid: 'g8', tom: 'a5' },
    '6k1/1p6/6K1/p7/8/8/8/R6R w',
  );
  const [a, b, s, m] = [ann, bea, sid, tom].map((x) => x.self().id);
  const players = [
    { entity: a, side: 'chalk' },
    { entity: b, side: 'chalk' },
    { entity: m, side: 'soot' },
    { entity: s, side: 'soot' },
  ];
  /** Waits for the end of the move that is being played, or about to be. */
  const settle = async () => {
    while (board.phase(WELL) !== 'playing') await world.advance({ ticks: 1 });
    while (board.phase(WELL) === 'playing') await world.advance({ ticks: 1 });
    await world.advance({ ticks: 1 });
  };
  await world.advance({ ticks: 1 });
  expect(names(ann)).toEqual(['matchStarted']);
  expect(last(ann, 'matchStarted')).toEqual({ board: WELL, players, at: middle() });

  // Ann takes Tom: an offer, and Bea's back decides it.
  await world.advance({ seconds: 3 });
  await offer(ann, 'a1a5');
  await world.advance({ ticks: 1 });
  expect(names(ann)).toEqual(['matchStarted', 'offerMade']);
  expect(last(sid, 'offerMade')).toEqual({ board: WELL, side: 'chalk', player: a, number: 1, from: 'a1', to: 'a5', at: spot('a5') });
  await back(bea, 1);
  await world.advance({ ticks: 1 });
  expect(names(ann)).toEqual(['matchStarted', 'offerMade', 'backMoved', 'movePlayed']);
  expect(last(sid, 'backMoved')).toEqual({ board: WELL, side: 'chalk', offer: 1 });
  const taking = { board: WELL, side: 'chalk', piece: 'rook', from: 'a1', to: 'a5', taken: 'pawn', check: false, mate: false, at: spot('a5'), takenAt: spot('a5'), checkAt: null };
  expect(last(sid, 'movePlayed')).toEqual({ ...taking, by: a, mover: a, loser: m });
  await settle();

  await offer(sid, 'b7b6');
  await back(tom, 1);
  await settle();
  // Bea gives check, and the only answer is to take them: nobody offers that move.
  await offer(bea, 'h1h8');
  await back(ann, 1);
  await settle();
  expect(last(ann, 'movePlayed')).toMatchObject({ from: 'h1', check: true, mate: false, by: b, mover: b, loser: null, checkAt: spot('g8') });
  await settle();
  expect(last(ann, 'movePlayed')).toMatchObject({ from: 'g8', taken: 'rook', by: null, mover: s, loser: b });
  // Mate. The match ends once the piece has been carried.
  await offer(ann, 'a5a8');
  await back(bea, 1);
  while (board.phase(WELL) !== 'playing') await world.advance({ ticks: 1 });
  await world.advance({ ticks: 1 });
  expect(last(tom, 'movePlayed')).toMatchObject({ to: 'a8', check: true, mate: true, by: a, mover: a, loser: null });
  expect(names(tom)).not.toContain('matchEnded');
  await settle();
  expect(last(tom, 'matchEnded')).toEqual({ board: WELL, winner: 'chalk', how: 'checkmate', players, at: middle() });

  const count = (name: string) => names(tom).filter((n) => n === name).length;
  expect(['matchStarted', 'offerMade', 'backMoved', 'movePlayed', 'matchEnded'].map(count)).toEqual([1, 4, 4, 5, 1]);
  // Who backed a move is for the server's modules only (R8).
  expect(backed).toEqual([
    { board: WELL, side: 'chalk', players: [a, b] },
    { board: WELL, side: 'soot', players: [m, s] },
    { board: WELL, side: 'chalk', players: [a, b] },
    { board: WELL, side: 'soot', players: [] },
    { board: WELL, side: 'chalk', players: [a, b] },
  ]);
  for (const bot of [ann, tom]) expect(names(bot)).not.toContain('moveBacked');
});

scenario('promoting and stepping in raise their events, and a repeated back raises none', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, sid } = await seated(world, { ann: 'b7', bea: 'e1', sid: 'h7' }, '8/1P5k/8/8/8/8/P7/4K3 w');
  await world.advance({ seconds: 3 });
  await offer(bea, 'e1e2');
  await back(bea, 1);
  await world.advance({ ticks: 1 });
  expect(names(ann)).not.toContain('backMoved');
  await offer(ann, 'b7b8', 'rook');
  await back(bea, 2);
  await world.advance({ ticks: 32 });
  expect(last(sid, 'promotion')).toEqual({ board: WELL, side: 'chalk', square: 'b8', piece: 'rook', player: ann.self().id, at: spot('b8') });
  expect(last(sid, 'movePlayed')).toMatchObject({ promotion: 'rook', check: false, mate: false });
  await playMove(world, sid, 'h7h6');
  const eve = await world.bot('eve');
  run(world, 'teleport eve 21 27');
  await world.advance({ ticks: 1 });
  expect(await eve.intent('board:stepIn', { square: 'a2' })).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(names(sid).filter((n) => n === 'steppedIn')).toEqual(['steppedIn']);
  expect(last(sid, 'steppedIn')).toEqual({ board: WELL, side: 'chalk', square: 'a2', player: eve.self().id });
});

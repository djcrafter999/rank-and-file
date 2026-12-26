import type { Bot } from '@flagstone-engine/bots';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { type Kind, KINDS } from '../chess/rules.ts';
import { hudContent } from './hud.ts';
import { rosterContent } from './roster.ts';
import { BoardRoster, BoardState, Seat, Switches } from './shared.ts';
import { boardGame, ENDINGS, FLOOR, hob, middle, offer, PLAYED, playMove, POINTS, run, said, seated, WELL } from './testing.ts';
import { boardView } from './view.ts';

const flip = (bot: Bot, which: 'flag' | 'shake', on = true) => bot.intent('board:switch', { which, on });
const leave = (bot: Bot) => bot.intent('board:leave', {});
const phase = (world: TestWorld) => world.server.modules.use('board').phase(WELL);
const endOf = async (world: TestWorld, bot: Bot) => {
  await world.advance({ ticks: 1 });
  return bot.events().find((e) => e.name === 'board:matchEnded')?.data;
};
const EIGHT = { ann: 'a2', bea: 'b2', cat: 'c2', dee: 'd2', sid: 'a7', tom: 'b7', uma: 'c7', viv: 'd7' };
const OKAY = { ok: true };

scenario('R23: with four a side, the third white flag resigns and two do not', async (t) => {
  const world = await boardGame(t);
  const { ann, sid, tom, uma } = await seated(world, EIGHT);
  // It may be done at any time, in the other side's turn too.
  expect(await flip(sid, 'flag')).toEqual(OKAY);
  expect(await flip(tom, 'flag')).toEqual(OKAY);
  expect(phase(world)).toBe('turn');
  // A flag taken down does not count.
  expect(await flip(tom, 'flag', false)).toEqual(OKAY);
  expect(await flip(uma, 'flag')).toEqual(OKAY);
  expect(phase(world)).toBe('turn');
  expect(await flip(tom, 'flag')).toEqual(OKAY);
  expect(phase(world)).toBe('finished');
  expect(await endOf(world, ann)).toEqual({ board: WELL, winner: 'chalk', how: 'resignation', players: expect.any(Array), at: middle() });
  expect(said(sid, ...ENDINGS)).toEqual([hob('white_flag', { winner: 'Chalk', loser: 'Soot' })]);
  expect(await flip(tom, 'flag')).toEqual({ ok: false, code: 'not_seated' });
});

scenario('R23: the match is drawn once more than half of each side shake hands, not one side alone', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cat, dee, sid, tom, uma } = await seated(world, EIGHT);
  for (const bot of [ann, bea, cat, dee, sid, tom]) await flip(bot, 'shake');
  expect(phase(world)).toBe('turn');
  await flip(uma, 'shake');
  expect(phase(world)).toBe('finished');
  expect(await endOf(world, ann)).toEqual({ board: WELL, winner: null, how: 'handshake', players: expect.any(Array), at: middle() });
  expect(said(sid, ...ENDINGS)).toEqual([hob('handshake')]);
});

scenario('R23: the turn panel tells the other side in words that a side offers a draw, and how to agree', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cat, sid } = await seated(world, EIGHT);
  const eve = await world.bot('eve');
  run(world, 'teleport eve 17 20');
  const names = Object.fromEntries(KINDS.map((k) => [k, k])) as Record<Kind, string>;
  const words = async (bot: Bot) => {
    await world.advance({ ticks: 2 });
    const state = bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
    const view = state === undefined ? null : boardView(state);
    if (view === null) throw new Error('No board in view.');
    const side = bot.self().get(Seat)?.side ?? null;
    return hudContent({ view, def: undefined, names, points: POINTS, side, ballot: undefined, forfeitAt: 3, now: 0 }).switches;
  };
  expect(await words(sid)).toBe('');
  await flip(ann, 'shake');
  await flip(bea, 'shake');
  // Half of a side is not yet an offer.
  expect(await words(sid)).toBe('Handshakes for a draw: Chalk 2 of 4, Soot 0 of 4');
  await flip(cat, 'shake');
  expect(await words(sid)).toBe('Chalk offers a draw. To agree, shake hands (R): Soot 0 of 4');
  for (const bot of [ann, eve]) expect(await words(bot)).toBe('Chalk offers a draw. Shaking hands on it: Soot 0 of 4');
  await flip(sid, 'flag');
  expect(await words(ann)).toBe('White flags: Chalk 0 of 4, Soot 1 of 4\nChalk offers a draw. Shaking hands on it: Soot 0 of 4');
});

scenario('R23, R27: someone leaving lowers the head count, which can resign the side or draw the match', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cat, dee } = await seated(world, EIGHT);
  await flip(ann, 'flag');
  await flip(bea, 'flag');
  expect(await leave(cat)).toEqual(OKAY); // two of three
  expect(await endOf(world, dee)).toMatchObject({ winner: 'soot', how: 'resignation', players: expect.any(Array) });

  run(world, 'board:reset well_dispute');
  const again = await boardGame(t);
  const bots = await seated(again, EIGHT);
  for (const bot of [bots.ann, bots.bea, bots.sid, bots.tom, bots.uma]) await flip(bot, 'shake');
  expect(phase(again)).toBe('turn');
  await leave(bots.cat);
  expect(await endOf(again, bots.dee)).toMatchObject({ winner: null, how: 'handshake', players: expect.any(Array) });
});

scenario('R23, R27: a flag leaves with its player', async (t) => {
  const world = await boardGame(t);
  const { ann, bea } = await seated(world, EIGHT);
  await flip(ann, 'flag');
  await flip(bea, 'flag');
  await leave(ann); // one of three
  expect(phase(world)).toBe('turn');
});

scenario('R23, R20: a move that has just given mate stands, whatever is flipped while it is carried', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'g6', sid: 'h8' }, '7k/8/5QK1/8/8/8/8/8 w');
  await world.advance(FLOOR);
  await offer(ann, 'f6g7');
  expect(phase(world)).toBe('playing');
  expect(await flip(ann, 'flag')).toEqual(OKAY);
  await world.advance(PLAYED);
  expect(await endOf(world, ann)).toMatchObject({ winner: 'chalk', how: 'checkmate' });
});

scenario('the Players panel lists both sides, and only the player sees their own switches', async (t) => {
  const world = await boardGame(t);
  const { ann, cal, sid } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, 'r3k3/pp6/8/3p4/4P3/8/PP6/R3K3 w');
  const eve = await world.bot('eve');
  run(world, 'teleport eve 17 20');
  await world.advance(FLOOR);
  await playMove(world, ann, 'e4d5');
  await flip(sid, 'flag');
  await world.advance({ ticks: 2 });
  const names = Object.fromEntries(KINDS.map((k) => [k, k])) as Record<Kind, string>;
  const content = (bot: Bot) => {
    const state = bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
    const roster = bot.entities().map((e) => e.get(BoardRoster)).find((r) => r !== undefined);
    const view = state === undefined ? null : boardView(state, roster?.players);
    if (view === null) throw new Error('No board in view.');
    expect(view.state.flags).toEqual({ chalk: 0, soot: 1 });
    return rosterContent({ view, names, forfeitAt: 3, switches: bot.self().get(Switches) });
  };
  expect(content(ann).sides).toEqual([
    { side: 'chalk', heading: 'Chalk', dithers: 'Dither marks: 0 of 3', players: [{ name: 'ann', piece: 'pawn on d5', tags: [] }], statues: '4 statues' },
    {
      side: 'soot',
      heading: 'Soot',
      dithers: 'Dither marks: 0 of 3',
      players: [
        { name: 'cal', piece: 'on the bench', tags: [] },
        { name: 'sid', piece: 'king on e8', tags: [] },
      ],
      statues: '3 statues',
    },
  ]);
  expect(content(sid).mine).toEqual({ flag: true, shake: false });
  expect(content(cal).mine).toEqual({ flag: false, shake: false });
  expect(content(eve).mine).toBeNull();
  for (const bot of [ann, cal, eve]) expect(JSON.stringify(bot.received)).not.toContain('"flag":true');
});

import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { BoardInput } from '../board/input.ts';
import { STATUE_BADGE_DOWN } from '../board/overlay.ts';
import { BoardRoster, BoardState, Seat } from '../board/shared.ts';
import { boardGame, offer, playMove, seated, tileOf, WELL } from '../board/testing.ts';
import { boardView } from '../board/view.ts';
import { type Kind, KINDS } from '../chess/rules.ts';
import { callNote } from './notes.ts';
import { callMark } from './overlay.ts';
import { Mine } from './shared.ts';

const call = (bot: Bot, square: string) => bot.intent('crowd:call', { square });
const called = (bot: Bot) => bot.events().filter((e) => e.name === 'crowd:calledIt').map((e) => e.data);
const OKAY = { ok: true };
const refused = (code: string) => ({ ok: false, code });
const names = Object.fromEntries(KINDS.map((k) => [k, k])) as Record<Kind, string>;
const placeOf = (bot: Bot) => {
  const state = bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
  const roster = bot.entities().map((e) => e.get(BoardRoster)).find((r) => r !== undefined);
  const view = state === undefined ? null : boardView(state, roster?.players);
  const side = bot.self().get(Seat)?.side;
  return view === null || side == null ? null : { view, side, as: 'piece' as const };
};
const note = (bot: Bot) => callNote(bot.self().get(Mine), placeOf(bot), names);

scenario('R33: whoever called the piece that moves is told so, and nobody else', async (t) => {
  const world = await boardGame(t);
  const { ann, sid, tom, uma } = await seated(world, { ann: 'e2', sid: 'e7', tom: 'd7', uma: 'c7' });
  const eve = await world.bot('eve');
  world.command('teleport eve 17 20');
  await world.advance({ seconds: 3 });
  expect(note(sid)).toBe('Which piece will they move? Click it to call it.');
  expect(await call(sid, 'g1')).toEqual(OKAY);
  expect(await call(tom, 'd2')).toEqual(OKAY);
  // Uma changes their mind, and the last call counts.
  expect(await call(uma, 'g1')).toEqual(OKAY);
  expect(await call(uma, 'e2')).toEqual(OKAY);
  await world.advance({ ticks: 1 });
  expect(note(sid)).toBe('Your call: knight on g1');
  expect(note(uma)).toBe('Your call: pawn on e2');
  await playMove(world, ann, 'g1f3');
  await world.advance({ ticks: 1 });
  expect(called(sid)).toEqual([{ board: WELL, player: sid.self().id, piece: 'knight', from: 'g1', to: 'f3' }]);
  for (const bot of [ann, tom, uma, eve]) expect(called(bot)).toEqual([]);
  // A call lasts one turn.
  expect(sid.self().get(Mine)?.call).toBeNull();
  // Nobody but its caller was ever sent a call.
  for (const bot of [ann, tom, eve]) expect(JSON.stringify(bot.received)).not.toMatch(/"call":"(g1|e2)"/);
});

scenario('R33: a call is refused on your own turn, for the unseated, during a move and for a wrong square', async (t) => {
  const world = await boardGame(t);
  const { ann, sid } = await seated(world, { ann: 'e2', sid: 'e7' });
  const eve = await world.bot('eve');
  expect(await call(ann, 'e7')).toEqual(refused('your_own_turn'));
  expect(await call(eve, 'e2')).toEqual(refused('not_seated'));
  for (const square of ['e4', 'd7']) expect(await call(sid, square)).toEqual(refused('not_their_piece'));
  await world.advance({ seconds: 3 });
  await offer(ann, 'e2e4');
  expect(world.server.modules.use('board').phase(WELL)).toBe('playing');
  expect(await call(sid, 'd2')).toEqual(refused('move_being_played'));
});

scenario('R33: in castling the king is the piece that moved', async (t) => {
  const world = await boardGame(t);
  const { ann, sid, tom } = await seated(world, { ann: 'e1', sid: 'e8', tom: 'a7' }, '4k3/p7/8/8/8/8/8/4K2R w K');
  await world.advance({ seconds: 3 });
  await call(sid, 'e1');
  await call(tom, 'h1');
  await playMove(world, ann, 'e1g1');
  await world.advance({ ticks: 1 });
  expect(called(sid)).toEqual([{ board: WELL, player: sid.self().id, piece: 'king', from: 'e1', to: 'g1' }]);
  expect(called(tom)).toEqual([]);
});

scenario('R33: a click on their piece on their turn calls it, and the mark is on that piece', async (t) => {
  const world = await boardGame(t);
  const { sid } = await seated(world, { ann: 'e2', sid: 'e7' });
  await world.advance({ ticks: 1 });
  const calls: string[] = [];
  const input = new BoardInput({
    seat: () => placeOf(sid),
    standing: () => tileOf('e7'),
    offer: () => {
      throw new Error('This is not their turn.');
    },
    back: () => {},
    stepIn: () => {},
    call: (square) => {
      calls.push(square);
      void call(sid, square);
    },
  });
  expect(input.click(tileOf('g1'))).toBe(true);
  expect(input.click(tileOf('e7'))).toBe(true); // their own piece: no call
  expect(calls).toEqual(['g1']);
  await world.advance({ ticks: 2 });
  const { x, y } = tileOf('g1');
  // Beside the badge on the statue's robe.
  expect(callMark(sid.self().get(Mine), placeOf(sid))).toMatchObject([{ frame: 12, x: x + 0.97, y: y + 0.5 + STATUE_BADGE_DOWN }]);
});

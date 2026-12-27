import type { Bot } from '@flagstone-engine/bots';
import type { HeadlessClient } from '@flagstone-engine/client';
import { Position } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { KINDS, parseSquare } from '../chess/rules.ts';
import { clientOf, drawn } from './drawing.ts';
import { hudContent, isCrowded, placeOf } from './hud.ts';
import { BoardInput } from './input.ts';
import { BADGES, MARKERS, overlay, PLAYER_BADGE, STATUE_BADGE } from './overlay.ts';
import { Ballot, type BoardDef, BoardRoster, BoardState, REFUSALS, Seat } from './shared.ts';
import { at, back, boardGame, FLOOR, offer, place, playMove, POINTS, run, seated, tileOf, WELL } from './testing.ts';
import { benchOf, boardView, inEnclosure } from './view.ts';

/** The numbers on the arrows: frames 1 to 9 of the markers. */
const numbers = (client: HeadlessClient) =>
  drawn(client, MARKERS)
    .map((i) => i.frame)
    .filter((f) => f >= 1 && f <= 9);

/** What the browser knows about a bot's board, and the clicks and keys that act on it. */
function inputOf(bot: Bot, refused: (code: string) => void = () => {}): BoardInput {
  return new BoardInput({
    seat: () => {
      const side = bot.self().get(Seat)?.side;
      const state = bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
      const players = bot.entities().map((e) => e.get(BoardRoster)).find((r) => r !== undefined)?.players;
      const view = state === undefined ? null : boardView(state, players);
      if (view === null) return null;
      if (side != null) return { view, side, as: bot.self().get(Seat)?.square == null ? 'bench' : 'piece' };
      const bench = benchOf(view, bot.self().get(Position) ?? { x: 0, y: 0 });
      return bench === null ? null : { view, side: bench, as: 'late' };
    },
    standing: () => bot.self().get(Position) ?? null,
    offer: (from, to, promotion) => void bot.intent('board:offer', { from, to, ...(promotion && { promotion }) }),
    back: (n) => void bot.intent('board:back', { offer: n }),
    refused,
    stepIn: (square) => void bot.intent('board:stepIn', { square }),
  });
}

scenario('the overlay has a badge on all 32 pieces and one numbered arrow per live offer', async (t) => {
  const world = await boardGame(t);
  const { ann, bea } = await seated(world, { ann: 'e2', bea: 'd2', cal: 'e7' });
  await world.advance({ ticks: 2 });
  const start = clientOf(ann);
  const badges = drawn(start, BADGES);
  expect(badges).toHaveLength(32);
  // A player wears theirs low on their left, and a statue has it on its robe: each on its own square.
  const wanted = [1, 2, 7, 8].flatMap((rank) =>
    [...'abcdefgh'].map((file) => {
      const { x, y } = tileOf(`${file}${rank}`);
      const from = ['e2', 'd2', 'e7'].includes(`${file}${rank}`) ? PLAYER_BADGE : STATUE_BADGE;
      return `${x + 0.5 + from.x},${y + 0.5 + from.y}`;
    }),
  );
  expect(badges.map(({ x, y }) => `${x},${y}`).sort()).toEqual(wanted.sort());
  // Half a tile wide, a badge never reaches the next square, where it would pass for a piece.
  for (const { x, y } of [PLAYER_BADGE, STATUE_BADGE]) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(0.25);
  // Soot's badges are the second six of the sheet.
  expect(badges.filter((b) => b.frame >= KINDS.length)).toHaveLength(16);
  expect(numbers(start)).toEqual([]);

  await offer(ann, 'e2e4');
  await offer(bea, 'g1f3');
  await world.advance({ ticks: 2 });
  expect(numbers(clientOf(ann))).toEqual([1, 2]);
  // The side that waits sees them too.
  await offer(ann, 'd2d4');
  await world.advance({ ticks: 2 });
  expect(numbers(clientOf(ann))).toEqual([1, 2, 3]);
});

scenario('the empty board shows its 32 starting squares while Gathering', async (t) => {
  const world = await boardGame(t);
  const ann = await world.bot('ann');
  run(world, 'teleport ann 24 20');
  await world.advance({ ticks: 10 });
  expect(drawn(clientOf(ann), BADGES)).toHaveLength(32);
});

scenario('two tile clicks offer a move, and a number key backs one', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cal } = await seated(world, { ann: 'e2', bea: 'd2', cal: 'e7' });
  await world.advance({ ticks: 2 });
  const board = world.server.modules.use('board');
  const offers = () => board.offers(WELL).map((o) => `${o.number} ${o.from}${o.to} ${o.by} ${o.weight}`);
  const input = inputOf(ann);

  // The first click picks a statue and lights where it can go; nothing is sent yet.
  expect(input.click(tileOf('g1'))).toBe(true);
  expect(input.selected).not.toBeNull();
  expect(input.lit).toHaveLength(2);
  await world.advance({ ticks: 2 });
  expect(offers()).toEqual([]);

  expect(input.click(tileOf('f3'))).toBe(true);
  expect(input.selected).toBeNull();
  await world.advance({ ticks: 2 });
  expect(offers()).toEqual(['1 g1f3 ann 1']);

  // Bea offers, and Ann's key moves her back to it. A number with no offer does nothing.
  await offer(bea, 'd2d4');
  await world.advance({ ticks: 2 });
  input.key(7);
  input.key(2);
  await world.advance({ ticks: 2 });
  expect(ann.self().get(Ballot)?.mine).toBe(2);

  // One click on a square your own piece can reach offers that move.
  expect(input.click(tileOf('e4'))).toBe(true);
  await world.advance({ ticks: 2 });
  expect(board.offers(WELL).map((o) => `${o.from}${o.to}`)).toEqual(['g1f3', 'd2d4', 'e2e4']);

  // The other side's click is swallowed, and a click off the squares still walks.
  expect(inputOf(cal).click(tileOf('e7'))).toBe(true);
  expect(inputOf(cal).selected).toBeNull();
  expect(input.click({ x: 10, y: 10 })).toBe(false);
  expect(at(world, ann.self().id)).toEqual(tileOf('e2'));
});

scenario("R19: a pawn's move to the last rank asks for the piece, with the queen on the square itself", async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'd7' }, '6k1/3P1ppp/8/8/8/8/5PPP/6K1 w');
  await world.advance({ ticks: 2 });
  const offers = () => world.server.modules.use('board').offers(WELL).map((o) => o.promotion);
  const input = inputOf(ann);
  const click = async (...squares: string[]) => {
    for (const s of squares) input.click(tileOf(s));
    await world.advance({ ticks: 2 });
  };
  await click('d7');
  expect(input.lit).toHaveLength(1);
  await click('d8');
  expect(input.choices.map((c) => c.kind)).toEqual(['queen', 'knight', 'rook', 'bishop']);
  expect(offers()).toEqual([]);
  // A click elsewhere lets it go.
  await click('a1');
  expect(input.choices).toEqual([]);
  await click('d8', 'd7'); // the knight, one square behind
  await click('d8', 'd8');
  expect(offers()).toEqual(['knight', 'queen']);
  // Two offers of one move have their numbers side by side.
  const discs = drawn(clientOf(ann), MARKERS).filter((i) => i.frame === 1 || i.frame === 2);
  expect(Math.abs((discs[0]?.x ?? 0) - (discs[1]?.x ?? 0))).toBeGreaterThan(0.5);
});

scenario('the turn panel names the turn, the clock and the offers, and backers only to their side', async (t) => {
  const world = await boardGame(t);
  const { ann, bea, cal } = await seated(world, { ann: 'e2', bea: 'd2', cal: 'e7' });
  await world.advance({ ticks: 2 });
  await offer(ann, 'e2e4');
  await back(bea, 1);
  await world.advance({ ticks: 2 });
  const names = Object.fromEntries(KINDS.map((k) => [k, k])) as Record<(typeof KINDS)[number], string>;
  const hud = (bot: Bot) => {
    const state = bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
    const view = state === undefined ? null : boardView(state);
    if (view === null) throw new Error('No board in view.');
    const side = bot.self().get(Seat)?.side ?? null;
    return hudContent({ view, def: undefined, names, points: POINTS, side, ballot: bot.self().get(Ballot), forfeitAt: 3, now: (view.state.endsAt ?? 0) - 12_400 });
  };
  expect(hud(ann)).toMatchObject({
    status: 'Chalk to move.',
    side: 'chalk',
    seconds: 13,
    offers: [{ number: 1, text: 'pawn e2 to e4', by: 'ann', weight: 3, mine: true, place: 'leads' }],
    you: 'chalk',
  });
  // Ann is named as the one who offered it, so the list holds only the others.
  expect(hud(ann).offers[0]?.backers).toBe('bea');
  await offer(ann, 'g1f3');
  await world.advance({ ticks: 2 });
  expect(hud(ann).offers.map((o) => [o.by, o.backers])).toEqual([['ann', 'bea'], ['ann', '']]);
  // Ann's back went with her second offer. Her side is told so on the first, and the other side is not (R8).
  expect(hud(bea).offers.map((o) => o.moved)).toEqual(['who now backs 2', '']);
  expect(hud(cal).offers.map((o) => o.moved)).toEqual(['', '']);
  await back(ann, 1);
  await world.advance({ ticks: 2 });
  expect(hud(bea).offers.map((o) => o.moved)).toEqual(['', 'who now backs 1']);
  expect(hud(cal).offers[0]).toMatchObject({ weight: 3, mine: false, backers: '' });
  expect(hud(cal)).toMatchObject({ hint: 'Chalk is choosing a move. Your side is next.', you: 'soot' });
});

scenario('R27: the turn panel says when whoever made an offer has left the match', async (t) => {
  const world = await boardGame(t);
  const { ann, bea } = await seated(world, { ann: 'e2', bea: 'd2', cal: 'e7' });
  await offer(ann, 'e2e4');
  await ann.intent('board:leave', {});
  await world.advance({ ticks: 2 });
  const state = bea.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
  const view = state === undefined ? null : boardView(state);
  if (view === null) throw new Error('No board in view.');
  const content = hudContent({ view, def: undefined, names: NAMES, points: POINTS, side: 'chalk', ballot: bea.self().get(Ballot), forfeitAt: 3, now: 0 });
  expect(content.offers).toMatchObject([{ by: 'ann', weight: 0, moved: 'who no longer backs it' }]);
});

test('the turn panel says which offer leads, and which are level', () => {
  const places = (...weights: number[]) => weights.map((weight) => placeOf({ weight }, weights.map((w) => ({ weight: w }))));
  expect(places(1, 3, 2)).toEqual(['', 'leads', '']);
  expect(places(2, 1, 2)).toEqual(['level', '', 'level']);
  expect(places(0, 0)).toEqual(['', '']);
});

scenario('the turn panel shows inside the enclosure only', async (t) => {
  const world = await boardGame(t);
  const ann = await world.bot('ann');
  run(world, 'teleport ann 24 20');
  await world.advance({ ticks: 10 });
  const state = ann.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
  const view = state === undefined ? null : boardView(state);
  if (view === null) throw new Error('No board in view.');
  expect(inEnclosure(view, tileOf('a1'))).toBe(true);
  expect(inEnclosure(view, { x: 56, y: 72 })).toBe(false);
});

scenario('R25: a click picks a statue from the bench, in either turn, and B steps in', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, cal } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, 'r3k3/pp6/8/3p4/4P3/8/PP6/R3K3 w');
  const eve = await world.bot('eve');
  run(world, 'teleport eve 22 27');
  await world.advance(FLOOR);
  await playMove(world, ann, 'e4d5');
  await world.advance({ ticks: 2 });
  // Ann is a piece and has nothing to pick on Soot's turn.
  expect(inputOf(ann).click(tileOf('a1'))).toBe(true);
  expect(inputOf(ann).selected).toBeNull();
  // Eve, a late arrival on Chalk's bench, joins as the rook. The king of the other side is not hers to take.
  const late = inputOf(eve);
  late.click(tileOf('a8'));
  expect(late.statue).toBeNull();
  late.click(tileOf('a1'));
  expect(late.lit).toEqual([]);
  late.stepIn();
  await world.advance({ ticks: 2 });
  expect(board.pieceOn(WELL, 'a1')).toBe(eve.self().id);
  // Cal does it from the bench; on their own turn the statue's moves are lit as well.
  const benched = inputOf(cal);
  benched.click(tileOf('a8'));
  expect(benched.lit.length).toBeGreaterThan(0);
  benched.click(tileOf('a8')); // let go
  benched.stepIn();
  benched.click(tileOf('a8'));
  benched.stepIn();
  await world.advance({ ticks: 2 });
  expect(board.pieceOn(WELL, 'a8')).toBe(cal.self().id);
});

scenario('a click that offers nothing says why', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'd1', cal: 'e7' });
  await world.advance({ ticks: 2 });
  const why: string[] = [];
  const input = inputOf(ann, (code) => why.push(code));
  // Their own queen is shut in at the start.
  input.click(tileOf('d1'));
  expect(why.splice(0)).toEqual(['no_moves']);
  input.click(tileOf('g1'));
  expect(why).toEqual([]);
  input.click(tileOf('g4'));
  expect(why.splice(0)).toEqual(['cannot_go_there']);
  // With nothing picked, a square their own piece can't reach.
  input.click(tileOf('e5'));
  expect(why.splice(0)).toEqual(['pick_first']);
  for (const code of ['no_moves', 'cannot_go_there', 'pick_first', 'pieces_do_not_walk']) expect(REFUSALS[code]).toBeTruthy();
});

const NAMES = Object.fromEntries(KINDS.map((k) => [k, k])) as Record<(typeof KINDS)[number], string>;
/** The board as a bot's browser reads it. */
function viewOf(bot: Bot) {
  const state = bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
  const view = state === undefined ? null : boardView(state);
  if (view === null) throw new Error('No board in view.');
  return view;
}

scenario('before a match the panel says who will be what, and how many each side has', async (t) => {
  const world = await boardGame(t);
  for (const name of ['ann', 'cal']) await world.bot(name);
  await place(world, { ann: 'e1', cal: 'a7' });
  const eve = await world.bot('eve');
  run(world, 'teleport eve 17 20');
  await world.advance({ ticks: 10 });
  const view = viewOf(eve);
  const [e1, a7] = [parseSquare('e1') ?? 0, parseSquare('a7') ?? 0];
  const def = { minimum: 2, name: 'The Well Dispute' } as BoardDef;
  const hint = (on: number | null, phase = view.state.phase) =>
    hudContent({ view: { ...view, state: { ...view.state, phase } }, def, names: NAMES, points: POINTS, side: null, ballot: undefined, forfeitAt: 3, taken: [e1, a7], on, now: 0 }).hint;
  expect(view.state.phase).toBe('gathering');
  expect(hint(null)).toBe("Stand on a marked square to be that piece: Chalk's are at the south end, Soot's at the north. Each side needs 2: Chalk has 1, Soot has 1.");
  expect(hint(e1)).toBe("You will be Chalk's king. Stay here until the match starts. Each side needs 2: Chalk has 1, Soot has 1.");
  expect(hint(a7, 'countdown')).toMatch(/^You will be Soot's pawn\. Stay on your square/);
  expect(hint(null, 'countdown')).toMatch(/still time to join/);
  // Whoever stands on a starting square is not hidden behind its badge.
  const drawnNow = overlay({ view, badges: { pawn: 0, knight: 1, bishop: 2, rook: 3, queen: 4, king: 5 }, selected: null, lit: [], mine: null, taken: [e1] });
  const { x, y } = tileOf('e1');
  expect(drawnNow).toContainEqual({ kind: 'sprite', sprite: BADGES, frame: 5, x: x + 0.5 + PLAYER_BADGE.x, y: y + 0.5 + PLAYER_BADGE.y });
});

scenario('during a match the panel says which piece you are', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e1', cal: 'e7' });
  await world.advance({ ticks: 2 });
  const view = viewOf(ann);
  const panel = (on: number | null, bench: Parameters<typeof hudContent>[0]['bench'] = null) =>
    hudContent({ view, def: undefined, names: NAMES, points: POINTS, side: 'chalk', bench, ballot: undefined, forfeitAt: 3, on, now: 0 });
  expect(panel(parseSquare('e1')).youAre).toBe("You are Chalk's king");
  expect(panel(null, { side: 'chalk', late: false, statue: null }).youAre).toBe('You are Chalk, on the bench');
  // A statue picked from the bench can be moved or stepped in for.
  expect(panel(null, { side: 'chalk', late: false, statue: parseSquare('g1') }).hint).toBe('Click a dotted square to offer that move, or press B to step in as the knight on g1.');
});

scenario('with many offers the panel gives each less room, and its hint gets shorter', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e1', cal: 'e7' });
  await world.advance({ ticks: 2 });
  const view = viewOf(ann);
  const hint = (count: number, offersLeft = 1) => {
    const offers = [...'abcdefgh'].slice(0, count).map((file, i) => ({ number: i + 1, from: `${file}2`, to: `${file}3`, by: 'bea', backs: 1, weight: 1 }));
    const ballot = { mine: null, offersLeft, backs: [] } as unknown as Parameters<typeof hudContent>[0]['ballot'];
    return hudContent({ view: { ...view, state: { ...view.state, offers } }, def: undefined, names: NAMES, points: POINTS, side: 'chalk', ballot, forfeitAt: 3, now: 0 }).hint;
  };
  expect(hint(4)).toBe('Click a piece, then a dotted square, to offer. Keys 1 to 9 back an offer.');
  expect(hint(5)).toBe('Keys 1 to 9 back an offer.');
  expect(hint(5, 0)).toMatch(/^Your offers are spent/);
  expect([isCrowded([1, 2, 3, 4]), isCrowded([1, 2, 3, 4, 5])]).toEqual([false, true]);
});

scenario('R29: the overlay keeps the last position, the last move and the check while the board is Finished', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'g6' }, '7k/8/5QK1/8/8/8/8/8 w');
  await playMove(world, ann, 'f6g7');
  await world.advance({ ticks: 2 });
  const view = viewOf(ann);
  expect(view.state.phase).toBe('finished');
  const [g6, h8] = [parseSquare('g6') ?? 0, parseSquare('h8') ?? 0];
  const items = overlay({ view, badges: { pawn: 0, knight: 1, bishop: 2, rook: 3, queen: 4, king: 5 }, selected: null, lit: [], mine: null, taken: [g6] });
  const sprites = items.flatMap((i) => (i.kind === 'sprite' ? [i] : []));
  // Three badges, the two squares of the queen's move, and the ring round the king.
  expect(sprites.filter((s) => s.sprite === BADGES)).toHaveLength(3);
  expect(sprites.filter((s) => s.sprite === MARKERS)).toHaveLength(3);
  expect(view.checked).toBe(h8);
  // Ann still stands on g6 and wears the badge as a player does.
  const { x, y } = tileOf('g6');
  expect(items).toContainEqual({ kind: 'sprite', sprite: BADGES, frame: 5, x: x + 0.5 + PLAYER_BADGE.x, y: y + 0.5 + PLAYER_BADGE.y });
});

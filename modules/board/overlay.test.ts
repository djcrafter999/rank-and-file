import type { Bot } from '@flagstone-engine/bots';
import { chatModule } from '@flagstone-engine/chat/shared';
import { defineClient, type EffectItem, type HeadlessClient, headlessClient } from '@flagstone-engine/client';
import { clientContent, openProject } from '@flagstone-engine/server';
import { Position } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import { chess } from '../chess/client.ts';
import { chessModule } from '../chess/shared.ts';
import { KINDS } from '../chess/rules.ts';
import { board as boardClient } from './client.ts';
import { hudContent } from './hud.ts';
import { BoardInput } from './input.ts';
import { BADGES, MARKERS } from './overlay.ts';
import { Ballot, boardModule, BoardRoster, BoardState, Seat } from './shared.ts';
import { at, back, boardGame, GREEN, offer, playMove, run, seated, tileOf, WELL } from './testing.ts';
import { benchOf, boardView, inEnclosure } from './view.ts';

type SpriteItem = Extract<EffectItem, { kind: 'sprite' }>;

const { project } = await openProject(fileURLToPath(new URL('../..', import.meta.url)));
if (project === null) throw new Error('The game does not load.');
const content = clientContent(project, 0, { ...chessModule.contentTypes, ...boardModule.contentTypes });

/** The board needs chat to be there, and draws nothing with it; its real browser part needs a page. */
const chat = defineClient(chatModule, () => ({}) as never);

/** The game's browser part without a page, fed what a bot was sent. */
function clientOf(bot: Bot): HeadlessClient {
  const client = headlessClient({ content, modules: [chat, chess, boardClient] });
  for (const message of bot.received) client.receive(message);
  return client;
}

/** The sprites the browser draws over the green, by sheet. */
function drawn(client: HeadlessClient, sprite: string): SpriteItem[] {
  const { world } = client.effects({
    nowMs: 0,
    tileSize: 32,
    zoom: 1,
    originX: 0,
    originY: 0,
    width: 1280,
    height: 1280,
    bounds: { x0: 0, y0: 0, x1: 40, y1: 40 },
    mapId: GREEN,
    floor: 0,
    highestFloor: 0,
    underRoof: false,
  });
  return world.filter((i): i is SpriteItem => i.kind === 'sprite' && i.sprite === sprite);
}

const tileUnder = ({ x, y }: { x: number; y: number }) => `${Math.floor(x)},${Math.floor(y)}`;
/** The numbers on the arrows: frames 1 to 9 of the markers. */
const numbers = (client: HeadlessClient) =>
  drawn(client, MARKERS)
    .map((i) => i.frame)
    .filter((f) => f >= 1 && f <= 9);

/** What the browser knows about a bot's board, and the clicks and keys that act on it. */
function inputOf(bot: Bot): BoardInput {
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
  const tiles = new Set(badges.map(tileUnder));
  for (const rank of [1, 2, 7, 8])
    for (const file of 'abcdefgh') expect(tiles).toContain(tileUnder(tileOf(`${file}${rank}`)));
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
    return hudContent({ view, def: undefined, names, side, ballot: bot.self().get(Ballot), forfeitAt: 3, now: (view.state.endsAt ?? 0) - 12_400 });
  };
  expect(hud(ann)).toMatchObject({
    status: 'Chalk to move.',
    side: 'chalk',
    seconds: 13,
    offers: [{ number: 1, text: 'pawn e2 to e4', by: 'ann', weight: 3, mine: true }],
  });
  expect(hud(ann).offers[0]?.backers.split(', ').sort()).toEqual(['ann', 'bea']);
  expect(hud(cal).offers[0]).toMatchObject({ weight: 3, mine: false, backers: '' });
  expect(hud(cal).hint).toBe('You are Soot. Wait for your turn.');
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
  await world.advance({ seconds: 3 });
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

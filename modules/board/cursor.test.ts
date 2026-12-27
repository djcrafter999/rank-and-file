import type { Bot } from '@flagstone-engine/bots';
import { Position } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { type SquareIndex, parseSquare, squareName, startPosition } from '../chess/rules.ts';
import { BoardCursor, CURSOR_HINTS, spaceKey } from './cursor.ts';
import { inputOf, placeOfBot } from './drawing.ts';
import type { BoardInput } from './input.ts';
import { overlay } from './overlay.ts';
import { at, boardGame, FLOOR, GOOSE, playMove, seated, tileOf, WELL } from './testing.ts';
import { type BoardView, isRunning } from './view.ts';

/** The marker of a bot, on the board it is at, and the keys pressed one after the other. */
function keysOf(bot: Bot, input: BoardInput) {
  const cursor = new BoardCursor();
  const told: string[] = [];
  const view = (): BoardView | null => {
    const seen = placeOfBot(bot)?.view;
    return seen !== undefined && isRunning(seen.state.phase) ? seen : null;
  };
  cursor.add({
    view,
    walks: () => placeOfBot(bot)?.as !== 'piece',
    standing: () => bot.self().get(Position) ?? null,
    click: (tile) => void input.click(tile),
    tell: (text) => told.push(text),
  });
  const press = (...keys: string[]): void => {
    for (const key of keys)
      if (key === 'Space') cursor.act();
      else cursor.move(key);
  };
  /** The square the marker is on. */
  const where = (): string | null => {
    const board = view()?.state.board;
    const square: SquareIndex | null = board === undefined ? null : cursor.on(board);
    return square === null ? null : squareName(square);
  };
  return { cursor, told, press, where };
}

scenario('a piece offers a move with the arrows and Space alone, by the rules for clicks', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e2', sid: 'e7' });
  await world.advance({ ticks: 2 });
  const input = inputOf(ann);
  const { press, where, told } = keysOf(ann, input);
  const offers = () => world.server.modules.use('board').offers(WELL).map((o) => `${o.from}${o.to}`);

  expect(where()).toBeNull();
  // The first arrow brings the marker out from the player's own square.
  press('ArrowUp');
  expect(where()).toBe('e3');
  expect(told).toEqual([CURSOR_HINTS.piece]);
  press('KeyW', 'Space');
  await world.advance({ ticks: 2 });
  expect(offers()).toEqual(['e2e4']);

  // Another piece: pick it, then a lit square.
  press('KeyS', 'KeyS', 'KeyS', 'KeyD', 'ArrowRight', 'Space');
  expect(where()).toBe('g1');
  expect(input.selected).toBe(parseSquare('g1'));
  press('ArrowUp', 'ArrowUp', 'ArrowLeft', 'Space');
  await world.advance({ ticks: 2 });
  expect(offers()).toEqual(['e2e4', 'g1f3']);
  // The marker moved, and the player did not.
  expect(at(world, ann.self().id)).toEqual(tileOf('e2'));
  expect(told).toHaveLength(1);
});

scenario('R19: a pawn is promoted with the arrows and Space', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'd7' }, '6k1/3P1ppp/8/8/8/8/5PPP/6K1 w');
  await world.advance({ ticks: 2 });
  const input = inputOf(ann);
  const { press } = keysOf(ann, input);
  press('ArrowUp', 'Space');
  expect(input.choices).toHaveLength(4);
  press('ArrowDown', 'Space'); // the knight, one square behind
  await world.advance({ ticks: 2 });
  expect(world.server.modules.use('board').offers(WELL)).toMatchObject([{ from: 'd7', to: 'd8', promotion: 'knight' }]);
});

scenario('R33: Space on one of their pieces on their turn calls it', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'e2', sid: 'e7' }, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq');
  await world.advance({ ticks: 2 });
  const called: string[] = [];
  const { press } = keysOf(ann, inputOf(ann, { call: (square) => called.push(square) }));
  press(...Array<string>(5).fill('ArrowUp'), 'Space');
  expect(called).toEqual(['e7']);
});

scenario('R25: from the bench Space brings the marker out, and picks a statue to step in for', async (t) => {
  const world = await boardGame(t);
  const { ann, cal } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, 'r3k2r/pp6/8/3p4/4P3/8/PP6/R3K2R w');
  await world.advance(FLOOR);
  const input = inputOf(cal);
  const { press, where, told, cursor } = keysOf(cal, input);
  press('ArrowUp');
  expect(where()).toBe('d6');
  await playMove(world, ann, 'e4d5');
  await world.advance({ ticks: 2 });
  // Off the board the arrows are for walking again.
  expect(cursor.out).toBe(false);
  press('Space');
  // Soot's bench is north of the board.
  expect(where()).toMatch(/^[a-h]8$/);
  expect(told.at(-1)).toBe(CURSOR_HINTS.walker);
  press(...Array<string>(8).fill('ArrowLeft'), 'Space');
  expect(where()).toBe('a8');
  input.stepIn();
  await world.advance({ ticks: 2 });
  expect(world.server.modules.use('board').pieceOn(WELL, 'a8')).toBe(cal.self().id);
  // The marker is put away with the place it was for.
  expect(cursor.out).toBe(false);
});

scenario('the marker stops at the edges, on a small board too, and is there only while a match runs', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'c1', sid: 'c6' }, undefined, GOOSE);
  await world.advance({ ticks: 2 });
  const { press, where, cursor } = keysOf(ann, inputOf(ann));
  press(...Array<string>(9).fill('ArrowUp'));
  expect(where()).toBe('c6');
  press(...Array<string>(9).fill('ArrowRight'), 'ArrowDown');
  expect(where()).toBe('f5');
  expect(cursor.hide()).toBe(true);
  expect(where()).toBeNull();
  press('Space');
  expect(where()).toBe('c1');
  world.command('board:reset goose_dispute');
  await world.advance({ ticks: 2 });
  expect(where()).toBeNull();
  expect(cursor.act()).toBe(false);
});

test('the marker is four corners, which no other mark is, and stays in its square', () => {
  const state = {
    board: WELL, size: 8, anchor: { x: 0, y: 0 }, phase: 'turn', position: '', lastMove: null, offers: [],
  } as unknown as BoardView['state'];
  const view: BoardView = { state, position: startPosition(), players: [], checked: null };
  const badges = { pawn: 0, knight: 1, bishop: 2, rook: 3, queen: 4, king: 5 };
  const rects = (cursor: SquareIndex | null) =>
    overlay({ view, badges, selected: null, lit: [], mine: null, cursor }).filter((i) => i.kind === 'rect');
  expect(rects(null)).toEqual([]);
  const marks = rects(parseSquare('a8'));
  // Two bars at each corner, dark under light.
  expect(marks).toHaveLength(16);
  for (const { x, y, w, h } of marks) {
    for (const edge of [x, y]) expect(edge).toBeGreaterThan(0.9);
    for (const edge of [x + w, y + h]) expect(edge).toBeLessThan(2.1);
    // The middle of each side stays open, so it is not the ring of a picked piece.
    expect(Math.max(w, h)).toBeLessThan(0.45);
  }
});

test('Space is left to a button or a field that has the keyboard, and to the page when it does nothing', () => {
  const page = new EventTarget();
  let does = true;
  let acts = 0;
  spaceKey(page, () => {
    acts++;
    return does;
  });
  const press = (code: string, on?: string, repeat = false): boolean => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { code, repeat });
    if (on !== undefined) Object.defineProperty(event, 'target', { value: { matches: (s: string) => s.split(', ').includes(on) } });
    page.dispatchEvent(event);
    return event.defaultPrevented;
  };
  expect(press('Space')).toBe(true);
  expect(acts).toBe(1);
  press('KeyX');
  press('Space', undefined, true);
  for (const field of ['button', 'input', 'textarea']) expect(press('Space', field)).toBe(false);
  expect(acts).toBe(1);
  does = false;
  expect(press('Space')).toBe(false);
});

import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { BoardInput, type Place } from '../modules/board/input.ts';
import { Ballot, BoardRoster, BoardState, Noticeboard, Seat } from '../modules/board/shared.ts';
import { at, boardGame, GOOSE, offer, place } from '../modules/board/testing.ts';
import { boardView } from '../modules/board/view.ts';
import { BOARD_KEYS, WELCOME, welcomeContent } from '../modules/board/welcome-panel.ts';
import * as chess from '../modules/chess/rules.ts';

/** Simulated minutes as ticks. */
const MINUTE = 60 * 20;

/** The board a bot sees, as its browser would read it. */
function viewOf(bot: Bot) {
  const state = bot.entities().map((e) => e.get(BoardState)).find((s) => s !== undefined);
  const roster = bot.entities().map((e) => e.get(BoardRoster)).find((r) => r !== undefined);
  return state === undefined ? null : boardView(state, roster?.players);
}

/** What the welcome panel tells a player, from what they were sent. */
function panelOf(bot: Bot, defs: Parameters<typeof welcomeContent>[1], here: { x: number; y: number }) {
  const boards = bot.entities().flatMap((e) => e.get(Noticeboard)?.boards ?? []);
  return welcomeContent(boards, defs, BOARD_KEYS, here);
}

/** Reads "31 steps west, 13 north" as a person would. */
function follow(way: string, { x, y }: { x: number; y: number }): { x: number; y: number } {
  const to = { x, y };
  for (const [, steps, dir] of way.matchAll(/(\d+)(?: steps?)? (north|south|east|west)/g))
    if (dir === 'north' || dir === 'south') to.y += Number(steps) * (dir === 'north' ? -1 : 1);
    else to.x += Number(steps) * (dir === 'west' ? -1 : 1);
  return to;
}

for (const company of ['one stranger waits', 'a stranger comes along later'] as const)
  scenario(`the first ten minutes: a newcomer who does what the welcome panel says is in a match within 3 and backs a move within 4: ${company}`, async (t) => {
    const world = await boardGame(t);
    const defs = new Map([...(world.project.content.get('boards') ?? [])].map(([id, { value }]) => [id, value])) as unknown as Parameters<typeof welcomeContent>[1];
    const board = world.server.modules.use('board');
    const other = await world.bot('stranger');
    if (company === 'one stranger waits') await place(world, { stranger: 'd6' }, GOOSE);
    const nina = await world.bot('nina');
    const login = world.tick;
    await world.advance({ ticks: 20 });
    expect(nina.events().some((e) => e.name === 'board:welcome')).toBe(true);

    // "The boards": the first one listed, by the way it gives.
    const here = at(world, nina.self().id) ?? { x: 0, y: 0 };
    const first = panelOf(nina, defs, here).boards[0];
    if (first === undefined) throw new Error('The panel lists no board.');
    expect(first.open).toBe(true);
    if (company === 'one stranger waits') expect(first).toMatchObject({ name: 'The Goose Dispute', doing: 'Gathering: Chalk 0 of 1, Soot 1 of 1' });
    const gate = follow(first.way, here);
    expect(gate).toEqual(first.gate);
    expect(await nina.moveTo(gate.x, gate.y)).toEqual({ ok: true });

    // "Stand on a marked square to take that piece": the nearest marked one that is free.
    expect(WELCOME[0]).toBe('Stand on a marked square to take that piece.');
    const view = viewOf(nina);
    if (view === null) throw new Error('No board in view at the gate.');
    const { anchor, size } = view.state;
    const marked = [...view.position.squares.entries()].filter(([, piece]) => piece !== null).map(([s]) => ({ x: anchor.x + 1 + chess.fileOf(s), y: anchor.y + size - chess.rankOf(s) }));
    const taken = new Set(nina.entities().map((e) => `${e.x},${e.y}`));
    const far = (p: { x: number; y: number }) => Math.abs(p.x - gate.x) + Math.abs(p.y - gate.y);
    const square = marked.filter((p) => !taken.has(`${p.x},${p.y}`)).sort((a, b) => far(a) - far(b))[0];
    if (square === undefined) throw new Error('No marked square is free.');
    expect(await nina.moveTo(square.x, square.y)).toEqual({ ok: true });

    if (company !== 'one stranger waits') {
      await world.advance({ seconds: 60 });
      const id = view.state.board;
      await place(world, { stranger: view.state.size === 8 ? 'd7' : 'd6' }, id);
    }
    while (nina.self().get(Seat)?.side == null && world.tick - login < 5 * MINUTE) await world.advance({ ticks: 5 });
    expect(nina.self().get(Seat)?.side).toBe('chalk');
    expect(world.tick - login).toBeLessThan(3 * MINUTE);

    // "On your side's turn, click a piece and a square to offer a move, or press a number to back one."
    const sent: Promise<unknown>[] = [];
    const input = new BoardInput({
      seat: (): Place | null => {
        const seat = nina.self().get(Seat);
        const now = viewOf(nina);
        return seat?.side == null || now === null ? null : { view: now, side: seat.side, as: seat.square === null ? 'bench' : 'piece' };
      },
      standing: () => at(world, nina.self().id) ?? null,
      offer: (from, to) => sent.push(offer(nina, from + to)),
      back: () => {},
      stepIn: () => {},
    });
    await world.advance({ ticks: 2 });
    // A click on a piece lights the squares it can go to. The queen they stand as has none yet, so they try the next piece.
    for (const piece of marked.sort((a, b) => far(a) - far(b))) if (input.lit.length === 0) input.click(piece);
    const target = input.lit[0];
    if (target === undefined) throw new Error('No square is lit.');
    input.click({ x: anchor.x + 1 + chess.fileOf(target), y: anchor.y + size - chess.rankOf(target) });
    await Promise.all(sent);
    await world.advance({ ticks: 1 });
    // Alone on the side, their one back decides. It is played at the floor.
    expect(nina.self().get(Ballot)?.mine ?? 1).toBe(1);
    expect(sent).toHaveLength(1);
    while (board.position(view.state.board)?.includes(' w ') === true) await world.advance({ ticks: 1 });
    expect(nina.events().some((e) => e.name === 'board:movePlayed' && (e.data as { by: number }).by === nina.self().id)).toBe(true);
    expect(world.tick - login).toBeLessThan(4 * MINUTE);
    expect(other.closedReason).toBeNull();
  });

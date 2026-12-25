import { readFileSync } from 'node:fs';
import type { Bot } from '@flagstone-engine/bots';
import { Position } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { BoardSchema, Noticeboard } from './shared.ts';
import { boardGame, BRIDGE, GOOSE, greenOf, HEDGE, place, run, WELL } from './testing.ts';
import { BOARD_KEYS, WELCOME, wayTo, welcomeContent } from './welcome-panel.ts';

const read = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const welcomes = (bot: Bot) => bot.events().filter((e) => e.name === 'board:welcome').length;
const noticeOf = (bot: Bot, board: string) =>
  bot.entities().flatMap((e) => e.get(Noticeboard)?.boards ?? []).find((b) => b.board === board);

scenario('a character is shown the welcome panel on their first login, and never again', async (t) => {
  const world = await boardGame(t);
  const ann = await world.bot('ann');
  await world.advance({ ticks: 2 });
  expect(welcomes(ann)).toBe(1);
  // Being carried sends their client the map again, which is no new arrival.
  run(world, 'teleport ann 40 60');
  await world.advance({ ticks: 2 });
  expect(welcomes(ann)).toBe(1);

  world.restart();
  const again = await world.bot('ann');
  const bea = await world.bot('bea');
  await world.advance({ ticks: 2 });
  expect(welcomes(again)).toBe(0);
  expect(welcomes(bea)).toBe(1);
});

scenario('the noticeboard stands at (58,68) and follows every board within a second', async (t) => {
  const world = await boardGame(t);
  const ann = await world.bot('ann');
  await world.advance({ ticks: 2 });
  const { entities } = greenOf(world);
  expect(entities.with(Noticeboard, Position).map((id) => entities.get(id, Position))).toMatchObject([{ x: 58, y: 68 }]);
  const players = { chalk: 0, soot: 0 };
  // The west gate on the south side of each.
  const gates: Record<string, { x: number; y: number }> = { [WELL]: { x: 24, y: 25 }, [HEDGE]: { x: 82, y: 25 }, [GOOSE]: { x: 25, y: 59 }, [BRIDGE]: { x: 85, y: 59 } };
  for (const board of world.server.modules.use('board').boards()) expect(noticeOf(ann, board)).toEqual({ board, now: 'gathering', players, gate: gates[board] });

  await world.bots('bea', 'cat', 'sid');
  await place(world, { bea: 'd1', cat: 'a1', sid: 'd6' }, GOOSE);
  await world.advance({ ticks: 20 });
  expect(noticeOf(ann, GOOSE)).toMatchObject({ now: 'countdown', players: { chalk: 2, soot: 1 } });
  run(world, 'board:start goose_dispute');
  await world.advance({ ticks: 20 });
  expect(noticeOf(ann, GOOSE)).toMatchObject({ now: 'match', players: { chalk: 2, soot: 1 } });
  expect(noticeOf(ann, WELL)).toMatchObject({ now: 'gathering', players });
  run(world, 'board:reset goose_dispute');
  await world.advance({ ticks: 1 });
  // Three people still stand on its squares, so it counts down again.
  await world.advance({ ticks: 19 });
  expect(noticeOf(ann, GOOSE)).toMatchObject({ now: 'countdown', players: { chalk: 2, soot: 1 } });
});

test('the panel says the three sentences of story.md, in full', () => {
  expect(read('docs/story.md').replace(/\s+/g, ' ')).toContain(`"${WELCOME.join(' ')}"`);
});

test('the panel lists the boards to join first, where somebody waits and then the nearest, with the way there', () => {
  const NAMES = ['well_dispute', 'hedge_dispute', 'goose_dispute', 'bridge_toll'] as const;
  const defs = new Map(NAMES.map((n) => [`rank-and-file:${n}`, BoardSchema.parse(JSON.parse(read(`content/boards/${n}.json`)))]));
  const nobody = { chalk: 0, soot: 0 };
  const boards = [
    { board: WELL, now: 'gathering' as const, players: { chalk: 0, soot: 1 }, gate: { x: 24, y: 25 } },
    { board: HEDGE, now: 'gathering' as const, players: nobody, gate: { x: 82, y: 25 } },
    { board: GOOSE, now: 'match' as const, players: { chalk: 3, soot: 1 }, gate: { x: 25, y: 59 } },
    { board: BRIDGE, now: 'gathering' as const, players: nobody, gate: { x: 85, y: 59 } },
  ];
  const content = welcomeContent(boards, defs, BOARD_KEYS, { x: 56, y: 72 });
  expect(content.boards.map(({ gate: _, ...b }) => b)).toEqual([
    { name: 'The Well Dispute', doing: 'Gathering: Chalk 0 of 2, Soot 1 of 2', open: true, way: '47 steps north, 32 west' },
    { name: 'The Bridge Toll', doing: 'Gathering: Chalk 0 of 1, Soot 0 of 1', open: true, way: '29 steps east, 13 north' },
    { name: 'The Hedge Dispute', doing: 'Gathering: Chalk 0 of 2, Soot 0 of 2', open: true, way: '47 steps north, 26 east' },
    { name: 'The Goose Dispute', doing: 'Match on: Chalk 3, Soot 1', open: false, way: '31 steps west, 13 north' },
  ]);
  expect(content.keys).toEqual(BOARD_KEYS);
  expect(wayTo({ x: 5, y: 5 }, { x: 5, y: 6 })).toBe('1 step south');
  expect(wayTo({ x: 5, y: 5 }, { x: 5, y: 5 })).toBe('You are at its gate');
});

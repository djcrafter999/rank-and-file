import { readFileSync } from 'node:fs';
import type { Bot } from '@flagstone-engine/bots';
import { Position } from '@flagstone-engine/sim';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { BoardSchema, Noticeboard } from './shared.ts';
import { boardGame, GOOSE, greenOf, place, run, WELL } from './testing.ts';
import { BOARD_KEYS, WELCOME, welcomeContent } from './welcome-panel.ts';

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
  const seated = { chalk: 0, soot: 0 };
  for (const board of world.server.modules.use('board').boards()) expect(noticeOf(ann, board)).toEqual({ board, now: 'gathering', seated });

  await world.bots('bea', 'cat', 'sid');
  await place(world, { bea: 'd1', cat: 'a1', sid: 'd6' }, GOOSE);
  await world.advance({ ticks: 20 });
  expect(noticeOf(ann, GOOSE)).toMatchObject({ now: 'countdown' });
  run(world, 'board:start goose_dispute');
  await world.advance({ ticks: 20 });
  expect(noticeOf(ann, GOOSE)).toEqual({ board: GOOSE, now: 'match', seated: { chalk: 2, soot: 1 } });
  expect(noticeOf(ann, WELL)).toEqual({ board: WELL, now: 'gathering', seated });
  run(world, 'board:reset goose_dispute');
  await world.advance({ ticks: 1 });
  // Three people still stand on its squares, so it counts down again.
  await world.advance({ ticks: 19 });
  expect(noticeOf(ann, GOOSE)).toEqual({ board: GOOSE, now: 'countdown', seated });
});

test('the panel says the three sentences of story.md, in full', () => {
  expect(read('docs/story.md').replace(/\s+/g, ' ')).toContain(`"${WELCOME.join(' ')}"`);
});

test('the panel lists each board by name, with what it is doing', () => {
  const def = (name: string) => BoardSchema.parse(JSON.parse(read(`content/boards/${name}.json`)));
  const defs = new Map([[WELL, def('well_dispute')], [GOOSE, def('goose_dispute')]]);
  const seated = { chalk: 3, soot: 1 };
  const boards = [
    { board: WELL, now: 'gathering' as const, seated: { chalk: 0, soot: 0 } },
    { board: GOOSE, now: 'match' as const, seated },
  ];
  expect(welcomeContent(boards, defs, BOARD_KEYS)).toEqual({
    boards: [
      { name: 'The Well Dispute', doing: 'Gathering, 2 a side to start', open: true },
      { name: 'The Goose Dispute', doing: 'Match on: Chalk 3, Soot 1', open: false },
    ],
    keys: BOARD_KEYS,
  });
});

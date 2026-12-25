import { readFileSync } from 'node:fs';
import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { recordContent } from './record-panel.ts';
import { NO_RECORD, type PastResult, withResult } from './records.ts';
import { type BoardDef, BoardSchema, Signpost } from './shared.ts';
import { boardGame, GOOSE, run, WELL } from './testing.ts';

const read = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const NAMES = ['well_dispute', 'hedge_dispute', 'goose_dispute', 'bridge_toll'] as const;
const defs = Object.fromEntries(NAMES.map((n) => [n, BoardSchema.parse(JSON.parse(read(`content/boards/${n}.json`)))])) as Record<
  (typeof NAMES)[number],
  BoardDef
>;
/** Where someone can read each signpost: the tile south of it. */
const BELOW = { well_dispute: '19 27', hedge_dispute: '77 27', goose_dispute: '21 61', bridge_toll: '81 61' } as const;

const signOf = (bot: Bot, board: string) => bot.entities().find((e) => e.get(Signpost)?.board === board);

scenario('R37: each board has a signpost that shows its own record, a second after a result at the latest', async (t) => {
  const world = await boardGame(t);
  const eve = await world.bot('eve');
  for (const name of NAMES) {
    run(world, `teleport eve ${BELOW[name]}`);
    await world.advance({ ticks: 2 });
    expect(await eve.step('north'), name).toMatchObject({ ok: false, code: 'occupied' });
    const board = `rank-and-file:${name}`;
    expect(signOf(eve, board)?.get(Signpost), name).toEqual({ board, record: NO_RECORD });
  }

  const [ann, sid] = await world.bots('ann', 'sid');
  run(world, 'teleport ann 26 58');
  run(world, 'teleport sid 26 53');
  run(world, 'teleport eve 21 61');
  await world.advance({ ticks: 1 });
  run(world, 'board:start goose_dispute');
  await world.advance({ ticks: 1 });
  expect(await sid.intent('board:switch', { which: 'flag', on: true })).toEqual({ ok: true });
  await world.advance({ ticks: 20 });
  expect(ann.events().some((e) => e.name === 'board:matchEnded')).toBe(true);
  const record = { chalk: 1, soot: 0, draws: 0, results: [{ winner: 'chalk', how: 'resignation', moves: 0, players: { chalk: 1, soot: 1 } }] };
  expect(signOf(eve, GOOSE)?.get(Signpost)).toEqual({ board: GOOSE, record });

  // The other boards' signposts say nothing of it, and a restart keeps what this one says.
  world.restart();
  const again = await world.bot('eve');
  await world.advance({ ticks: 2 });
  expect(signOf(again, GOOSE)?.get(Signpost)?.record).toEqual(record);
  run(world, `teleport eve ${BELOW.well_dispute}`);
  await world.advance({ ticks: 2 });
  expect(signOf(again, WELL)?.get(Signpost)?.record).toEqual(NO_RECORD);
});

test('each signpost has the history line of story.md, and no two are the same', () => {
  const story = read('docs/story.md');
  for (const name of NAMES) expect(story).toContain(`| \`rank-and-file:${name}\` | "${recordContent(defs[name], NO_RECORD).history}" |`);
  expect(new Set(NAMES.map((n) => defs[n].history)).size).toBe(4);
});

test('the panel names the clock and the variant of the board', () => {
  const rules = NAMES.map((n) => recordContent(defs[n], NO_RECORD).rules);
  expect(rules).toEqual([
    'Chess on 8 by 8 squares, 30 seconds a turn.',
    'Chess on 8 by 8 squares, 60 seconds a turn.',
    'Los Alamos chess on 6 by 6 squares, 20 seconds a turn.',
    'Los Alamos chess on 6 by 6 squares, 30 seconds a turn.',
  ]);
  expect(recordContent({ ...defs.goose_dispute, clockMs: 45_000 }, NO_RECORD).rules).toContain('45 seconds');
});

test('the panel lists the totals and the results, newest first', () => {
  const results: PastResult[] = [
    { winner: null, how: 'handshake', moves: 1, players: { chalk: 2, soot: 2 } },
    { winner: 'soot', how: 'checkmate', moves: 34, players: { chalk: 5, soot: 1 } },
  ];
  const content = recordContent(defs.well_dispute, results.reduce(withResult, NO_RECORD));
  expect(content.title).toBe('The Well Dispute');
  expect(content.totals.map((t) => t.count)).toEqual([0, 1, 1]);
  expect(content.results).toEqual([
    { text: 'Checkmate: Soot wins', detail: '34 moves, Chalk 5, Soot 1' },
    { text: 'Hands shaken: a draw', detail: '1 move, 2 a side' },
  ]);
});

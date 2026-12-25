import type { Bot } from '@flagstone-engine/bots';
import { Name, Position, Sprite } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { Umpire, UmpireSays } from './shared.ts';
import {
  back,
  boardGame,
  BRIDGE,
  configOf,
  FLOOR,
  GOOSE,
  greenOf,
  HEDGE,
  hob,
  lineOf,
  linesOf,
  offer,
  place,
  playMove,
  RULES,
  run,
  said,
  seated,
  type UmpireName,
  UMPIRES,
  WELL,
} from './testing.ts';
import { CrowdConfigSchema } from '../crowd/shared.ts';
import { rows, Speeches, UMPIRE_EVENTS, type UmpireEvent, UmpireLinesSchema } from './umpire.ts';

const CROWD = CrowdConfigSchema.parse(configOf('crowd'));
const phase = (world: TestWorld) => world.server.modules.use('board').phase(WELL);
const heard = (bot: Bot) => bot.events().filter((e) => e.name === UmpireSays.name).map((e) => UmpireSays.schema.parse(e.data));

scenario('Hob has a line for all 21 events, and says one of his two each time', async (t) => {
  const expected = new Map<UmpireEvent, unknown>();
  const got = new Map<UmpireEvent, string[]>();
  const WON = { winner: 'Chalk', loser: 'Soot' };
  /** Plays a match on a fresh green and checks what Hob said about some of the events. */
  const play = async (
    position: string | undefined,
    places: Record<string, string>,
    about: Partial<Record<UmpireEvent, Record<string, string | number>>>,
    doing: (world: TestWorld, bots: Record<string, Bot>) => Promise<unknown>,
    well = {},
  ) => {
    const world = await boardGame(t, { well });
    const bots = await seated(world, places, position);
    await doing(world, bots);
    await world.advance({ ticks: 2 });
    for (const [event, words] of Object.entries(about) as [UmpireEvent, Record<string, string | number>][]) {
      expected.set(event, hob(event, words));
      got.set(event, said(Object.values(bots)[0] as Bot, event));
    }
  };
  const until = async (world: TestWorld, wanted: string) => {
    while (phase(world) !== wanted) await world.advance({ ticks: 1 });
  };

  // Gathering: a call to the first to come, a countdown that is broken off, and one that runs.
  const world = await boardGame(t);
  const [ann, bea, sid, tom] = (await world.bots('ann', 'bea', 'sid', 'tom')) as [Bot, Bot, Bot, Bot];
  run(world, 'teleport ann 17 20');
  await world.advance({ ticks: 6 });
  got.set('gathering_call', said(ann));
  expected.set('gathering_call', hob('gathering_call', { minimum: 2 }));
  await place(world, { ann: 'e2', bea: 'd2', sid: 'e7', tom: 'd7' });
  await until(world, 'countdown');
  run(world, 'teleport tom 17 18');
  await until(world, 'gathering');
  await world.advance({ ticks: 1 });
  got.set('countdown_start', said(ann, 'countdown_start'));
  expected.set('countdown_start', hob('countdown_start', { seconds: RULES.countdownMs / 1000 }));
  got.set('countdown_cancelled', said(ann, 'countdown_cancelled'));
  expected.set('countdown_cancelled', hob('countdown_cancelled', { side: 'Soot' }));
  await place(world, { tom: 'd7' });
  await until(world, 'turn');
  await ann.intent('crowd:pointOfOrder', {});
  await world.advance(FLOOR);
  await offer(ann, 'e2e4');
  await back(bea, 1);
  await until(world, 'playing');
  await until(world, 'turn');
  // Nobody of Soot offers a thing.
  await world.advance({ ms: RULES.well.clockMs });
  await world.advance({ ticks: 1 });
  const words: Partial<Record<UmpireEvent, Record<string, string | number>>> = {
    match_start: { side: 'Chalk' },
    point_of_order: { side: 'Chalk', seconds: CROWD.pointOfOrderMs / 1000 },
    early_play: { side: 'Chalk' },
    last_ten_seconds: { side: 'Soot' },
    dither: { side: 'Soot', marks: 1, limit: RULES.dithersToForfeit },
  };
  for (const [event, w] of Object.entries(words) as [UmpireEvent, Record<string, string | number>][]) {
    got.set(event, said(ann, event));
    expected.set(event, hob(event, w));
  }
  await sid.intent('board:switch', { which: 'flag', on: true });

  await play('4k3/8/8/3p4/4P3/8/P7/4K3 w', { ann: 'e4', sid: 'e8' }, { capture: { side: 'Soot', piece: 'pawn' } }, async (w, b) => {
    await w.advance(FLOOR);
    await playMove(w, b.ann as Bot, 'e4d5');
  });
  await play('8/1P4k1/8/8/8/8/8/4K2R w K', { ann: 'b7', sid: 'g7' }, { castling: { side: 'Chalk' }, promotion: { side: 'Chalk', piece: 'queen' }, check: { side: 'Soot' } }, async (w, b) => {
    await w.advance(FLOOR);
    await playMove(w, b.ann as Bot, 'b7b8');
    await playMove(w, b.sid as Bot, 'g7g6');
    await playMove(w, b.ann as Bot, 'e1g1');
    await playMove(w, b.sid as Bot, 'g6h6');
    await playMove(w, b.ann as Bot, 'b8h8');
  });
  await play('k7/7R/8/8/8/8/8/2K5 b', { ann: 'c1', sid: 'a8' }, { forced_move: { side: 'Soot' } }, (w) => w.advance({ ticks: 1 }));
  await play(undefined, { ann: 'e2', sid: 'e7' }, { white_flag: WON }, (_w, b) => (b.sid as Bot).intent('board:switch', { which: 'flag', on: true }));
  await play(undefined, { ann: 'e2', sid: 'e7' }, { handshake: {} }, async (_w, b) => {
    for (const bot of [b.ann, b.sid]) await (bot as Bot).intent('board:switch', { which: 'shake', on: true });
  });
  await play('6k1/8/6K1/8/8/8/8/R7 w', { ann: 'a1', sid: 'g8' }, { checkmate: WON }, async (w, b) => {
    await w.advance(FLOOR);
    await playMove(w, b.ann as Bot, 'a1a8');
  });
  await play('7k/8/6K1/8/8/8/5Q2/8 w', { ann: 'f2', sid: 'h8' }, { stalemate: {} }, async (w, b) => {
    await w.advance(FLOOR);
    await playMove(w, b.ann as Bot, 'f2f7');
  });
  await play('4k3/8/8/3p4/4K3/8/8/8 w', { ann: 'e4', sid: 'e8' }, { automatic_draw: { why: 'Neither side has the pieces left to give mate.' } }, async (w, b) => {
    await w.advance(FLOOR);
    await playMove(w, b.ann as Bot, 'e4d5');
  });
  await play('4k3/8/8/8/8/8/P7/4K3 b', { ann: 'e1', sid: 'e8' }, { dusk_rule: { result: 'Chalk wins on points.' } }, async (w, b) => {
    await w.advance(FLOOR);
    await playMove(w, b.sid as Bot, 'e8e7');
  }, { duskMoves: 1 });
  await play('4k3/8/8/8/8/8/P7/4K3 b', { ann: 'e1', sid: 'e8' }, { forfeit: WON }, async (w, b) => {
    while (phase(w) !== 'finished') {
      if (phase(w) === 'turn' && w.server.modules.use('board').position(WELL)?.includes(' w') && w.server.modules.use('board').offers(WELL).length === 0)
        for (const move of ['e1e2', 'e2e1', 'e1d1', 'e2e3', 'd1e1']) await offer(b.ann as Bot, move);
      await w.advance({ ticks: 10 });
    }
  });
  await play(undefined, { ann: 'e2', sid: 'e7' }, { abandoned_side: WON }, async (w, b) => {
    await (b.sid as Bot).intent('board:leave', {});
    await w.advance(FLOOR);
    await playMove(w, b.ann as Bot, 'e2e4');
  });

  expect(Object.fromEntries(got)).toEqual(Object.fromEntries([...expected].map(([event, line]) => [event, [line]])));
  expect([...got.keys()].sort()).toEqual([...UMPIRE_EVENTS].sort());
});

scenario("Hob's lines are chat for everyone in the enclosure, in his name, and for nobody else", async (t) => {
  const world = await boardGame(t);
  const [eve, far] = (await world.bots('eve', 'far')) as [Bot, Bot];
  run(world, 'teleport eve 15 12');
  run(world, 'teleport far 14 12');
  await world.advance({ ticks: 1 });
  run(world, 'board:start well_dispute');
  await world.advance({ ticks: 1 });
  const lines = heard(eve).map((e) => `${e.speaker}: ${e.text}`);
  expect(lines.length).toBeGreaterThan(0);
  expect(eve.heard().map((l) => l.text)).toEqual(lines);
  expect(lines.every((l) => l.startsWith('Hob Quillon: '))).toBe(true);
  expect(far.heard()).toEqual([]);
  expect(heard(far)).toEqual([]);
});

scenario('both of the variants are used, picked by the seed', async (t) => {
  const lines = async (seed: number) => {
    const world = await boardGame(t, { seed });
    const eve = await world.bot('eve');
    run(world, 'teleport eve 17 20');
    await world.advance({ ticks: 1 });
    for (let i = 0; i < 12; i++) {
      run(world, 'board:start well_dispute');
      run(world, 'board:reset well_dispute');
    }
    await world.advance({ ticks: 1 });
    return said(eve, 'match_start');
  };
  const first = await lines(1);
  expect(new Set(first).size).toBe(2);
  expect(await lines(1)).toEqual(first);
  expect(await lines(2)).not.toEqual(first);
});

scenario('Hob stands at (30,20), cannot be walked through, and is there once after a restart', async (t) => {
  const world = await boardGame(t);
  const hobs = () => {
    const { entities } = greenOf(world);
    return entities.with(Umpire, Position).filter((id) => entities.get(id, Umpire)?.board === WELL).map((id) => {
      const { x, y } = entities.get(id, Position) ?? {};
      return { x, y, name: entities.get(id, Name)?.name, looks: entities.get(id, Sprite)?.animation, board: entities.get(id, Umpire)?.board };
    });
  };
  const standing = [{ x: 30, y: 20, name: 'Hob Quillon', looks: 'hob', board: WELL }];
  await world.advance({ ticks: 1 });
  expect(hobs()).toEqual(standing);
  const eve = await world.bot('eve');
  run(world, 'teleport eve 31 20');
  await world.advance({ ticks: 1 });
  expect(await eve.step('west')).toMatchObject({ ok: false, code: 'occupied' });
  run(world, 'board:start well_dispute');
  run(world, 'board:reset well_dispute');
  await world.advance({ ticks: 20 });
  expect(hobs()).toEqual(standing);
  world.restart();
  await world.advance({ ticks: 20 });
  expect(hobs()).toEqual(standing);
});

/** Each Umpire's board, where they stand, and a match of a check, an answer and the mate. */
const BIG = { position: '8/k7/6R1/8/8/8/8/K6Q w', chalk: 'h1', soot: 'a7', moves: ['h1h7', 'a7a8', 'g6g8'] } as const;
const SMALL = { position: '6/k5/4R1/6/6/K4Q w', chalk: 'f1', soot: 'a5', moves: ['f1f5', 'a5a6', 'e4e6'] } as const;
const POSTS = {
  hob: { board: WELL, x: 30, y: 20, match: BIG },
  ottoline: { board: HEDGE, x: 88, y: 20, match: BIG },
  pip: { board: GOOSE, x: 30, y: 55, match: SMALL },
  marrow: { board: BRIDGE, x: 90, y: 55, match: SMALL },
} as const satisfies Record<UmpireName, unknown>;

scenario('each board has its own Umpire, who calls its start, its check and its mate in their own words', async (t) => {
  const world = await boardGame(t);
  await world.advance({ ticks: 1 });
  const { entities } = greenOf(world);
  for (const name of Object.keys(POSTS) as UmpireName[]) {
    const { board, x, y, match } = POSTS[name];
    const { speaker } = linesOf(name);
    const figure = entities.with(Umpire).find((id) => entities.get(id, Umpire)?.board === board);
    if (figure === undefined) throw new Error(`${board} has no Umpire`);
    expect(entities.get(figure, Position)).toMatchObject({ x, y });
    expect(entities.get(figure, Name)?.name).toBe(speaker);
    expect(entities.get(figure, Sprite)?.animation).toBe(name);

    const bots = await seated(world, { [`${name}_c`]: match.chalk, [`${name}_s`]: match.soot }, match.position, board);
    const [chalk, soot] = Object.values(bots) as [Bot, Bot];
    await world.advance(FLOOR);
    for (const [i, move] of match.moves.entries()) await playMove(world, i === 1 ? soot : chalk, move, board);
    await world.advance({ ticks: 1 });
    expect(said(soot, 'match_start', 'check', 'checkmate')).toEqual([
      lineOf(name, 'match_start', { side: 'Chalk' }),
      lineOf(name, 'check', { side: 'Soot' }),
      lineOf(name, 'checkmate', { winner: 'Chalk', loser: 'Soot' }),
    ]);
    const lines = soot.heard().map((l) => l.text);
    expect(lines.length, name).toBeGreaterThan(2);
    expect(lines.every((l) => l.startsWith(`${speaker}: `)), name).toBe(true);
  }
});

test('every Umpire has two lines for all 21 events, and no line is shared word for word', () => {
  const all = (Object.keys(UMPIRES) as UmpireName[]).flatMap((name) => {
    const { lines, draws, dusk } = linesOf(name);
    expect(Object.keys(lines).sort(), name).toEqual([...UMPIRE_EVENTS].sort());
    for (const event of UMPIRE_EVENTS) expect(lines[event], `${name} ${event}`).toHaveLength(2);
    return [...Object.values(lines).flat(), ...Object.values(draws), ...Object.values(dusk ?? {})];
  });
  expect(all).toHaveLength(4 * (42 + 3 + 2));
  expect(new Set(all.map((line) => line.toLowerCase())).size).toBe(all.length);
});

test('a line set may not leave a blank that the board does not fill', () => {
  const set = {
    figure: 'x',
    speaker: 'X',
    animation: 'x',
    lines: { check: ['Check, {winner}.'] },
    draws: { repetition: 'a', fifty_moves: 'b', material: 'c' },
    dusk: { won: '{winner}', level: 'd' },
  };
  expect(UmpireLinesSchema.safeParse(set).error?.issues.map((i) => i.path)).toEqual([['lines', 'check', 0]]);
  expect(UmpireLinesSchema.safeParse({ ...set, lines: { check: ['Check, {side}.'] } }).success).toBe(true);
});

test('words over a head are broken into rows', () => {
  expect(rows('Check. Somebody tell the king.', 16)).toBe('Check. Somebody\ntell the king.');
});

test('lines said close together float apart', () => {
  const over = new Speeches(4000);
  expect(over.add('Carried.', 0)).toBe(0);
  // Said at once: right over the first.
  expect(over.add('Taken.\nTo the bench with you.', 0)).toBeCloseTo(0.54);
  // A quarter of the way on, both are a quarter of a tile higher, and there is no room under them.
  expect(over.add('Check.', 1000)).toBeCloseTo(0.54 + 0.84 + 0.12 + 0.25);
  // By now the first has made room for one row under it.
  expect(over.add('Ten seconds!', 3000)).toBe(0);
  // Once all have gone, a line has the usual place.
  expect(over.add('Mate.\nSomebody\ntell the king.', 8000)).toBe(0);
});

test('two lines said 0 to 4 seconds apart never overlap while both can be seen, nor does a third', () => {
  const words = (rows: number): string => Array(rows).fill('x').join('\n');
  for (let first = 0; first <= 4000; first += 100)
    for (let second = 0; second <= 4000; second += 400)
      for (const sizes of [[1, 1, 1], [3, 1, 2], [1, 4, 1], [4, 4, 4]]) {
        const over = new Speeches(4000);
        const lines = [0, first, first + second].map((from, i) => ({ from, rows: sizes[i] ?? 1, up: over.add(words(sizes[i] ?? 1), from) }));
        for (const [i, a] of lines.entries())
          for (const b of lines.slice(i + 1))
            for (let now = b.from; now < a.from + 4000; now += 200) {
              // Where the engine draws the lowest row's foot, and a row is 0.42 tiles.
              const [one, two] = [a, b].map((l) => l.up + (now - l.from) / 4000).map((foot, k) => [foot, foot + 0.42 * (k === 0 ? a : b).rows] as const);
              if (one === undefined || two === undefined) throw new Error('two lines');
              expect(one[1] <= two[0] || two[1] <= one[0], `${first} and ${second} ms apart, ${now} ms in`).toBe(true);
            }
      }
});

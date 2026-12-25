import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { applyMove, legalMoves, type Position, readPosition, squareName, startPosition, writePosition } from '../modules/chess/rules.ts';
import { BoardState, UmpireSays } from '../modules/board/shared.ts';
import {
  at,
  back,
  boardGame,
  BRIDGE,
  configOf,
  FLOOR,
  GOOSE,
  HEDGE,
  linesOf,
  mismatches,
  offer,
  onBench,
  place,
  playMove,
  RULES,
  run,
  seated,
  sideTile,
  tileOf,
  type UmpireName,
  UMPIRES,
  WELL,
} from '../modules/board/testing.ts';
import { CrowdConfigSchema, SIDE_CHANNEL } from '../modules/crowd/shared.ts';

const sideLines = (bot: Bot) => bot.heard().filter((l) => l.channel === SIDE_CHANNEL).map((l) => l.text);

/** Four short games. Each is played to its own end by two players a side. */
const GAMES = {
  [WELL]: { umpire: 'hob', squares: ['e2', 'd1', 'e7', 'd8'], moves: 'f2f3 e7e5 g2g4 d8h4', ends: { winner: 'soot', how: 'checkmate' } },
  [HEDGE]: { umpire: 'ottoline', squares: ['e2', 'd1', 'e7', 'b8'], moves: 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7', ends: { winner: 'chalk', how: 'checkmate' } },
  [GOOSE]: { umpire: 'pip', squares: ['d1', 'e1', 'd6', 'f5'], moves: 'e1f3 f5f4 f3d4 f6f5 d4f5', ends: { winner: 'chalk', how: 'checkmate' } },
  [BRIDGE]: { umpire: 'marrow', squares: ['d1', 'b2', 'd6', 'a5'], moves: 'b2b3 a5a4 b3a4', ends: { winner: null, how: 'handshake' } },
} as const satisfies Record<string, { umpire: UmpireName; squares: readonly string[]; moves: string; ends: unknown }>;

/** One match, as the test follows it by hand. */
interface Table {
  readonly id: keyof typeof GAMES;
  readonly name: string;
  /** Two of Chalk, then two of Soot. */
  readonly bots: readonly Bot[];
  readonly moves: readonly string[];
  expected: Position;
  played: number;
  /** The move of this turn has been offered. */
  asked: boolean;
  /** The match is over, and its players have walked off. */
  over: boolean;
  readonly called: string[];
}

scenario('M4: four matches run at once and share nothing, while people walk between the stands', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const tables: Table[] = [];
  // Everyone logs in first: that takes a while, and no clock should run meanwhile.
  const seatNames = (name: string) => ['chalk_a', 'chalk_b', 'soot_a', 'soot_b'].map((n) => `${name.split('_')[0]}_${n}`);
  const everyone = await world.bots(...Object.keys(GAMES).flatMap((id) => seatNames(id.split(':')[1] ?? id)));
  const guests = await world.bots('walker_0', 'walker_1', 'walker_2', 'walker_3');
  for (const [id, { squares, moves }] of Object.entries(GAMES) as [Table['id'], (typeof GAMES)[Table['id']]][]) {
    const name = id.split(':')[1] ?? id;
    const bots = everyone.slice(tables.length * 4, tables.length * 4 + 4);
    await place(world, Object.fromEntries(seatNames(name).map((n, i) => [n, squares[i] ?? ''])), id);
    run(world, `board:start ${name}`);
    const expected = readPosition(board.position(id) ?? '') ?? startPosition();
    tables.push({ id, name, bots, moves: moves.split(' '), expected, played: 0, asked: false, over: false, called: [] });
    // Each starts a little after the one before, so no two clocks agree.
    await world.advance({ ticks: 7 });
  }
  const clocks = (): Record<string, number | null | undefined> =>
    Object.fromEntries(tables.map(({ id, bots }) => [id, bots[0]?.entities().map((e) => e.get(BoardState)).find((s) => s?.board === id)?.endsAt]));
  expect(new Set(Object.values(clocks())).size).toBe(4);

  // One point of order gives its own board more time, and no other.
  const before = clocks();
  expect(await tables[1]?.bots[0]?.intent('crowd:pointOfOrder', {})).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  expect(clocks()).toEqual({ ...before, [HEDGE]: (before[HEDGE] ?? 0) + CrowdConfigSchema.parse(configOf('crowd')).pointOfOrderMs });

  // Four people go round the stands, each starting at another board.
  const walkers = guests.map((bot, i) => ({ bot, i, stop: i, visits: 0 }));
  const stopOf = (w: { i: number; stop: number }) => sideTile(tables[w.stop % 4]?.id ?? WELL, 'stands', w.i);
  const send = async (w: (typeof walkers)[number]): Promise<void> => {
    const { x, y } = stopOf(w);
    // The walk is only started here: `moveTo` would wait for the arrival, and the matches go on.
    expect(await w.bot.intent('core:moveTo', { x, y, floor: 0 }), `${w.bot.name} to ${x},${y}`).toEqual({ ok: true });
  };
  for (const w of walkers) await send(w);
  const walk = async (): Promise<void> => {
    for (const w of walkers) {
      const here = at(world, w.bot.self().id);
      const { x, y } = stopOf(w);
      if (here?.x !== x || here.y !== y) continue;
      w.visits++;
      w.stop++;
      await send(w);
    }
  };

  /** What the players of a board do as soon as it is a side's turn. */
  const act = async (table: Table): Promise<void> => {
    const { id, name, bots, moves, played, expected } = table;
    const chalk = expected.toMove === 'chalk';
    const [first, second, other] = (chalk ? [bots[0], bots[1], bots[2]] : [bots[2], bots[3], bots[0]]) as [Bot, Bot, Bot];
    const move = moves[played];
    if (move === undefined) {
      for (const bot of bots) expect(await bot.intent('board:switch', { which: 'shake', on: true })).toEqual({ ok: true });
      return;
    }
    expect(await other.intent('crowd:call', { square: move.slice(0, 2) }), `${name} ${move}`).toEqual({ ok: true });
    table.called.push(other.name);
    expect(await first.say(`${name} ${expected.toMove} ${move}`, SIDE_CHANNEL)).toEqual({ ok: true });
    expect(await offer(first, move), `${name} ${move}`).toEqual({ ok: true });
    expect(await back(second, 1), `${name} ${move}`).toEqual({ ok: true });
    // The only offer on this board is its own.
    expect(board.offers(id).map((o) => `${o.from}${o.to} ${o.by} ${o.backs}`)).toEqual([`${move} ${first.name} 2`]);
  };

  const running = (table: Table): boolean => board.phase(table.id) === 'turn' || board.phase(table.id) === 'playing';
  let together = 0;
  const end = world.tick + 20 * 120;
  while (world.tick < end && (tables.some(running) || walkers.some((w) => w.visits < 4))) {
    if (tables.every(running)) together++;
    for (const table of tables) {
      if (board.phase(table.id) === 'turn' && !table.asked) {
        expect(writePosition(readPosition(board.position(table.id) ?? '') ?? startPosition()), table.name).toBe(writePosition(table.expected));
        expect(mismatches(world, table.id), table.name).toEqual([]);
        table.asked = true;
        await act(table);
      } else if (board.phase(table.id) === 'playing' && table.asked) {
        const move = legalMoves(table.expected).find((m) => squareName(m.from) + squareName(m.to) === table.moves[table.played]);
        if (move === undefined) throw new Error(`${table.name}: no such move`);
        table.expected = applyMove(table.expected, move).position;
        table.played++;
        table.asked = false;
      } else if (board.phase(table.id) === 'finished' && !table.over) {
        // Off the squares, or the next match would gather them up.
        table.over = true;
        for (const [i, bot] of table.bots.entries()) {
          const to = sideTile(table.id, i < 2 ? 'chalk' : 'soot', 4 + i);
          expect(await bot.intent('core:moveTo', { ...to, floor: 0 }), bot.name).toEqual({ ok: true });
        }
      }
    }
    await walk();
    await world.advance({ ticks: 1 });
  }
  // All four were running for at least eight seconds.
  expect(together).toBeGreaterThan(160);
  for (const w of walkers) expect(w.visits, w.bot.name).toBeGreaterThanOrEqual(4);

  for (const { id, name, bots, moves, called } of tables) {
    const { ends, umpire } = GAMES[id];
    // Its record holds its own match, and only that.
    const { winner } = ends;
    expect(board.record(id), name).toMatchObject({
      chalk: winner === 'chalk' ? 1 : 0,
      soot: winner === 'soot' ? 1 : 0,
      draws: winner === null ? 1 : 0,
      results: [{ ...ends, moves: moves.length, players: { chalk: 2, soot: 2 } }],
    });
    for (const [i, bot] of bots.entries()) {
      // Every side line they got is their own side's, at their own board.
      const side = i < 2 ? 'chalk' : 'soot';
      const own = moves.filter((_, n) => (n % 2 === 0) === (side === 'chalk')).map((move) => `${name} ${side} ${move}`);
      expect(sideLines(bot), bot.name).toEqual(own);
      // Their calls came true at their own board, and nobody else's news reached them.
      const news = bot.events().filter((e) => e.name === 'crowd:calledIt').map((e) => (e.data as { board: string }).board);
      expect(news, bot.name).toEqual(called.filter((n) => n === bot.name).map(() => id));
      const speakers = bot.events().filter((e) => e.name === UmpireSays.name).map((e) => UmpireSays.schema.parse(e.data));
      expect(new Set(speakers.map((s) => `${s.board} ${s.speaker}`)), bot.name).toEqual(new Set([`${id} ${linesOf(umpire).speaker}`]));
    }
  }
  expect(Object.keys(UMPIRES)).toHaveLength(tables.length);
  for (const { bot } of walkers) {
    expect(sideLines(bot)).toEqual([]);
    expect(board.seatedAt(bot.self().id)).toBeUndefined();
  }
});

scenario('R40, R30: someone taken on one board can walk to another, and has no part in it until their own match ends', async (t) => {
  const world = await boardGame(t, { boards: { [WELL]: { clockMs: 600_000 }, [HEDGE]: { minimum: 1, clockMs: 600_000 } } });
  const board = world.server.modules.use('board');
  const { ann, ben, sid } = await seated(world, { ann: 'e1', ben: 'e4', sid: 'd5' }, '4k3/8/8/3p4/4P3/8/8/4K3 b');
  await world.advance(FLOOR);
  await playMove(world, sid, 'd5e4');
  expect(onBench('chalk', at(world, ben.self().id))).toBe(true);
  /** Ben walks, by the same path anyone would take. */
  const walk = async (to: { x: number; y: number }): Promise<void> => {
    expect(await ben.moveTo(to.x, to.y)).toEqual({ ok: true });
    expect(at(world, ben.self().id)).toEqual(to);
  };

  // No seat: Ben stands on a starting square of the Hedge Dispute, and does not count.
  const [bea, cal] = await world.bots('bea', 'cal');
  await place(world, { cal: 'e7' }, HEDGE);
  await walk(tileOf('a2', HEDGE));
  await world.advance({ seconds: 2 });
  expect(board.phase(HEDGE)).toBe('gathering');
  await place(world, { bea: 'e2' }, HEDGE);
  await world.advance({ ms: RULES.countdownMs + 1000 });
  expect(board.phase(HEDGE)).toBe('turn');
  expect(board.seated(HEDGE).map((s) => s.name).sort()).toEqual(['bea', 'cal']);
  expect(board.seatedAt(ben.self().id)).toBe(WELL);
  expect(mismatches(world, HEDGE)).toEqual([]);

  // No offer and no back.
  expect(await offer(ben, 'e2e4')).toMatchObject({ ok: false });
  expect(await offer(bea, 'd2d4')).toEqual({ ok: true });
  expect(await back(ben, 1)).toMatchObject({ ok: false });
  expect(board.offers(HEDGE).map((o) => `${o.from}${o.to} ${o.backs}`)).toEqual(['d2d4 1']);
  expect(board.offers(WELL)).toEqual([]);

  // No step-in, on the bench where a stranger could.
  await walk(sideTile(HEDGE, 'chalk', 0));
  const stepIn = () => ben.intent('board:stepIn', { square: 'a1' });
  expect(await stepIn()).toMatchObject({ ok: false });
  expect(board.seatedAt(ben.self().id)).toBe(WELL);

  // Side by side, Ben and Bea hear only their own matches.
  expect(await ben.say('still with the Well', SIDE_CHANNEL)).toEqual({ ok: true });
  expect(await bea.say('hold the hedge', SIDE_CHANNEL)).toEqual({ ok: true });
  await world.advance({ ticks: 1 });
  for (const bot of [ann, ben]) expect(sideLines(bot)).toEqual(['still with the Well']);
  expect(sideLines(bea)).toEqual(['hold the hedge']);
  for (const bot of [sid, cal]) expect(sideLines(bot)).toEqual([]);

  // The Well Dispute ends, and now Ben may join.
  expect(await sid.intent('board:switch', { which: 'flag', on: true })).toEqual({ ok: true });
  expect(board.phase(WELL)).toBe('finished');
  expect(await stepIn()).toEqual({ ok: true });
  expect(board.seatedAt(ben.self().id)).toBe(HEDGE);
  await world.advance({ ticks: 2 });
  expect(at(world, ben.self().id)).toEqual(tileOf('a1', HEDGE));
});

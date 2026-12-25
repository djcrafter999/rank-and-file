import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { boardGame, BRIDGE, GOOSE, HEDGE, mismatches, place, RULES, run, sideTile, WELL } from '../modules/board/testing.ts';
import { legalMoves, readPosition, squareName, startPosition } from '../modules/chess/rules.ts';
import { back as backLong, choose, gather, offer as offerLong, wrongStatues } from '../modules/longgame/testing.ts';

/** The budget of docs/engine-notes.md (Performance budget). */
const BUDGET = { tickMs: 25, memoryMb: 400 };

setFlagsFromString('--expose-gc');
const collect = runInNewContext('gc') as () => void;
/** What is in use after a collection, in MB. The bots and the test itself are in it too, so the server's own share is smaller. */
function inUse(): number {
  collect();
  const { heapUsed, external } = process.memoryUsage();
  return (heapUsed + external) / 1024 / 1024;
}
const TICKS = 10 * 60 * 20;
const HECKLES = ['push', 'hold', 'not_me', 'take_it', 'mind_out', 'shame', 'huzzah', 'whose_idea'];

/** The seated players of each board: 32 on the big ones and 12 on the small ones, half of them on each side. */
const BOARDS = [
  { id: WELL, name: 'well', def: RULES.well, seats: 32 },
  { id: HEDGE, name: 'hedge', def: RULES.hedge, seats: 32 },
  { id: GOOSE, name: 'goose', def: RULES.goose, seats: 12 },
  { id: BRIDGE, name: 'bridge', def: RULES.bridge, seats: 12 },
];

scenario(
  'M7: a full green of 100 plays for ten minutes inside the budget, and every board matches its position',
  async (t) => {
    const world = await boardGame(t);
    const board = world.server.modules.use('board');
    const rng = seeded(7);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)] as T;

    const tables: { id: string; short: string; bots: Bot[]; places: Record<string, string>; turn: string; began: number; matches: number }[] = [];
    for (const { id, name, def, seats } of BOARDS) {
      const start = startPosition(def.variant);
      const squares = (side: string): string[] => [...start.squares.entries()].filter(([, p]) => p?.side === side).map(([s]) => squareName(s)).slice(0, seats / 2);
      const places = Object.fromEntries([...squares('chalk'), ...squares('soot')].map((square) => [`${name}_${square}`, square]));
      const bots: Bot[] = [];
      // A short memory: a bot keeps what it was sent, and that is not the server's to pay for.
      for (const who of Object.keys(places)) bots.push(await world.bot(who, { history: 50 }));
      tables.push({ id, short: id.split(':')[1] ?? id, bots, places, turn: '', began: 0, matches: 0 });
    }
    const crowd: Bot[] = [];
    for (let i = 0; i < 12; i++) crowd.push(await world.bot(`crowd_${i}`, { history: 50 }));
    expect(tables.flatMap((table) => table.bots).length + crowd.length).toBe(100);

    // Four of the crowd are villagers and stay at the Long Game; the others go round the stands.
    const villagers = crowd.slice(0, 4);
    const walkers = crowd.slice(4);
    await gather(world, ...villagers.map((b) => b.name));
    for (const [i, bot] of villagers.entries()) expect(await choose(bot, i % 2 === 0 ? 'upper_cross' : 'nether_cross')).toEqual({ ok: true });
    for (const [i, bot] of walkers.entries()) {
      const { x, y } = sideTile(tables[i % 4]?.id ?? WELL, 'stands', i);
      run(world, `teleport ${bot.name} ${x} ${y}`);
    }
    const begin = async (table: (typeof tables)[number]): Promise<void> => {
      await place(world, table.places, table.id);
      run(world, `board:start ${table.short}`);
      table.matches++;
    };
    for (const table of tables) await begin(table);
    await world.advance({ ticks: 2 });
    for (const { id, bots } of tables) expect(board.seated(id)).toHaveLength(bots.length);

    const refused = new Map<string, number>();
    const sent = { count: 0 };
    /** Sends without waiting for the answer, as a client does, and counts what is refused. */
    const ask = (bot: Bot, name: string, data: unknown): void => {
      sent.count++;
      void bot.intent(name, data).then((a) => {
        if (!a.ok) refused.set(`${name} ${a.code}`, (refused.get(`${name} ${a.code}`) ?? 0) + 1);
      });
    };

    const times: number[] = [];
    const { server } = world;
    const original = server.tick.bind(server);
    server.tick = () => {
      const from = performance.now();
      const result = original();
      times.push(performance.now() - from);
      return result;
    };
    let memory = 0;
    const acted = new Map<Bot, number>();
    const end = world.tick + TICKS;
    let moves = 0;
    while (world.tick < end) {
      const now = world.tick;
      for (const table of tables) {
        const phase = board.phase(table.id);
        if (phase === 'gathering' || phase === 'countdown') {
          await begin(table);
          continue;
        }
        if (phase !== 'turn') continue;
        const position = board.position(table.id) ?? '';
        if (position !== table.turn) {
          table.turn = position;
          table.began = now;
          moves++;
        }
        const p = readPosition(position);
        const since = now - table.began;
        // Everyone acts once in the first four seconds of a turn, and most think again later.
        if (p === null || since % 2 !== 0) continue;
        const size = table.bots.length / 2;
        const [movers, others] = p.toMove === 'chalk' ? [table.bots.slice(0, size), table.bots.slice(size)] : [table.bots.slice(size), table.bots.slice(0, size)];
        const i = (since / 2) % 40;
        const mover = movers[i];
        const other = others[i];
        if (since < 80) {
          const legal = legalMoves(p);
          if (legal.length === 1) continue;
          if (mover !== undefined) {
            const offers = board.offers(table.id);
            if (i < 5) {
              const m = pick(legal);
              ask(mover, 'board:offer', { from: squareName(m.from), to: squareName(m.to), ...(m.promotion && { promotion: m.promotion }) });
            } else if (offers.length > 0) ask(mover, 'board:back', { offer: pick(offers).number });
          }
          if (other !== undefined) ask(other, 'crowd:call', { square: squareName(pick(legal).from) });
          if (i === 6 && mover !== undefined) ask(mover, 'chat:say', { channel: 'crowd:side', text: 'This one, surely.' });
        } else if (since < 240 && mover !== undefined && board.offers(table.id).length > 0) ask(mover, 'board:back', { offer: 1 });
      }
      for (const [i, bot] of crowd.entries()) {
        if (now - (acted.get(bot) ?? -i * 7) < 70) continue;
        acted.set(bot, now);
        ask(bot, 'crowd:heckle', { heckle: `rank-and-file:heckle_${pick(HECKLES)}` });
        if (i >= 4 && now % 3 === 0) ask(bot, 'core:moveTo', { ...sideTile(pick(tables).id, 'stands', Math.floor(rng() * 20)), floor: 0 });
      }
      // The Long Game: a voice now and then, and a move played each minute instead of each half hour.
      if (now % 200 === 0) {
        const long = readPosition(world.server.modules.use('longgame').position());
        const voter = villagers[long?.toMove === 'soot' ? 1 : 0];
        const m = long === null ? undefined : pick(legalMoves(long));
        if (voter !== undefined && m !== undefined) void offerLong(voter, squareName(m.from) + squareName(m.to), m.promotion);
        const second = villagers[long?.toMove === 'soot' ? 3 : 2];
        if (second !== undefined) void backLong(second, 1);
      }
      if (now % 1200 === 0) run(world, 'longgame:advance');
      if (now % 1200 === 0) memory = Math.max(memory, inUse());
      await world.advance({ ticks: 1 });
    }

    // Let the last moves land, and then compare.
    const wrong = async (): Promise<string[]> => {
      await world.advance({ ticks: 2 });
      return [...tables.filter(({ id }) => ['turn', 'playing'].includes(board.phase(id) ?? '')).flatMap(({ id }) => mismatches(world, id).map((m) => `${id} ${m}`)), ...wrongStatues(world)];
    };
    expect(await wrong()).toEqual([]);
    for (const bot of [...tables.flatMap((table) => table.bots), ...crowd]) expect(bot.closedReason, bot.name).toBeNull();

    times.sort((a, b) => a - b);
    const at = (share: number): string => (times[Math.floor((times.length - 1) * share)] ?? 0).toFixed(1);
    console.log(
      `Full green: ${times.length} ticks, ${moves} turns in ${tables.reduce((n, x) => n + x.matches, 0)} matches, ${sent.count} intents; ` +
        `median ${at(0.5)} ms, p99 ${at(0.99)} ms, longest ${at(1)} ms; at most ${memory.toFixed(0)} MB in use. Refused: ${JSON.stringify(Object.fromEntries(refused))}`,
    );
    expect(Number(at(0.99))).toBeLessThan(BUDGET.tickMs);
    expect(memory).toBeLessThan(BUDGET.memoryMb);
  },
  600_000,
);

/** Numbers from 0 to 1 by a seed, so each run asks the same. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

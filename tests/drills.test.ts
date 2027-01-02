import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Bot } from '@flagstone-engine/bots';
import { SqliteStorage } from '@flagstone-engine/server';
import { PlayerControlled } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { Seat } from '../modules/board/shared.ts';
import { at, back, boardGame, greenOf, mismatches, offer, onBench, place, playMove, RULES, run, seated, tileOf, WELL } from '../modules/board/testing.ts';
import { honourFlag } from '../modules/crowd/shared.ts';
import { offer as offerLong, restartOn, villagers, wrongStatues } from '../modules/longgame/testing.ts';

/** The awkward moments: lines that drop and servers that stop where it hurts. */

/** Within the 10 seconds a dropped character stays in the world, and past them. */
const WITHIN = { seconds: 5 };
const GONE = { seconds: 11 };
const board = (world: TestWorld) => world.server.modules.use('board');
const seatOf = (world: TestWorld, bot: Bot) => board(world).seat(bot.self().id);

/** Everything on the Well is where its position says, and only a seated piece is kept from walking. */
async function allIsWell(world: TestWorld, ...here: readonly Bot[]): Promise<void> {
  if (['turn', 'playing'].includes(board(world).phase(WELL) ?? '')) expect(mismatches(world)).toEqual([]);
  // A seat the client is shown is a seat the board knows of.
  const { entities } = greenOf(world);
  for (const id of entities.with(PlayerControlled)) expect(entities.get(id, Seat)?.board ?? undefined).toBe(board(world).seatedAt(id));
  for (const bot of here) {
    const piece = seatOf(world, bot)?.square != null;
    const step = await bot.step('north');
    expect(!step.ok && step.code === 'seated', `${bot.name} is held`).toBe(piece);
  }
}

scenario('R14, R27: a mover whose line drops while they are carried is carried all the same, and keeps the piece if they are back in time', async (t) => {
  for (const wait of [WITHIN, GONE]) {
    const world = await boardGame(t);
    const { ann, bea, sid } = await seated(world, { ann: 'e2', bea: 'd2', sid: 'e7' });
    await offer(ann, 'e2e4');
    await back(bea, 1);
    while (board(world).phase(WELL) === 'turn') await world.advance({ ticks: 1 });
    const id = ann.self().id;
    ann.close();
    await world.advance({ ticks: 1 });
    expect(board(world).phase(WELL)).toBe('playing');
    expect(at(world, id)).toEqual(tileOf('e4'));
    await allIsWell(world);
    await world.advance(wait);
    await allIsWell(world);
    const again = await world.bot('ann');
    await world.advance({ ticks: 2 });
    // Back in time they are the pawn on e4 still. Later it is a statue, and they are on the bench.
    expect(seatOf(world, again)?.square).toBe(wait === WITHIN ? 'e4' : null);
    await allIsWell(world, again, bea, sid);
  }
});

scenario('R24, R27: a player taken while their line is down goes to the bench, and is there whenever they come back', async (t) => {
  for (const wait of [WITHIN, GONE]) {
    const world = await boardGame(t);
    const { ann, cal, sid } = await seated(world, { ann: 'e4', cal: 'd5', sid: 'e8' }, 'r3k3/pp6/8/3p4/4P3/8/PP6/R3K3 w');
    const id = cal.self().id;
    cal.close();
    await playMove(world, ann, 'e4d5');
    expect(onBench('soot', at(world, id))).toBe(true);
    await allIsWell(world);
    await world.advance(wait);
    await allIsWell(world);
    const again = await world.bot('cal');
    await world.advance({ ticks: 2 });
    expect(seatOf(world, again)).toMatchObject({ side: 'soot', square: null });
    expect(onBench('soot', at(world, again.self().id))).toBe(true);
    await allIsWell(world, again, ann, sid);
  }
});

scenario('R27, R28: a whole side that is back in time keeps its pieces and its match', async (t) => {
  const world = await boardGame(t);
  const { ann, sid, tom } = await seated(world, { ann: 'e2', sid: 'e7', tom: 'd8' });
  sid.close();
  tom.close();
  // Their turn starts while nobody of theirs is on the line.
  await playMove(world, ann, 'e2e4');
  expect(board(world).phase(WELL)).toBe('turn');
  await world.advance(WITHIN);
  const [sid2, tom2] = await world.bots('sid', 'tom');
  await world.advance({ ticks: 2 });
  expect([sid2, tom2].map((b) => seatOf(world, b as Bot)?.square)).toEqual(['e7', 'd8']);
  await allIsWell(world, ann, sid2 as Bot, tom2 as Bot);
  await offer(sid2 as Bot, 'e7e5');
  await back(tom2 as Bot, 1);
  while (board(world).phase(WELL) === 'turn') await world.advance({ ticks: 1 });
  expect(board(world).position(WELL)).toContain('/4p3/4P3/');
  await allIsWell(world);
});

scenario('R2, R37: a restart in the countdown leaves a Gathering board, and everyone free on it', async (t) => {
  const world = await boardGame(t);
  const places = { ann: 'e2', bea: 'd2', sid: 'e7', tom: 'd7' };
  await world.bots(...Object.keys(places));
  await place(world, places);
  await world.advance({ ms: RULES.countdownMs / 2 });
  expect(board(world).phase(WELL)).toBe('countdown');
  world.restart();
  await world.advance({ ticks: 10 });
  expect(board(world).phase(WELL)).toBe('gathering');
  expect(board(world).seated(WELL)).toEqual([]);
  // They come back where they stood, which counts as standing there: a new countdown, from its start.
  const bots = await world.bots(...Object.keys(places));
  await world.advance({ ticks: 6 });
  expect(board(world).phase(WELL)).toBe('countdown');
  await allIsWell(world, ...bots);
  await world.advance({ ticks: 6 });
  expect(board(world).phase(WELL)).toBe('gathering');
});

scenario('R35, R37: after a crash the honours and the board record agree, and both are there once a save was made', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'rank-and-file-'));
  try {
    const world = await boardGame(t);
    const { ann, sid } = await seated(world, { ann: 'e2', sid: 'e7' });
    run(world, 'save');
    await sid.intent('board:switch', { which: 'flag', on: true });
    await world.advance({ ticks: 1 });
    expect(board(world).record(WELL)).toMatchObject({ chalk: 1 });
    /** What a server finds that starts on the database as a crash now would leave it. */
    const afterCrash = async (name: string) => {
      const copy = join(folder, name);
      await world.storage.backup(copy);
      const next = await boardGame(t, { storage: new SqliteStorage({ path: copy }) });
      const again = await next.bot('ann');
      const honours = next.server.modules.use('flags').all(again.self().id as never, 'rank-and-file:');
      return { won: honours[honourFlag('games_won')] ?? 0, record: board(next).record(WELL)?.chalk };
    };
    expect(await afterCrash('early.db')).toEqual({ won: 0, record: 0 });
    // The engine saves by itself within 10 seconds.
    await world.advance({ seconds: 11 });
    expect(await afterCrash('late.db')).toEqual({ won: 1, record: 1 });
    ann.close();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

scenario('R38: a server that stops between two writes of the Long Game comes back to its last whole save', async (t) => {
  /** Plays a mate, stops the server for good after some writes of the save that follows, and starts it again. */
  const stopAfter = async (writes: number) => {
    const world = await boardGame(t);
    // Someone who is away has backed for Soot, so a win is owed as well.
    restartOn(world, { moves: ['f2f3', 'e7e5', 'g2g4'], backers: { chalk: [], soot: ['999'] } });
    const { ned } = await villagers(world, { ned: 'nether_cross' });
    await offerLong(ned, 'd8h4');
    while (world.tick % 20 !== 5) await world.advance({ ticks: 1 });
    const { storage } = world;
    const [set, remove] = [storage.kvSet.bind(storage), storage.kvDelete.bind(storage)];
    let left = Number.POSITIVE_INFINITY;
    let seen = 0;
    const count = (module: string, write: () => void): void => {
      if (module === 'longgame') seen++;
      if (module !== 'longgame' || left-- > 0) write();
    };
    storage.kvSet = (module, key, value) => count(module, () => set(module, key, value));
    storage.kvDelete = (module, key) => count(module, () => remove(module, key));
    world.command('longgame:advance');
    left = writes;
    seen = 0;
    await world.advance({ ticks: 20 });
    const inOneSave = seen;
    // Nothing more is written, not even by the stop itself.
    left = 0;
    const { server } = world;
    const close = server.close.bind(server);
    server.close = (...reason) => {
      close(...reason);
      left = Number.POSITIVE_INFINITY;
    };
    world.restart();
    await world.advance({ ticks: 1 });
    const game = world.server.modules.use('longgame');
    expect(wrongStatues(world), `after ${writes} writes`).toEqual([]);
    const owed = JSON.stringify(storage.kvGet('longgame', 'owed') ?? {});
    return { inOneSave, over: game.result() !== null, games: game.chronicle().games.length, soot: game.chronicle().soot, owed: owed.includes('"wins":1'), offers: game.offers().length };
  };
  const { inOneSave } = await stopAfter(Number.POSITIVE_INFINITY);
  expect(inOneSave).toBeGreaterThan(1);
  for (let writes = 0; writes <= inOneSave; writes++) {
    const { inOneSave: _, ...found } = await stopAfter(writes);
    // Before the first write lands the game goes on with its offer; from then on it is over and in the chronicle once.
    expect(found, `after ${writes} writes`).toEqual(
      writes === 0 ? { over: false, games: 0, soot: 0, owed: false, offers: 1 } : { over: true, games: 1, soot: 1, owed: true, offers: 0 },
    );
  }
}, 60_000);

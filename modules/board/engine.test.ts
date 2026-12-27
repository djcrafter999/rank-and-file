import { fileURLToPath } from 'node:url';
import { type EntityId, resolveGid } from '@flagstone-engine/schema';
import { Blocker, Name, OK, Position, reject, Sprite, Unsaved } from '@flagstone-engine/sim';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';

/**
 * The engine behaviours the game stands on (docs/engine-notes.md, "Proved
 * on the engine"). Nothing here tests the game: if one of these fails after
 * an engine upgrade, the engine changed under us.
 */

const game = fileURLToPath(new URL('../..', import.meta.url));
const MAP = 'rank-and-file:midsummer_cross';

function green(world: TestWorld) {
  const instance = world.instance(MAP);
  if (instance === undefined) throw new Error('the green is not running');
  return instance;
}

/** A statue as the board module will make one: a plain entity that blocks and is not saved. */
function statue(world: TestWorld, x: number, y: number, options = { saved: false }): EntityId {
  const { entities } = green(world);
  const id = entities.create();
  entities.set(id, Position, { x, y, floor: 0, facing: 'south' });
  entities.set(id, Sprite, { spriteId: 'rank-and-file:statue_chalk', animation: 'pawn' });
  entities.set(id, Name, { name: 'Pawn' });
  entities.set(id, Blocker, { movement: true, sight: false });
  if (!options.saved) entities.set(id, Unsaved, {});
  return id;
}

/** Runs `job` once inside the next tick, as a module's system would. */
function duringNextTick(world: TestWorld, job: () => void): void {
  let done = false;
  world.server.world.registerSystem({
    id: `test:job${world.tick}`,
    run() {
      if (done) return;
      done = true;
      job();
    },
  });
}

scenario('engine: a plain spawned entity blocks its tile and is not saved with the map', async (t) => {
  const world = await t.startGame(game);
  // Save entities on this map for the test, so only the Unsaved mark can keep the statue out.
  const map = world.project.maps.get(MAP as never);
  if (map === undefined) throw new Error('no map');
  map.meta.persistence.entities = true;
  try {
    world.restart();
    const marked = statue(world, 56, 60);
    statue(world, 57, 60, { saved: true });
    const alice = await world.bot('alice');
    world.command('teleport alice 56 61');
    await world.advance({ ticks: 2 });
    expect(await alice.step('north')).toEqual({ ok: false, code: 'occupied' });
    expect(green(world).entities.exists(marked)).toBe(true);
    world.restart();
    const at = (x: number) =>
      green(world)
        .index.at(x, 60, 0)
        .map((id) => green(world).entities.get(id, Name)?.name);
    expect(at(56)).toEqual([]);
    expect(at(57)).toEqual(['Pawn']); // the control: without the mark it is saved
  } finally {
    map.meta.persistence.entities = false;
  }
});

scenario('engine: in one tick, a tile is emptied and another entity lands exactly on it', async (t) => {
  const world = await t.startGame(game);
  const [bob, carol] = await world.bots('bob', 'carol');
  if (bob === undefined || carol === undefined) throw new Error('no bots');
  const { entities } = green(world);
  const at = (id: EntityId) => {
    const p = entities.get(id, Position);
    return p && [p.x, p.y];
  };
  const to = (x: number, y: number) => ({ map: MAP as never, x, y, floor: 0 });

  // A statue is destroyed, and a player lands on its square.
  const taken = statue(world, 24, 20);
  const b = bob.self().id as EntityId;
  duringNextTick(world, () => {
    entities.destroy(taken);
    green(world).requestTransfer(b, to(24, 20));
  });
  await world.advance({ ticks: 1 });
  expect(at(b)).toEqual([24, 20]);

  // A player is carried off, and a statue lands on their square: the transfers run in the order asked for.
  const mover = statue(world, 24, 22);
  duringNextTick(world, () => {
    green(world).requestTransfer(b, to(32, 20));
    green(world).requestTransfer(mover, to(24, 20));
  });
  await world.advance({ ticks: 1 });
  expect(at(b)).toEqual([32, 20]);
  expect(at(mover)).toEqual([24, 20]);
  await world.advance({ ticks: 2 });
  expect(bob.self()).toMatchObject({ x: 32, y: 20 });

  // Asked for the other way round, the mover is pushed aside: the order matters.
  const c = carol.self().id as EntityId;
  duringNextTick(world, () => {
    green(world).requestTransfer(c, to(24, 20));
    green(world).requestTransfer(mover, to(24, 22));
  });
  await world.advance({ ticks: 1 });
  expect(at(mover)).toEqual([24, 22]);
  expect(at(c)).not.toEqual([24, 20]);
});

scenario('engine: a position written in one tick lands exactly there, and its player is not sent the map again', async (t) => {
  const world = await t.startGame(game);
  const bob = await world.bot('bob');
  const { entities } = green(world);
  const b = bob.self().id as EntityId;
  const maps = () => bob.received.filter((m) => m.t === 'enter').length;
  const before = maps();
  const taken = statue(world, 24, 20);
  duringNextTick(world, () => {
    entities.destroy(taken);
    const position = entities.get(b, Position);
    if (position !== undefined) entities.set(b, Position, { ...position, x: 24, y: 20 });
  });
  await world.advance({ ticks: 2 });
  expect(bob.self()).toMatchObject({ x: 24, y: 20 });
  expect(green(world).isOccupied(24, 20, 0)).toBe(true);
  expect(maps()).toBe(before);
  // The control: a transfer sends it.
  green(world).requestTransfer(b, { map: MAP as never, x: 24, y: 22, floor: 0 });
  await world.advance({ ticks: 2 });
  expect(bob.self()).toMatchObject({ x: 24, y: 22 });
  expect(maps()).toBe(before + 1);
});

scenario('engine: a gate turned to rope stops a walker, and clearing it lets them through', async (t) => {
  const world = await t.startGame(game);
  const instance = green(world);
  const alice = await world.bot('alice');
  world.command('teleport alice 24 26');
  await world.advance({ ticks: 2 });
  const rope = instance.tileAt(20, 16, 0, 'ground');
  expect(resolveGid(world.project, instance.map.meta.tilesets, rope)?.tileset.tiles['6']?.tags).toContain('rope');
  const gates = [
    [24, 16],
    [25, 16],
    [24, 25],
    [25, 25],
  ] as const;
  duringNextTick(world, () => {
    for (const [x, y] of gates) instance.setTile(x, y, 0, 'ground', rope);
  });
  await world.advance({ ticks: 1 });
  expect(await alice.step('north')).toEqual({ ok: false, code: 'blocked' });
  expect(await alice.intent('core:moveTo', { x: 24, y: 24, floor: 0 })).toEqual({ ok: false, code: 'no_path' });
  for (const [x, y] of gates) instance.clearTile(x, y, 0, 'ground');
  expect(await alice.step('north')).toEqual({ ok: true });
  expect(await alice.step('north')).toEqual({ ok: true });
  expect(alice.self()).toMatchObject({ x: 24, y: 24 });
});

scenario('engine: a guard refuses one entity its walking intents by name, and chat still works', async (t) => {
  const world = await t.startGame(game);
  const [alice, bob] = await world.bots('alice', 'bob');
  if (alice === undefined || bob === undefined) throw new Error('no bots');
  const held = alice.self().id;
  const walking = new Set(['core:step', 'core:moveTo']);
  world.server.world.intents.guard((_instance, intent) =>
    intent.entity === held && walking.has(intent.name) ? reject('seated') : undefined,
  );
  const { x, y } = alice.self();
  expect(await alice.step('north')).toEqual({ ok: false, code: 'seated' });
  expect(await alice.intent('core:moveTo', { x: 56, y: 60, floor: 0 })).toEqual({ ok: false, code: 'seated' });
  expect(await alice.say('I am a pawn')).toEqual(OK);
  await world.advance({ ticks: 10 });
  expect(alice.self()).toMatchObject({ x, y });
  expect(bob.heard().map((l) => l.text)).toEqual(['I am a pawn']);
  expect(await bob.step('north')).toEqual({ ok: true });
});

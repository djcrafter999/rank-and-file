import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteStorage } from '@flagstone-engine/server';
import { scenario, type TestWorld } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { Signpost } from '../modules/board/shared.ts';
import { boardGame, offer, PLAYED, FLOOR, run, seated } from '../modules/board/testing.ts';
import { offer as offerLong, villagers } from '../modules/longgame/testing.ts';

/** What a backup is for: board records, the Long Game, and each player's honours. */
async function kept(world: TestWorld, looker: string) {
  const bot = await world.bot(looker);
  run(world, `teleport ${looker} 24 27`);
  await world.advance({ ticks: 5 });
  const long = world.server.modules.use('longgame');
  return {
    records: bot.entities().flatMap((e) => e.get(Signpost) ?? []),
    long: { position: long.position(), offers: long.offers() },
    honours: world.server.modules.use('flags').all(bot.self().id as never, 'rank-and-file:'),
  };
}

scenario('R35, R37, R38: a database put back from a backup has the honours, the board records and the Long Game', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'rank-and-file-'));
  try {
    const world = await boardGame(t);
    // A match won on the Well Dispute, and a move and an offer in the Long Game.
    const { ann } = await seated(world, { ann: 'h5', sid: 'e8' }, 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq');
    await offer(ann, 'h5f7');
    await world.advance(FLOOR);
    await world.advance(PLAYED);
    const { una, ned } = await villagers(world, { una: 'upper_cross', ned: 'nether_cross' });
    await offerLong(una, 'e2e4');
    run(world, 'longgame:advance');
    await offerLong(ned, 'e7e5');
    await world.advance({ seconds: 2 });
    const before = await kept(world, 'ann');
    expect(before.records).toMatchObject([{ record: { chalk: 1 } }]);
    expect(Object.keys(before.honours).length).toBeGreaterThan(1);
    expect(before.long).toMatchObject({ position: expect.stringContaining('/4P3/'), offers: [{ from: 'e7', to: 'e5' }] });
    run(world, 'save');
    const copy = join(folder, 'copy.db');
    await world.storage.backup(copy);

    // Played on after the copy, which the copy knows nothing of.
    run(world, 'longgame:advance');
    const restored = await boardGame(t, { storage: new SqliteStorage({ path: copy }) });
    expect(await kept(restored, 'ann')).toEqual(before);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

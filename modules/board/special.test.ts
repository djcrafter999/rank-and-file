import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { at, back, boardGame, mismatches, offer, seated, tileOf, WELL } from './testing.ts';

const CASTLES = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq';

const CASES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'a player king and a statue rook': { ann: 'e1' },
  'a statue king and a player rook': { ann: 'h1' },
  'two players': { ann: 'e1', bea: 'h1' },
  'two statues': { ann: 'a1' },
};

for (const [who, seats] of Object.entries(CASES))
  scenario(`R17, R14: castling carries the king and then the rook: ${who}`, async (t) => {
    const world = await boardGame(t);
    const board = world.server.modules.use('board');
    const { ann, bea } = await seated(world, seats, CASTLES);
    if (ann === undefined) throw new Error('no Ann');
    const [king, rook] = [board.pieceOn(WELL, 'e1'), board.pieceOn(WELL, 'h1')];
    await world.advance({ seconds: 3 });
    expect(await offer(ann, 'e1g1')).toEqual({ ok: true });
    if (bea !== undefined) await back(bea, 1);
    await world.advance({ ticks: 1 });
    expect(at(world, king ?? 0)).toEqual(tileOf('g1'));
    expect(at(world, rook ?? 0)).toEqual(tileOf('f1'));
    expect(board.pieceOn(WELL, 'g1')).toBe(king);
    expect(board.pieceOn(WELL, 'f1')).toBe(rook);
    expect(board.position(WELL)).toBe('r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1');
    expect(mismatches(world)).toEqual([]);
    // Each player is held on the new square.
    for (const bot of [ann, bea]) if (bot !== undefined) expect(await bot.step('north')).toEqual({ ok: false, code: 'seated' });
  });

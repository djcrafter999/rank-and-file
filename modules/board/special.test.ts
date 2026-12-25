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

for (const [who, seats] of Object.entries({
  'a taken player': { ann: 'e5', cal: 'd7', sid: 'e8' },
  'a taken statue': { ann: 'e5', cal: 'e8', sid: 'h7' },
}))
  scenario(`R18: en passant takes the pawn that was passed: ${who}`, async (t) => {
    const world = await boardGame(t);
    const board = world.server.modules.use('board');
    const { ann, cal, sid } = await seated(world, seats, '4k3/3p3p/8/4P3/8/8/8/4K3 b');
    await world.advance({ seconds: 3 });
    await offer(cal, 'd7d5');
    await back(sid, 1);
    await world.advance({ ticks: 31 });
    const [passed, taker] = [board.pieceOn(WELL, 'd5'), board.pieceOn(WELL, 'e5')];
    expect(passed).toBeDefined();
    await world.advance({ seconds: 3 });
    expect(await offer(ann, 'e5d6')).toEqual({ ok: true });
    await world.advance({ ticks: 1 });
    expect(at(world, passed ?? 0)).not.toEqual(tileOf('d5'));
    expect(board.pieceOn(WELL, 'd5')).toBeUndefined();
    expect(taker).toBe(ann.self().id);
    expect(at(world, taker ?? 0)).toEqual(tileOf('d6'));
    expect(ann.events().filter((e) => e.name === 'board:movePlayed').at(-1)?.data).toMatchObject({ to: 'd6', taken: 'pawn' });
    expect(mismatches(world)).toEqual([]);
  });

scenario('R19: a queen and a knight are two offers with separate backs, and no choice is a queen', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, bea, cat } = await seated(world, { ann: 'd7', bea: 'g1', cat: 'g2' }, '6k1/3P1ppp/8/8/8/8/5PPP/6K1 w');
  expect(await offer(ann, 'd7d8', 'knight')).toEqual({ ok: true });
  expect(await offer(bea, 'd7d8')).toEqual({ ok: true });
  expect(await offer(cat, 'd7d8', 'queen')).toEqual({ ok: true }); // a back
  expect(await offer(cat, 'd7d8', 'king')).toEqual({ ok: false, code: 'invalid_data' });
  expect(board.offers(WELL)).toMatchObject([
    { number: 1, promotion: 'knight', backs: 1, weight: 2 },
    { number: 2, promotion: 'queen', backs: 2, weight: 2 },
  ]);
});

scenario("R19: the pawn's player becomes the new piece, with its moves", async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const { ann, sid } = await seated(world, { ann: 'd7', sid: 'g8' }, '6k1/3P1ppp/8/8/8/8/5PPP/6K1 w');
  await world.advance({ seconds: 3 });
  await offer(ann, 'd7d8', 'knight');
  await world.advance({ ticks: 31 });
  expect(board.position(WELL)?.split(' ')[0]).toBe('3N2k1/5ppp/8/8/8/8/5PPP/6K1');
  expect(board.pieceOn(WELL, 'd8')).toBe(ann.self().id);
  expect(at(world, ann.self().id)).toEqual(tileOf('d8'));
  expect(ann.events().find((e) => e.name === 'board:movePlayed')?.data).toMatchObject({ piece: 'pawn', promotion: 'knight' });
  await world.advance({ seconds: 3 });
  await offer(sid, 'h7h6');
  await world.advance({ ticks: 31 });
  expect(await offer(ann, 'd8d7')).toEqual({ ok: false, code: 'cannot_go_there' });
  expect(await offer(ann, 'd8c6')).toEqual({ ok: true });
  expect(board.offers(WELL)[0]?.weight).toBe(2);
});

scenario('R19: a statue pawn becomes a statue of the new kind', async (t) => {
  const world = await boardGame(t);
  const { ann } = await seated(world, { ann: 'g1', sid: 'g8' }, '6k1/3P1ppp/8/8/8/8/5PPP/6K1 w');
  await world.advance({ seconds: 3 });
  await offer(ann, 'd7d8', 'bishop');
  await world.advance({ ticks: 1 });
  expect(world.server.modules.use('board').position(WELL)).toContain('3B2k1/');
  expect(mismatches(world)).toEqual([]);
});

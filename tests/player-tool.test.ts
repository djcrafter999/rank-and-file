import { readFileSync } from 'node:fs';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { boardGame, GOOSE, place, run } from '../modules/board/testing.ts';
import { PlayerView } from '../tools/player-view.ts';

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(`../content/${path}`, import.meta.url), 'utf8'));
/** The part of `/game/content.json` that the tool reads. */
const CONTENT = {
  tickRate: 20,
  content: { boards: { [GOOSE]: read('boards/goose_dispute.json') }, heckles: { 'rank-and-file:heckle_push': read('heckles/heckle_push.json') } },
};

scenario('the player tool wakes a player for what is theirs, and keeps the other side out of a side\'s talk', async (t) => {
  const world = await boardGame(t);
  const names = ['ann', 'ben', 'cat'];
  const views = new Map<string, PlayerView>();
  for (const name of names) views.set(name, new PlayerView(await world.bot(name), CONTENT));
  const [ann, ben, cat] = names.map((n) => views.get(n)) as [PlayerView, PlayerView, PlayerView];
  await place(world, { ann: 'd1', ben: 'c2', cat: 'd6' }, GOOSE);
  run(world, 'board:start goose_dispute');
  await world.advance({ ticks: 2 });

  expect([ann, ben, cat].map((v) => v.needsYou())).toEqual([true, true, false]);
  expect(ben.screen()).toContain('No offers yet this turn.');
  expect(ben.needsYou()).toBe(false);

  expect(await ann.act('offer', ['c2', 'c3'])).toBe('Done.');
  expect(await ann.act('say', ['hello', 'ben'])).toBe('Done.');
  await world.advance({ ticks: 2 });
  for (const view of [ann, ben, cat]) view.watch();
  expect(ben.needsYou()).toBe(true);
  // Everyone near sees the offer; only a side hears its talk, and nobody is told their own words.
  const [toAnn, toBen, toCat] = [ann.screen(), ben.screen(), cat.screen()];
  for (const screen of [toAnn, toBen, toCat]) expect(screen).toContain('1. Pawn c2 to c3, by ann.');
  expect(toBen).toContain('[your side] ann: hello ben');
  expect(toAnn).not.toContain('hello ben');
  expect(toCat).not.toContain('hello ben');

  expect(await cat.act('back', ['1'])).toContain("Refused: It is the other side's turn.");
  expect(await ben.act('back', ['1'])).toBe('Done.');
  await world.advance({ ms: 5000 });
  cat.watch();
  expect(cat.needsYou()).toBe(true);
  expect(cat.screen()).toContain('Chalk played pawn c2 to c3 (offered by ann)');
});

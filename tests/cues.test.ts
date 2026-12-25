import { readFileSync } from 'node:fs';
import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect, test } from 'vitest';
import { PROJECT } from '../modules/board/drawing.ts';
import { boardGame, FLOOR, FORCED, middle, playMove, RULES, run, seated, spot, WELL } from '../modules/board/testing.ts';

/**
 * What each effect and sound of docs/content.md plays on: an event, and the
 * field of it that says where. The others play on no event.
 */
const CUES: Readonly<Record<string, readonly (readonly [event: string, at: string])[]>> = {
  capture_puff: [['board:movePlayed', 'takenAt']],
  capture_puff_soot: [['board:movePlayed', 'takenAt']],
  check_ring: [['board:movePlayed', 'checkAt']],
  promotion_sparks: [['board:promotion', 'at']],
  mate_confetti: [['board:matchEnded', 'at']],
  mate_confetti_soot: [['board:matchEnded', 'at']],
  knock: [['board:movePlayed', 'at']],
  capture_thud: [['board:movePlayed', 'takenAt']],
  bell_check: [['board:movePlayed', 'checkAt']],
  gavel: [['board:matchStarted', 'at'], ['board:matchEnded', 'at']],
  cheer: [['board:matchEnded', 'at']],
  groan: [['board:dither', 'at']],
  chime_called: [['crowd:calledIt', 'player']],
  horn_promotion: [['board:promotion', 'at']],
  cough: [['crowd:orderRaised', 'player']],
  rope_creak: [['board:matchStarted', 'at'], ['board:matchEnded', 'at']],
  long_bell: [['longgame:movePlayed', 'at']],
};
/** The glow stands on the board while an offer lives, the clock ticks for one side, and the music and the birds always play. */
const NO_EVENT = ['offer_glow', 'offer_glow_soot', 'tick', 'green_afternoon', 'birdsong'];

test('every effect and sound of content.md has its cue here', () => {
  const content = readFileSync(new URL('../docs/content.md', import.meta.url), 'utf8');
  const named = ['Particles', 'Sounds'].flatMap((title) => {
    const section = content.split(`### ${title}\n`)[1]?.split('\n### ')[0] ?? '';
    return [...section.matchAll(/^\| `rank-and-file:(\w+)`/gm)].map(([, id]) => id);
  });
  expect(named.length).toBeGreaterThan(0);
  expect([...named].sort()).toEqual([...Object.keys(CUES), ...NO_EVENT].sort());
});

test('each effect and sound plays on just those events', () => {
  const [effects, sounds] = ['particles', 'sounds'].map((type) => PROJECT.content.get(type) ?? new Map());
  expect([effects?.size, sounds?.size]).toEqual([8, 14]);
  for (const [id, { value }] of [...(effects ?? []), ...(sounds ?? [])]) {
    const { on = [] } = value as { on?: { event: string; at: string }[] };
    // The cheer has a cue for each kind of result it is for.
    const cues = new Set(on.map((c) => `${c.event} ${c.at}`));
    expect([...cues], id).toEqual((CUES[id.split(':')[1] ?? ''] ?? []).map((c) => c.join(' ')));
  }
});

const dataOf = (bot: Bot, event: string) =>
  bot.events().filter((e) => e.name === event).map((e) => e.data as Readonly<Record<string, unknown>>);

scenario('every event that an effect or a sound plays on is sent with a place', async (t) => {
  const world = await boardGame(t);
  // Eve only watches, and gets every broadcast event as well.
  const eve = await world.bot('eve');
  run(world, 'teleport eve 32 20');
  const { ann, sid } = await seated(world, { ann: 'e5', sid: 'd7' }, '7k/3p4/8/4P3/8/8/8/K5R1 b');
  await world.advance(FLOOR);

  // En passant: the pawn that is taken does not stand where the other lands.
  await playMove(world, sid, 'd7d5');
  expect(await ann.intent('crowd:pointOfOrder', {})).toEqual({ ok: true });
  await playMove(world, ann, 'e5d6');
  expect(dataOf(eve, 'board:movePlayed').at(-1)).toMatchObject({ at: spot('d6'), takenAt: spot('d5'), checkAt: null });
  // Ann calls the king, which has one move.
  expect(await ann.intent('crowd:call', { square: 'h8' })).toEqual({ ok: true });
  await world.advance(FORCED);
  await playMove(world, ann, 'd6d7');
  // Soot says nothing for a whole turn.
  await world.advance({ ms: RULES.well.clockMs + 2000 });
  expect(dataOf(eve, 'board:dither')).toEqual([{ board: WELL, side: 'soot', marks: 1, at: middle() }]);
  await playMove(world, ann, 'd7d8');
  expect(dataOf(eve, 'board:promotion')).toMatchObject([{ at: spot('d8') }]);

  // A check, and then a mate, on a board set up for it.
  run(world, 'board:reset well_dispute');
  run(world, 'board:set well_dispute 8/k7/6R1/8/8/8/8/K6Q w');
  run(world, `teleport ann ${spot('h1').x} ${spot('h1').y}`);
  run(world, `teleport sid ${spot('a7').x} ${spot('a7').y}`);
  await world.advance({ ticks: 2 });
  run(world, 'board:start well_dispute');
  await world.advance(FLOOR);
  await playMove(world, ann, 'h1h7');
  expect(dataOf(eve, 'board:movePlayed').at(-1)).toMatchObject({ at: spot('h7'), takenAt: null, checkAt: spot('a7') });
  await playMove(world, sid, 'a7a8');
  await playMove(world, ann, 'g6g8');
  await world.advance({ ticks: 1 });
  expect(dataOf(eve, 'board:matchEnded')).toMatchObject([{ how: 'checkmate', at: middle() }]);

  run(world, 'longgame:advance');
  await world.advance({ ticks: 2 });

  for (const [id, cues] of Object.entries(CUES))
    for (const [event, field] of cues) {
      // A call made right is told to its caller alone.
      const places = dataOf(id === 'chime_called' ? ann : eve, event).map((data) => data[field]).filter((at) => at !== null);
      expect(places.length, `${id}: ${event} ${field}`).toBeGreaterThan(0);
      for (const at of places)
        if (field === 'player') expect(at, id).toBe(ann.self().id);
        else expect(at, id).toEqual({ x: expect.any(Number), y: expect.any(Number), floor: 0 });
    }
  expect(dataOf(eve, 'crowd:calledIt')).toEqual([]);
});

import type { Bot } from '@flagstone-engine/bots';
import { scenario } from '@flagstone-engine/testkit';
import { expect } from 'vitest';
import { boardGame, hob, mismatches, place, run, said, WELL } from '../modules/board/testing.ts';
import { legalMoves, readPosition, squareName } from '../modules/chess/rules.ts';

/** Anderssen and Kieseritzky, London 1851: 45 moves with checks, captures, a forced move and a mate. */
const GAME = `e2e4 e7e5 f2f4 e5f4 f1c4 d8h4 e1f1 b7b5 c4b5 g8f6 g1f3 h4h6 d2d3 f6h5 f3h4 h6g5 h4f5 c7c6 g2g4 h5f6
  h1g1 c6b5 h2h4 g5g6 h4h5 g6g5 d1f3 f6g8 c1f4 g5f6 b1c3 f8c5 c3d5 f6b2 f4d6 c5g1 e4e5 b2a1 f1e2 b8a6
  f5g7 e8d8 f3f6 g8f6 d6e7`.split(/\s+/);

const HECKLES = ['push', 'hold', 'not_me', 'take_it', 'mind_out', 'shame', 'huzzah', 'whose_idea'];

/** p99 budget of a tick in ms (docs/engine-notes.md, Performance budget). */
const BUDGET_MS = 25;

scenario('M3: 16 a side play a whole game with everyone voting, calling and heckling, inside the tick budget', async (t) => {
  const world = await boardGame(t);
  const board = world.server.modules.use('board');
  const files = [...'abcdefgh'];
  const places = Object.fromEntries(
    [1, 2, 7, 8].flatMap((rank) => files.map((file) => [`${rank < 5 ? 'chalk' : 'soot'}_${file}${rank}`, `${file}${rank}`])),
  );
  const chalk = await world.bots(...Object.keys(places).filter((n) => n.startsWith('chalk')));
  const soot = await world.bots(...Object.keys(places).filter((n) => n.startsWith('soot')));
  const stands = await world.bots(...HECKLES.map((_, i) => `stands_${i}`));
  for (const [i, bot] of stands.entries()) run(world, `teleport ${bot.name} ${i < 4 ? 17 : 32} ${18 + (i % 4) * 2}`);
  await place(world, places);
  run(world, 'board:start well_dispute');
  await world.advance({ ticks: 2 });
  expect(board.seated(WELL)).toHaveLength(32);

  const refused: string[] = [];
  /** Sends an intent, and notes any refusal. */
  const ask = async (bot: Bot, name: string, data: unknown): Promise<void> => {
    const answer = await bot.intent(name, data);
    if (!answer.ok) refused.push(`${bot.name} ${name} ${JSON.stringify(data)}: ${answer.code}`);
  };
  const times: number[] = [];
  const tick = async (ticks: number): Promise<void> => {
    for (let i = 0; i < ticks; i++) await world.advance({ ticks: 1 });
  };
  // Every tick of the match is timed, whoever asks for it.
  const { server } = world;
  const original = server.tick.bind(server);
  server.tick = () => {
    const from = performance.now();
    const result = original();
    times.push(performance.now() - from);
    return result;
  };

  for (const [n, move] of GAME.entries()) {
    const [movers, others] = n % 2 === 0 ? [chalk, soot] : [soot, chalk];
    const position = readPosition(board.position(WELL) ?? '');
    if (position === null) throw new Error('no position');
    const from = move.slice(0, 2);
    const legal = legalMoves(position).map((m) => ({ from: squareName(m.from), to: squareName(m.to) }));
    const decoys = legal.filter((m) => m.from + m.to !== move).slice(n % 5, (n % 5) + 2);
    // With one legal move there is nothing to vote on (R13).
    const forced = legal.length === 1;
    const speaker = (i: number): Bot => movers[(n + i) % 16] as Bot;
    // One player offers the move of the game and two offer something else.
    const offers = forced ? [] : [{ from, to: move.slice(2) }, ...decoys];
    for (const [i, offer] of offers.entries()) await ask(speaker(i), 'board:offer', offer);
    await Promise.all([
      // Everyone else backs something, and changes their mind later.
      ...(forced ? [] : movers).filter((b) => !offers.some((_, i) => speaker(i) === b)).map((b, i) => ask(b, 'board:back', { offer: 1 + (i % offers.length) })),
      // The other side calls a piece: every second one gets it right.
      ...others.map((b, i) => ask(b, 'crowd:call', { square: i % 2 === 0 ? from : (legal[i]?.from ?? from) })),
      ...stands.map((b, i) => ask(b, 'crowd:heckle', { heckle: `rank-and-file:heckle_${HECKLES[(n + i) % 8]}` })),
      ask(speaker(4), 'chat:say', { channel: 'crowd:side', text: `Trust me: ${move}.` }),
      ask(speaker(5), 'chat:say', { channel: 'local', text: 'We have this well in hand.' }),
    ]);
    await tick(40);
    // Everyone comes round before the first 3 seconds are over, and then the move is played at once.
    if (!forced) await Promise.all(movers.map((b) => ask(b, 'board:back', { offer: 1 })));
    while (board.phase(WELL) === 'turn') await tick(1);
    await tick(1);
    expect(mismatches(world), `after ${n + 1} moves, ${move}`).toEqual([]);
    while (board.phase(WELL) === 'playing') await tick(1);
  }

  expect(board.phase(WELL)).toBe('finished');
  await tick(2);
  expect(said(stands[0] as Bot, 'checkmate')).toEqual([hob('checkmate', { winner: 'Chalk', loser: 'Soot' })]);
  // Nobody was refused, for flooding or anything else, and nobody was thrown out.
  expect(refused).toEqual([]);
  for (const bot of [...chalk, ...soot, ...stands]) expect(bot.closedReason).toBeNull();

  times.sort((a, b) => a - b);
  const at = (share: number): number => times[Math.floor((times.length - 1) * share)] ?? 0;
  console.log(
    `Full board: ${times.length} ticks, median ${at(0.5).toFixed(1)} ms, p99 ${at(0.99).toFixed(1)} ms, longest ${at(1).toFixed(1)} ms.`,
  );
  expect(at(0.99)).toBeLessThan(BUDGET_MS);
});

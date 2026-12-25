import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { Bot } from '@flagstone-engine/bots';
import { startGame } from '@flagstone-engine/testkit';
import * as chess from '../modules/chess/rules.ts';

/**
 * Plays whole matches with bots that think, offer and change their minds
 * like a group of casual players, and prints how long turns and matches
 * take. Run it when a clock or a threshold is in question:
 *
 *   node tools/balance.ts --board well_dispute --side 8 --matches 10 --seed 1
 *
 * The bots are a model, not people. What they do is in `Mind` and `Table`.
 */
const { values: args } = parseArgs({
  options: {
    board: { type: 'string', default: 'well_dispute' },
    side: { type: 'string', default: '2' },
    matches: { type: 'string', default: '10' },
    seed: { type: 'string', default: '1' },
    /** Median seconds a player takes to make up their mind. */
    think: { type: 'string', default: '8' },
    json: { type: 'boolean', default: false },
  },
});
const TICKS = 20;
const SIDE = Number(args.side);
const ID = `rank-and-file:${args.board}`;
const POINTS: Readonly<Record<chess.Kind, number>> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };

/** A small seeded generator (mulberry32), so a run can be repeated. */
function generator(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lead = (p: chess.Position, side: chess.Side): number => chess.material(p, side, POINTS) - chess.material(p, chess.otherSide(side), POINTS);

/** What a casual player sees in a move: a mate, what it takes, the best answer that takes something, and a little sense of place. */
function worth(p: chess.Position, move: chess.Move, stood: ReadonlyMap<string, number>): number {
  const { position: next, piece } = chess.applyMove(p, move);
  const { end } = chess.statusOf(next);
  if (end === 'checkmate') return 1000;
  if (end === 'stalemate') return -lead(p, p.toMove);
  let after = lead(next, p.toMove);
  for (const reply of chess.legalMoves(next)) {
    const taken = next.squares[reply.to];
    if (taken == null && reply.promotion === undefined) continue;
    const answered = chess.applyMove(next, reply).position;
    // They will not give up more than they take, if the piece can be taken back.
    const back = chess.legalMoves(answered).some((m) => m.to === reply.to) ? POINTS[next.squares[reply.from]?.kind ?? 'pawn'] : 0;
    after = Math.min(after, lead(answered, p.toMove) + back);
  }
  const size = chess.VARIANT_SIZE[p.variant];
  const middle = (s: chess.SquareIndex): number => -Math.abs(chess.fileOf(s) - (size - 1) / 2) - Math.abs(chess.rankOf(s) - (size - 1) / 2);
  const place = piece.kind === 'king' ? 0 : 0.06 * (middle(move.to) - middle(move.from));
  const forward = piece.kind === 'pawn' ? 0.1 : 0;
  const check = chess.inCheck(next, next.toMove) ? 0.3 : 0;
  const again = 1.5 * (stood.get(chess.repetitionKey(next)) ?? 0);
  return after + place + forward + check - again;
}

interface Idea {
  readonly text: string;
  readonly promotion: chess.Promotion | undefined;
  readonly worth: number;
}

const project = new URL('..', import.meta.url).pathname;
const def = JSON.parse(readFileSync(new URL(`../content/boards/${args.board}.json`, import.meta.url), 'utf8')) as { variant: chess.Variant; clockMs: number };
const turns: number[] = [];
const matches: { minutes: number; moves: number; how: string; winner: string | null }[] = [];
let early = 0;
let dithers = 0;

const world = await startGame(project, { seed: Number(args.seed) });
const board = world.server.modules.use('board');
const random = generator(Number(args.seed) * 7919 + SIDE);
/** Seconds by a log-normal curve: most are near the median, a few much later. */
const secondsNear = (median: number): number => {
  const z = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  return median * Math.exp(0.5 * z);
};
const bots: Bot[] = [];
for (let i = 0; i < SIDE * 2; i++) bots.push(await world.bot(`p${i}`));

for (let n = 0; n < Number(args.matches); n++) {
  // Everyone takes a square: the kings and queens go last, as in life.
  const start = chess.startPosition(def.variant);
  const squares = (side: chess.Side) =>
    [...start.squares.entries()].filter(([, piece]) => piece?.side === side).map(([s]) => s).sort(() => random() - 0.5).slice(0, SIDE);
  const seats = [...squares('chalk'), ...squares('soot')];
  const anchor = world.project.maps.get('rank-and-file:midsummer_cross' as never)?.entities.find((e) => (e.props as { board?: string } | undefined)?.board === ID && e.type.endsWith('board_anchor'));
  if (anchor === undefined) throw new Error(`No anchor for ${ID}.`);
  const size = chess.VARIANT_SIZE[def.variant];
  // Off the board first, so nobody is in another's way.
  for (const [i, bot] of bots.entries()) world.command(`teleport ${bot.name} ${50 + (i % 12)} ${70 + Math.floor(i / 12)}`);
  await world.advance({ ticks: 2 });
  for (const [i, bot] of bots.entries()) {
    const s = seats[i] ?? 0;
    world.command(`teleport ${bot.name} ${anchor.x + 1 + chess.fileOf(s)} ${anchor.y + size - chess.rankOf(s)}`);
  }
  await world.advance({ ticks: 2 });
  world.command(`board:start ${ID}`);
  if (board.seated(ID).length !== SIDE * 2) throw new Error(`${board.seated(ID).length} are seated, not ${SIDE * 2}.`);

  const from = world.tick;
  let moves = 0;
  const stood = new Map<string, number>();
  while (board.phase(ID) === 'turn') {
    const line = board.position(ID) ?? '';
    const p = chess.readPosition(line);
    if (p === null) throw new Error('no position');
    stood.set(chess.repetitionKey(p), (stood.get(chess.repetitionKey(p)) ?? 0) + 1);
    const began = world.tick;
    const legal = chess.legalMoves(p);
    const ideas: Idea[] = legal.map((m) => ({ text: chess.squareName(m.from) + chess.squareName(m.to), promotion: m.promotion, worth: worth(p, m, stood) }));
    const movers = bots.filter((b) => board.seat(b.self().id)?.side === p.toMove);
    // Each player judges every move a little wrong, in their own way.
    const minds = movers.map((bot) => ({
      bot,
      views: new Map(ideas.map((i) => [i.text + (i.promotion ?? ''), i.worth + 0.7 * (random() + random() - 1)])),
      next: began + Math.max(1, secondsNear(Number(args.think))) * TICKS,
      offered: 0,
      back: 0,
    }));
    const nameOf = (o: { from: string; to: string; promotion?: string | undefined }): string => o.from + o.to + (o.promotion ?? '');
    while (board.phase(ID) === 'turn' && board.position(ID) === line) {
      for (const mind of minds) {
        if (world.tick < mind.next || legal.length === 1) continue;
        const offers = board.offers(ID);
        // What others back weighs more as the turn goes on.
        const urge = (world.tick - began) / (15 * TICKS);
        const score = (o: (typeof offers)[number]): number => (mind.views.get(nameOf(o)) ?? 0) + (urge * 2 * o.backs) / movers.length;
        const best = [...offers].sort((a, b) => score(b) - score(a))[0];
        const [wish, value] = [...mind.views].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
        // An offer nearly as good as one's own idea will do.
        const settle = best !== undefined && score(best) >= value - 0.35;
        const idea = ideas.find((i) => i.text + (i.promotion ?? '') === wish);
        if (!settle && idea !== undefined && mind.offered < 2 && offers.length < 9) {
          mind.offered++;
          void mind.bot.intent('board:offer', { from: idea.text.slice(0, 2), to: idea.text.slice(2), ...(idea.promotion && { promotion: idea.promotion }) }).catch(() => undefined);
        } else if (best !== undefined && best.number !== mind.back) {
          mind.back = best.number;
          void mind.bot.intent('board:back', { offer: best.number }).catch(() => undefined);
        }
        mind.next = world.tick + Math.max(1.5, secondsNear(5)) * TICKS;
      }
      await world.advance({ ticks: 1 });
    }
    const seconds = (world.tick - began) / TICKS;
    turns.push(seconds);
    moves++;
    if (legal.length > 1 && seconds * 1000 < def.clockMs - 100) early++;
    // A side far behind starts to think of the white flag.
    const now = chess.readPosition(board.position(ID) ?? '') ?? p;
    if (lead(now, p.toMove) <= -9)
      for (const { bot } of minds) if (random() < 0.12) void bot.intent('board:switch', { which: 'flag', on: true }).catch(() => undefined);
    while (board.phase(ID) === 'playing') await world.advance({ ticks: 1 });
  }
  const last = board.record(ID)?.results[0];
  matches.push({ minutes: (world.tick - from) / TICKS / 60, moves, how: last?.how ?? '?', winner: last?.winner ?? null });
  dithers += last?.how === 'dithers' ? 1 : 0;
  while (board.phase(ID) !== 'gathering') await world.advance({ ticks: 1 });
}
world.close();

const sorted = (list: readonly number[]): number[] => [...list].sort((a, b) => a - b);
const at = (list: readonly number[], share: number): number => sorted(list)[Math.floor((list.length - 1) * share)] ?? 0;
const middleOf = (list: readonly number[]): number => (at(list, 0.5) + (sorted(list)[Math.ceil((list.length - 1) / 2)] ?? 0)) / 2;
const report = {
  board: args.board,
  side: SIDE,
  played: matches.length,
  turnMedian: middleOf(turns),
  turnP90: at(turns, 0.9),
  early: early / turns.length,
  minutesMedian: middleOf(matches.map((m) => m.minutes)),
  minutes: sorted(matches.map((m) => m.minutes)).map((m) => Number(m.toFixed(1))),
  movesEachMedian: middleOf(matches.map((m) => m.moves / 2)),
  ends: matches.map((m) => m.how),
  dithers,
};
console.log(args.json ? JSON.stringify({ ...report, turns, matches }) : report);
process.exit(0);

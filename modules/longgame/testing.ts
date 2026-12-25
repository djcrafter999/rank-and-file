import type { Bot } from '@flagstone-engine/bots';
import { type ComponentValue, Sprite } from '@flagstone-engine/sim';
import type { TestWorld } from '@flagstone-engine/testkit';
import { greenOf, LONG_GAME as ANCHOR, run, ticksOf } from '../board/testing.ts';
import { type Kind, readPosition, squareName, START } from '../chess/rules.ts';
import type { SavedGame } from './game.ts';
import { longHud } from './hud.ts';
import { GAME_KEY } from './run.ts';
import { type LongBallot, type LongGameState, LongGameSchema, type Village } from './shared.ts';
import longGame from '../../content/long_games/long_game.json' with { type: 'json' };
import { longView } from './view.ts';

/** Helpers for the module's scenario tests. */

/** The length of a turn in ticks, from content (R38). */
export const LONG_TURN = ticksOf(LongGameSchema.parse(longGame).clockMs);

/** The tile at an offset from the Long Game's anchor. */
export const tileAt = (x: number, y: number) => ({ x: ANCHOR.x + x, y: ANCHOR.y + y });

/** Moves players to the grass in front of the lecterns, inside the enclosure. */
export async function gather(world: TestWorld, ...names: string[]): Promise<void> {
  for (const [i, name] of names.entries()) {
    const { x, y } = tileAt(1 + (i % 8), 12 + Math.floor(i / 8));
    run(world, `teleport ${name} ${x} ${y}`);
  }
  await world.advance({ ticks: 1 });
}

export const choose = (bot: Bot, village: Village) => bot.intent('longgame:choose', { village });

/** The tile of a square of the Long Game: a1 is (51,42). */
export const tileOf = (square: string) => tileAt(1 + 'abcdefgh'.indexOf(square.charAt(0)), 9 - Number(square.charAt(1)));

/** Every way the statues of the Long Game differ from its position: empty when all is right. */
export function wrongStatues(world: TestWorld): string[] {
  const game = world.server.modules.use('longgame');
  const position = readPosition(game.position());
  if (position === null) return ['no position'];
  const { entities, index } = greenOf(world);
  return [...position.squares.entries()].flatMap(([i, piece]) => {
    const square = squareName(i);
    const { x, y } = tileOf(square);
    const there = index.at(x, y, 0).filter((id) => entities.has(id, Sprite));
    const looks = there.map((id) => entities.get(id, Sprite)).map((s) => `${s?.spriteId} ${s?.animation}`);
    const wanted = piece === null ? [] : [`rank-and-file:statue_${piece.side} ${piece.kind}`];
    const right = JSON.stringify(looks) === JSON.stringify(wanted) && game.pieceOn(square) === there[0];
    return right ? [] : [`${square} holds ${looks.join(', ') || 'nothing'}`];
  });
}

export const offer = (bot: Bot, move: string, promotion?: string) =>
  bot.intent('longgame:offer', { from: move.slice(0, 2), to: move.slice(2, 4), ...(promotion && { promotion }) });
export const back = (bot: Bot, number: number) => bot.intent('longgame:back', { offer: number });

/** Bots by name, each of a village, inside the enclosure. */
export async function villagers<N extends string>(world: TestWorld, of: Readonly<Record<N, Village | null>>): Promise<Record<N, Bot>> {
  const names = Object.keys(of) as N[];
  const bots = await world.bots(...names);
  await gather(world, ...names);
  for (const [i, bot] of bots.entries()) {
    const village = of[names[i] as N];
    if (village !== null) await choose(bot, village);
  }
  return Object.fromEntries(names.map((n, i) => [n, bots[i]])) as Record<N, Bot>;
}

export const NAMES: Readonly<Record<Kind, string>> = { pawn: 'Pawn', knight: 'Knight', bishop: 'Bishop', rook: 'Rook', queen: 'Queen', king: 'King' };

/** What the browser's panels are given for a player of a village, half an hour before the turn ends. */
export function seenBy(
  village: Village | null,
  state: Partial<ComponentValue<typeof LongGameState>> = {},
  ballot?: ComponentValue<typeof LongBallot>,
) {
  const view = longView({ anchor: { ...ANCHOR }, position: START, endsAt: 1_800_000, offers: [], lastMove: null, result: null, ...state });
  if (view === null) throw new Error('The position does not read.');
  return { village, view, hud: longHud({ title: 'The Long Game', view, names: NAMES, village, ballot, now: 0 }) };
}

/** Restarts the server on a saved Long Game: by default one that has just begun. */
export function restartOn(world: TestWorld, saved: Partial<SavedGame>): void {
  world.storage.kvSet('longgame', GAME_KEY, { start: START, moves: [], ticksLeft: 36_000, offers: [], backs: {}, backers: { chalk: [], soot: [] }, ...saved });
  world.restart();
}

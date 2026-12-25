import type { Bot } from '@flagstone-engine/bots';
import { Sprite } from '@flagstone-engine/sim';
import type { TestWorld } from '@flagstone-engine/testkit';
import { greenOf, LONG_GAME as ANCHOR, run } from '../board/testing.ts';
import { readPosition, squareName } from '../chess/rules.ts';
import type { Village } from './shared.ts';

/** Helpers for the module's scenario tests. */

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

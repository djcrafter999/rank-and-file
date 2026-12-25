import type { Bot } from '@flagstone-engine/bots';
import type { TestWorld } from '@flagstone-engine/testkit';
import { run } from '../board/testing.ts';
import type { Village } from './shared.ts';

/** Helpers for the module's scenario tests. */

/** The Long Game's anchor on the map (docs/content.md, Maps). */
export const ANCHOR = { x: 50, y: 34 } as const;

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

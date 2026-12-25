import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type boardModule, UmpireSays } from './shared.ts';
import { fillIn, type LineEvent, type UmpireLines } from './umpire.ts';

/** What speaking needs of a module's context, so that any module with an Umpire of its own can speak like a board. */
type Speaker = Pick<ServerContext<typeof boardModule>, 'notify'> & {
  readonly world: { readonly rng: { int(min: number, max: number): number } };
  use(id: 'chat'): { system(text: string, to: readonly EntityId[]): void };
};

/**
 * Has a figure say one of their lines about something: a line of chat, and an
 * event for the words over their head. The world's seeded generator picks
 * among the lines. With no line for it, or nobody to hear, nothing is said.
 */
export function speak(
  ctx: Speaker,
  set: UmpireLines,
  { board, figure, about, words, to }: {
    /** The board it is about, by ID. */
    readonly board: string;
    readonly figure: EntityId;
    readonly about: LineEvent;
    readonly words: Readonly<Record<string, string | number>>;
    readonly to: readonly EntityId[];
  },
): void {
  const lines = set.lines[about];
  if (lines === undefined || to.length === 0) return;
  const text = fillIn(lines[ctx.world.rng.int(0, lines.length - 1)] ?? '', words);
  ctx.use('chat').system(`${set.speaker}: ${text}`, to);
  ctx.notify(UmpireSays, { board, umpire: figure, speaker: set.speaker, about, text }, to);
}

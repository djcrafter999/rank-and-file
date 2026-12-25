import type { capture } from '@flagstone-engine/cli';

type CaptureContext = Parameters<Parameters<typeof capture>[0]>[0];
type Bot = Awaited<ReturnType<CaptureContext['bot']>>;

/** Each board's enclosure on the map: its anchor, and squares a side (docs/content.md, Maps). */
const BOARDS = {
  well_dispute: { x: 20, y: 16, size: 8 },
  hedge_dispute: { x: 78, y: 16, size: 8 },
  goose_dispute: { x: 22, y: 52, size: 6 },
  bridge_toll: { x: 82, y: 52, size: 6 },
} as const;
type Board = keyof typeof BOARDS;

/** The tile of a board's square: a1 of the Well Dispute is (21,24). */
export const tileOf = (square: string, board: Board = 'well_dispute'): [number, number] => {
  const { x, y, size } = BOARDS[board];
  return [x + 1 + 'abcdefgh'.indexOf(square.charAt(0)), y + size + 1 - Number(square.charAt(1))];
};

/** Waits until the turn panel says something. */
export const says = (c: CaptureContext, text: string, timeoutMs = 15_000): Promise<void> =>
  c.waitFor(async () => (await c.player.panel('turn'))?.includes(text) === true, {
    message: `the turn panel did not say "${text}"`,
    timeoutMs,
  });

/**
 * Starts a match from a position with the browser player on a square, and a
 * bot for each other name. A match that is on is ended first.
 */
export async function match<N extends string>(
  c: CaptureContext,
  position: string,
  mine: string,
  others: Readonly<Record<N, string>>,
  bots: Partial<Record<string, Bot>> = {},
  board: Board = 'well_dispute',
): Promise<Record<N, Bot>> {
  await c.admin(`board:reset ${board}`);
  await c.admin(`board:set ${board} ${position}`);
  for (const name of Object.keys(others)) bots[name] ??= await c.bot(name);
  const seats: [string, string][] = [[c.player.name, mine], ...Object.entries<string>(others)];
  // Whoever stands on a square already would be moved beside it, so everyone steps off first.
  for (const [i, [name]] of seats.entries()) await c.admin(`teleport ${name} ${BOARDS[board].x + 2 + i} ${BOARDS[board].y + BOARDS[board].size + 6}`);
  await c.wait(200);
  for (const [name, square] of seats) await c.admin(`teleport ${name} ${tileOf(square, board).join(' ')}`);
  await c.wait(500);
  await c.admin(`board:start ${board}`);
  await says(c, position.includes(' w') ? 'Chalk to move' : 'Soot to move');
  await c.wait(500);
  return bots as Record<N, Bot>;
}

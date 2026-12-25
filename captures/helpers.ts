import type { capture } from '@flagstone-engine/cli';

type CaptureContext = Parameters<Parameters<typeof capture>[0]>[0];
type Bot = Awaited<ReturnType<CaptureContext['bot']>>;

/** The tile of a square of the Well Dispute: a1 is (21,24). */
export const tileOf = (square: string): [number, number] => [
  21 + 'abcdefgh'.indexOf(square.charAt(0)),
  25 - Number(square.charAt(1)),
];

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
): Promise<Record<N, Bot>> {
  await c.admin('board:reset well_dispute');
  await c.admin(`board:set well_dispute ${position}`);
  for (const name of Object.keys(others)) bots[name] ??= await c.bot(name);
  const seats: [string, string][] = [[c.player.name, mine], ...Object.entries<string>(others)];
  // Whoever stands on a square already would be moved beside it, so everyone steps off first.
  for (const [i, [name]] of seats.entries()) await c.admin(`teleport ${name} ${22 + i} 30`);
  await c.wait(200);
  for (const [name, square] of seats) await c.admin(`teleport ${name} ${tileOf(square).join(' ')}`);
  await c.wait(500);
  await c.admin('board:start well_dispute');
  await says(c, position.includes(' w') ? 'Chalk to move' : 'Soot to move');
  await c.wait(500);
  return bots as Record<N, Bot>;
}

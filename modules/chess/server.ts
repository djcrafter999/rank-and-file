import { defineServer } from '@flagstone-engine/server';
import { type Kind, KINDS } from './rules.ts';
import { type ChessApi, chessModule } from './shared.ts';

/** The rules are plain functions in `rules.ts`; the module itself brings the `pieces` content. */
export const chess = defineServer(chessModule, (ctx): ChessApi => {
  const pieces = [...ctx.content('pieces').values()];
  const worth = KINDS.map((kind) => [kind, pieces.find((p) => p.kind === kind)?.points ?? 0] as const);
  return { points: Object.fromEntries(worth) as Record<Kind, number> };
});

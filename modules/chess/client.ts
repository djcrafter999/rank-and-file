import { defineClient } from '@flagstone-engine/client';
import { type Kind, KINDS } from './rules.ts';
import { chessModule } from './shared.ts';

/** What the browser shows for each kind of piece, from `content/pieces`. */
export interface ChessClientApi {
  readonly names: Readonly<Record<Kind, string>>;
  /** Frame of `rank-and-file:badges` for Chalk; Soot's is 6 further on. */
  readonly badges: Readonly<Record<Kind, number>>;
  /** What each kind counts under the dusk rule (R22); 0 for the king. */
  readonly points: Readonly<Record<Kind, number>>;
}

declare module '@flagstone-engine/client' {
  interface ClientModuleApis {
    chess: ChessClientApi;
  }
}

export const chess = defineClient(chessModule, (ctx): ChessClientApi => {
  const pieces = [...ctx.content('pieces').values()];
  const of = <V>(pick: (piece: (typeof pieces)[number] | undefined, kind: Kind) => V): Readonly<Record<Kind, V>> => {
    const entries = KINDS.map((kind) => [kind, pick(pieces.find((p) => p.kind === kind), kind)] as const);
    return Object.fromEntries(entries) as Record<Kind, V>;
  };
  return {
    names: of((p, kind) => p?.name ?? kind),
    badges: of((p, kind) => p?.badge ?? KINDS.indexOf(kind)),
    points: of((p) => p?.points ?? 0),
  };
});

import type { ComponentValue } from '@flagstone-engine/sim';
import { type HudContent, placeOf, sandLeft } from '../board/hud.ts';
import type { BoardView } from '../board/view.ts';
import * as chess from '../chess/rules.ts';
import { resultWords, SIDE_NAMES } from '../board/shared.ts';
import { type LongBallot, type Village, VILLAGE_IDS, VILLAGES } from './shared.ts';

export interface HudInput {
  readonly title: string;
  readonly view: BoardView;
  /** How long a turn is. */
  readonly clockMs?: number;
  readonly names: Readonly<Record<chess.Kind, string>>;
  readonly village: Village | null;
  readonly ballot: ComponentValue<typeof LongBallot> | undefined;
  /** This player is choosing what a pawn becomes (R19). */
  readonly choosing?: boolean;
  readonly notes?: readonly string[];
  /** Server time in ms. */
  readonly now: number;
}

/** What the turn panel says of the Long Game, in the shape of a match board's. */
export function longHud({ title, view, clockMs, names, village, ballot, choosing = false, notes = [], now }: HudInput): HudContent {
  const { state, position } = view;
  const { toMove } = position;
  const mover = VILLAGE_IDS.find((id) => VILLAGES[id].side === toMove) ?? 'upper_cross';
  const { result } = state;
  const hint = (): string => {
    if (result !== null) return 'The next game starts when the clock runs out. The Tally Stone keeps the count.';
    if (village === null) return 'Click either lectern to choose your village. Then you may have a say.';
    if (village !== mover) return `You are of ${VILLAGES[village].name}. ${VILLAGES[mover].name} is thinking.`;
    if (choosing) return 'Click the piece the pawn becomes: a queen on the last rank, or one behind it.';
    return ballot?.offersLeft === 0
      ? 'Your offers are spent. Keys 1 to 9 move your back.'
      : 'Click a piece, then a dotted square, to offer. Keys 1 to 9 back an offer. Your back stays when you leave.';
  };
  const seconds = state.endsAt === null ? null : Math.max(0, Math.ceil((state.endsAt - now) / 1000));
  return {
    title,
    move: '',
    status: result === null ? `${SIDE_NAMES[toMove]} to move.${view.checked === null ? '' : ' Check!'}` : `${resultWords(result)}.`,
    side: result === null ? toMove : null,
    you: result === null && village !== null ? VILLAGES[village].side : null,
    youAre: village === null ? '' : `You are ${SIDE_NAMES[VILLAGES[village].side]}`,
    seconds,
    sand: sandLeft(seconds, clockMs),
    offers: state.offers.map((o) => {
      const piece = position.squares[chess.parseSquare(o.from) ?? 0];
      return {
        number: o.number,
        text: `${piece ? names[piece.kind] : '?'} ${o.from} to ${o.to}${o.promotion ? `, becomes ${names[o.promotion]}` : ''}`,
        by: o.by,
        weight: o.weight,
        mine: ballot?.mine === o.number,
        place: placeOf(o, state.offers),
        backers: '',
        moved: '',
      };
    }),
    dusk: '',
    dithers: '',
    switches: '',
    notes,
    hint: hint(),
  };
}

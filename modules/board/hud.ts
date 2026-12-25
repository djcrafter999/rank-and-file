import type { ComponentValue } from '@flagstone-engine/sim';
import * as chess from '../chess/rules.ts';
import { type Ballot, type BoardDef, resultWords } from './shared.ts';
import { type BoardView, isRunning } from './view.ts';

/** What the turn HUD says, as plain data, so tests can read it without a page. */
export interface HudContent {
  readonly title: string;
  /** Whose turn, or what the board is doing. */
  readonly status: string;
  readonly side: chess.Side | null;
  /** Whole seconds left, or null when nothing runs. */
  readonly seconds: number | null;
  readonly offers: readonly {
    readonly number: number;
    readonly text: string;
    readonly by: string;
    readonly weight: number;
    readonly mine: boolean;
    /** Who on your side backs it. */
    readonly backers: string;
  }[];
  /** How near dusk is, from 10 moves before it (R22). */
  readonly dusk: string;
  /** Each side's dither marks, once there are any (R12). */
  readonly dithers: string;
  /** White flags and handshakes, once there are any (R23). */
  readonly switches: string;
  /** Lines other modules add. */
  readonly notes: readonly string[];
  readonly hint: string;
}

/** Moves each before dusk at which the panel starts to say so. */
const DUSK_NEAR = 10;

export const SIDE_NAMES: Readonly<Record<chess.Side, string>> = { chalk: 'Chalk', soot: 'Soot' };

export function hudContent(input: {
  readonly view: BoardView;
  readonly def: BoardDef | undefined;
  readonly names: Readonly<Record<chess.Kind, string>>;
  /** This player's side, if seated on this board. */
  readonly side: chess.Side | null;
  /** On a side's bench: taken and arguing on (R24), or a late arrival (R26). `statue` is the one picked to step in for. */
  readonly bench?: { readonly side: chess.Side; readonly late: boolean; readonly statue: chess.SquareIndex | null } | null;
  readonly ballot: ComponentValue<typeof Ballot> | undefined;
  /** This player is choosing what a pawn becomes (R19). */
  readonly choosing?: boolean;
  /** Dither marks that lose the match (R12). */
  readonly forfeitAt: number;
  readonly notes?: readonly string[];
  /** Server time in ms. */
  readonly now: number;
}): HudContent {
  const { view, def, names, side, bench = null, ballot, choosing = false, forfeitAt, notes = [], now } = input;
  const { state, position } = view;
  const toMove = position.toMove;
  const yours = side === toMove;
  const forced = state.phase === 'turn' && chess.legalMoves(position).length === 1;
  const check = view.checked === null ? '' : ' Check!';
  const status = {
    gathering: 'Gathering',
    countdown: 'Starting',
    turn: `${SIDE_NAMES[toMove]} to move.${check}`,
    playing: `${SIDE_NAMES[chess.otherSide(toMove)]} moves.${check}`,
    finished: state.result === null ? 'The match is over' : resultWords(state.result),
  }[state.phase];
  const hint = (): string => {
    switch (state.phase) {
      case 'gathering':
        return `Stand on a marked square to be that piece. A match needs ${def?.minimum ?? 1} on each side.`;
      case 'countdown':
        return 'Stay on your square. The rope closes when the clock runs out.';
      case 'turn':
        if (forced) return 'Only one move is legal, so it is played without a vote.';
        if (choosing) return 'Click the piece the pawn becomes: a queen on the last rank, or one behind it.';
        if (bench !== null && bench.statue !== null) {
          const piece = position.squares[bench.statue];
          return `Press B to step in as the ${piece ? names[piece.kind] : 'piece'} on ${chess.squareName(bench.statue)}.`;
        }
        if (bench?.late) {
          const waiting = view.players.some((p) => p.side === bench.side && p.square === null);
          return waiting
            ? `You are on ${SIDE_NAMES[bench.side]}'s bench, but its own taken players go first.`
            : `You are on ${SIDE_NAMES[bench.side]}'s bench. Click one of its statues and press B to join.`;
        }
        if (side === null) return "You are watching. Stand on a side's bench to join it.";
        if (!yours)
          return bench === null
            ? `You are ${SIDE_NAMES[side]}. It is their turn.`
            : `You are ${SIDE_NAMES[side]}, on the bench. Click a statue and press B to step in.`;
        if (bench !== null && ballot?.offersLeft !== 0)
          return 'You are on the bench and still have a say: offer any move, or back one. Or click a statue and press B to step in.';
        return ballot?.offersLeft === 0
          ? 'Your offers are spent. Keys 1 to 9 move your back.'
          : 'Click a piece, then a green square, to offer. Keys 1 to 9 back an offer.';
      case 'playing':
        return '';
      case 'finished':
        return 'The board opens again shortly.';
    }
  };
  // Moves each still has to make, this one included.
  const left = def === undefined ? Number.POSITIVE_INFINITY : def.duskMoves - position.moveNumber + 1;
  const near = state.phase === 'turn' && left <= DUSK_NEAR;
  return {
    title: def?.name ?? state.board,
    status,
    side: state.phase === 'turn' ? toMove : null,
    // "playing" is over too soon to count down.
    seconds:
      state.endsAt === null || state.phase === 'playing' ? null : Math.max(0, Math.ceil((state.endsAt - now) / 1000)),
    offers: state.offers.map((o) => {
      const piece = position.squares[chess.parseSquare(o.from) ?? 0];
      return {
        number: o.number,
        text: `${piece ? names[piece.kind] : '?'} ${o.from} to ${o.to}${o.promotion ? `, becomes ${names[o.promotion]}` : ''}`,
        by: o.by,
        weight: o.weight,
        mine: ballot?.mine === o.number,
        backers: yours ? (ballot?.backs ?? []).filter((b) => b.offer === o.number).map((b) => b.name).join(', ') : '',
      };
    }),
    dusk: near ? (left === 1 ? 'Last move each before dusk.' : `${left} moves each until dusk.`) : '',
    dithers:
      state.dithers.chalk + state.dithers.soot === 0 || state.phase === 'gathering'
        ? ''
        : `Dither marks (of ${forfeitAt}): Chalk ${state.dithers.chalk}, Soot ${state.dithers.soot}`,
    switches: [
      ['White flags', state.flags] as const,
      ['Handshakes', state.shakes] as const,
    ]
      .filter(([, n]) => isRunning(state.phase) && n.chalk + n.soot > 0)
      .map(([what, n]) => `${what}: Chalk ${n.chalk} of ${state.seated.chalk}, Soot ${n.soot} of ${state.seated.soot}`)
      .join('\n'),
    notes,
    hint: hint(),
  };
}

export const HUD_STYLE = `
.rf-hud { width: 270px; padding: 10px 12px; background: rgba(28, 26, 22, 0.86); color: #f4ecd8; border-radius: 6px;
  font: 13px/1.35 system-ui, sans-serif; }
.rf-hud[hidden] { display: none; }
.rf-hud-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.rf-hud-title { color: #cbbf9f; }
.rf-hud-clock { font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
.rf-hud-clock.low { color: #ff8f7d; }
.rf-hud-status { font-size: 16px; font-weight: 700; }
.rf-hud-status.chalk { color: #b9dcf7; }
.rf-hud-status.soot { color: #f0a07d; }
.rf-hud-offers { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 3px; }
.rf-hud-offers li { display: grid; grid-template-columns: 20px 1fr auto; gap: 6px; padding: 4px 6px; border-radius: 4px;
  background: rgba(255, 255, 255, 0.07); }
.rf-hud-offers li.mine { background: rgba(242, 193, 78, 0.28); }
.rf-hud-number, .rf-hud-weight { font-weight: 700; }
.rf-hud-by { grid-column: 2 / 4; color: #cbbf9f; font-size: 12px; }
.rf-hud-dithers { margin-top: 2px; color: #ff8f7d; }
.rf-hud-dusk { margin-top: 2px; color: #f2c14e; }
.rf-hud-switches { margin-top: 2px; white-space: pre-line; }
.rf-hud-note { margin-top: 2px; }
.rf-hud-hint { margin-top: 8px; color: #cbbf9f; }
.rf-hud-refused { margin-top: 6px; color: #ff8f7d; }
.rf-hud-good { margin-top: 6px; color: #f2c14e; }
.rf-hud-buttons { display: flex; gap: 6px; margin-top: 8px; }
.rf-button { padding: 4px 10px; border: 1px solid #7a705a; border-radius: 4px; background: #3a352b; color: #f4ecd8;
  font: inherit; cursor: pointer; }
.rf-button:hover { background: #4a4437; }
.rf-button.on { background: #f2c14e; border-color: #f2c14e; color: #1c1a16; }
`;

/** Seconds as the clock shows them: from 100 on as minutes, or as `1:02:03`. */
export function clockText(seconds: number): string {
  if (seconds < 100) return String(seconds);
  const two = (n: number): string => String(n).padStart(2, '0');
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** Puts the content into the HUD's element. Text only: names come from players. */
export function renderHud(root: HTMLElement, content: HudContent, told: string, good: boolean): void {
  const el = (tag: string, className: string, text = '', ...children: HTMLElement[]): HTMLElement => {
    const e = document.createElement(tag);
    e.className = className;
    if (text !== '') e.textContent = text;
    e.append(...children);
    return e;
  };
  const clock = el('span', 'rf-hud-clock', content.seconds === null ? '' : clockText(content.seconds));
  clock.classList.toggle('low', content.side !== null && content.seconds !== null && content.seconds <= 10);
  root.replaceChildren(
    el('div', 'rf-hud-top', '', el('span', 'rf-hud-title', content.title), clock),
    el('div', `rf-hud-status ${content.side ?? ''}`, content.status),
    ...(content.dithers === '' ? [] : [el('div', 'rf-hud-dithers', content.dithers)]),
    ...(content.dusk === '' ? [] : [el('div', 'rf-hud-dusk', content.dusk)]),
    ...(content.switches === '' ? [] : [el('div', 'rf-hud-switches', content.switches)]),
    ...content.notes.map((note) => el('div', 'rf-hud-note', note)),
    el(
      'ol',
      'rf-hud-offers',
      '',
      ...content.offers.map((o) =>
        el(
          'li',
          o.mine ? 'mine' : '',
          '',
          el('span', 'rf-hud-number', String(o.number)),
          el('span', '', o.text),
          el('span', 'rf-hud-weight', String(o.weight)),
          el('span', 'rf-hud-by', o.backers === '' ? `offered by ${o.by}` : `offered by ${o.by}, backed by ${o.backers}`),
        ),
      ),
    ),
    ...(content.hint === '' ? [] : [el('div', 'rf-hud-hint', content.hint)]),
    ...(told === '' ? [] : [el('div', good ? 'rf-hud-good' : 'rf-hud-refused', told)]),
  );
}

import type { ComponentValue } from '@flagstone-engine/sim';
import * as chess from '../chess/rules.ts';
import { showClock } from './sandglass.ts';
import { type Ballot, type BoardDef, resultWords } from './shared.ts';
import { type BoardView, isRunning } from './view.ts';

/** What the turn HUD says, as plain data, so tests can read it without a page. */
export interface HudContent {
  readonly title: string;
  /** Which move of how many before dusk this is, while a match runs (R22). */
  readonly move: string;
  /** Whose turn, or what the board is doing. */
  readonly status: string;
  readonly side: chess.Side | null;
  /** The reader's own side, if they have one. */
  readonly you: chess.Side | null;
  /** Who the reader is: their side, and their piece or the bench. */
  readonly youAre: string;
  /** Whole seconds left, or null when nothing runs. */
  readonly seconds: number | null;
  /** What part of the clock's time that is, from 1 to 0: the sand still to run. */
  readonly sand: number | null;
  readonly offers: readonly {
    readonly number: number;
    readonly text: string;
    readonly by: string;
    readonly weight: number;
    readonly mine: boolean;
    /** How it stands against the others: alone in front, level in front, or neither. */
    readonly place: 'leads' | 'level' | '';
    /** Who else on your side backs it. */
    readonly backers: string;
    /** On your side: that whoever offered it has their back elsewhere now, or none. */
    readonly moved: string;
  }[];
  /** How near dusk is and each side's points, from 10 moves before it (R22). */
  readonly dusk: string;
  /** Each side's dither marks, once there are any (R12). */
  readonly dithers: string;
  /** White flags and handshakes, once there are any, and a side's offer of a draw (R23). */
  readonly switches: string;
  /** Lines other modules add. */
  readonly notes: readonly string[];
  readonly hint: string;
}

/** Each side's letter, so that nobody has to go by its colour. */
export const SIDE_LETTERS: Readonly<Record<chess.Side, string>> = { chalk: 'C', soot: 'S' };

/** How an offer stands against the others by weight. Who wins a tie is the Umpire's to say (R11). */
export function placeOf(offer: { readonly weight: number }, offers: readonly { readonly weight: number }[]): 'leads' | 'level' | '' {
  const best = Math.max(...offers.map((o) => o.weight));
  if (offer.weight < best || best === 0) return '';
  return offers.filter((o) => o.weight === best).length === 1 ? 'leads' : 'level';
}

/** Whether there are so many offers that the panel gives each less room, so that all of them and its buttons fit in a small window. */
export const isCrowded = (offers: readonly unknown[]): boolean => offers.length > 4;

/** Moves each before dusk at which the panel starts to say so. */
const DUSK_NEAR = 10;

export const SIDE_NAMES: Readonly<Record<chess.Side, string>> = { chalk: 'Chalk', soot: 'Soot' };

/** What a draw by handshake still needs: once more than half of one side offers it, that is said to the other in words (R23). */
function drawWords({ shakes, seated }: BoardView['state'], reader: chess.Side | null): string {
  const count = (side: chess.Side): string => `${SIDE_NAMES[side]} ${shakes[side]} of ${seated[side]}`;
  const offering = (['chalk', 'soot'] as const).find((side) => shakes[side] * 2 > seated[side]);
  if (offering === undefined) return `Handshakes for a draw: ${count('chalk')}, ${count('soot')}`;
  const other = chess.otherSide(offering);
  return `${SIDE_NAMES[offering]} offers a draw. ${reader === other ? 'To agree, shake hands (R)' : 'Shaking hands on it'}: ${count(other)}`;
}

export function hudContent(input: {
  readonly view: BoardView;
  readonly def: BoardDef | undefined;
  readonly names: Readonly<Record<chess.Kind, string>>;
  /** What each kind of piece counts at dusk (R22). */
  readonly points: Readonly<Record<chess.Kind, number>>;
  /** This player's side, if seated on this board. */
  readonly side: chess.Side | null;
  /** On a side's bench: taken and arguing on (R24), or a late arrival (R26). `statue` is the one picked to step in for. */
  readonly bench?: { readonly side: chess.Side; readonly late: boolean; readonly statue: chess.SquareIndex | null } | null;
  readonly ballot: ComponentValue<typeof Ballot> | undefined;
  /** This player is choosing what a pawn becomes (R19). */
  readonly choosing?: boolean;
  /** Dither marks that lose the match (R12). */
  readonly forfeitAt: number;
  /** How long the countdown and the wait after a match are. */
  readonly waits?: { readonly countdownMs: number; readonly resetMs: number };
  readonly notes?: readonly string[];
  /** The starting squares somebody stands on before a match. */
  readonly taken?: readonly chess.SquareIndex[];
  /** The square the reader stands on, before a match and as a piece. */
  readonly on?: chess.SquareIndex | null;
  /** Server time in ms. */
  readonly now: number;
}): HudContent {
  const { view, def, names, points, side, bench = null, ballot, choosing = false, forfeitAt, waits, notes = [], taken = [], on = null, now } = input;
  const { state, position } = view;
  const toMove = position.toMove;
  const yours = side === toMove;
  const forced = state.phase === 'turn' && chess.legalMoves(position).length === 1;
  const check = view.checked === null ? '' : ' Check!';
  const count = { chalk: chess.material(position, 'chalk', points), soot: chess.material(position, 'soot', points) };
  const status = {
    gathering: 'Gathering',
    countdown: 'Starting',
    turn: `${SIDE_NAMES[toMove]} to move.${check}`,
    playing: `${SIDE_NAMES[chess.otherSide(toMove)]} moves.${check}`,
    finished: state.result === null ? 'The match is over' : resultWords(state.result, count),
  }[state.phase];
  /** The piece on the square the reader stands on, such as "Chalk's king". */
  const piece = on === null ? null : (position.squares[on] ?? null);
  const own = piece === null ? null : `${SIDE_NAMES[piece.side]}'s ${names[piece.kind].toLowerCase()}`;
  const minimum = def?.minimum ?? 1;
  const here = (of: chess.Side): number => taken.filter((s) => position.squares[s]?.side === of).length;
  const hint = (): string => {
    switch (state.phase) {
      case 'gathering': {
        const count = `Each side needs ${minimum}: Chalk has ${here('chalk')}, Soot has ${here('soot')}.`;
        return own === null
          ? `Stand on a marked square to be that piece: Chalk's are at the south end, Soot's at the north. ${count}`
          : `You will be ${own}. Stay here until the match starts. ${count}`;
      }
      case 'countdown':
        return own === null
          ? 'There is still time to join: stand on a marked square before the clock runs out.'
          : `You will be ${own}. Stay on your square: the rope closes when the clock runs out.`;
      case 'turn':
        if (forced) return 'Only one move is legal, so it is played without a vote.';
        if (choosing) return 'Click the piece the pawn becomes: a queen on the last rank, or one behind it.';
        if (bench !== null && bench.statue !== null) {
          const statue = position.squares[bench.statue];
          const stepIn = `press B to step in as the ${statue ? names[statue.kind].toLowerCase() : 'piece'} on ${chess.squareName(bench.statue)}.`;
          return yours && !bench.late ? `Click a dotted square to offer that move, or ${stepIn}` : `P${stepIn.slice(1)}`;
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
            ? `${SIDE_NAMES[toMove]} is choosing a move. Your side is next.`
            : `${SIDE_NAMES[toMove]} is choosing a move. Click a statue and press B to step in.`;
        if (bench !== null && ballot?.offersLeft !== 0)
          return 'You still have a say: offer any move, or back one. Or click a statue and press B to step in.';
        if (ballot?.offersLeft === 0) return 'Your offers are spent. Keys 1 to 9 move your back.';
        return isCrowded(state.offers) ? 'Keys 1 to 9 back an offer.' : 'Click a piece, then a dotted square, to offer. Keys 1 to 9 back an offer.';
      case 'playing':
        return '';
      case 'finished':
        return 'This is how it ended. The board opens again shortly: to play again, stand on a marked square then. To leave, walk away.';
    }
  };
  /** On the reader's side: where the back of an offer's maker is, if not on it (R8). */
  const movedTo = (offer: { readonly number: number; readonly by: string }): string => {
    if (!yours || ballot === undefined) return '';
    const back = ballot.backs.find((b) => b.name === offer.by)?.offer;
    return back === offer.number ? '' : back === undefined ? 'who no longer backs it' : `who now backs ${back}`;
  };
  // Moves each still has to make, this one included.
  const left = def === undefined ? Number.POSITIVE_INFINITY : def.duskMoves - position.moveNumber + 1;
  const near = state.phase === 'turn' && left <= DUSK_NEAR;
  // "playing" is over too soon to count down.
  const runs = state.endsAt !== null && state.phase !== 'playing';
  const msLeft = Math.max(0, (state.endsAt ?? now) - now);
  const seconds = runs ? Math.ceil(msLeft / 1000) : null;
  const whole = state.phase === 'countdown' ? waits?.countdownMs : state.phase === 'finished' ? waits?.resetMs : def?.clockMs;
  return {
    title: def?.name ?? state.board,
    move: def === undefined || !isRunning(state.phase) ? '' : `Move ${Math.min(position.moveNumber, def.duskMoves)} of ${def.duskMoves}`,
    status,
    side: state.phase === 'turn' ? toMove : null,
    you: isRunning(state.phase) ? (side ?? bench?.side ?? null) : null,
    youAre: side === null ? (bench === null ? '' : `You are on ${SIDE_NAMES[bench.side]}'s bench`) : bench !== null ? `You are ${SIDE_NAMES[side]}, on the bench` : own === null ? `You are ${SIDE_NAMES[side]}` : `You are ${own}`,
    seconds,
    sand: sandLeft(seconds, whole),
    offers: state.offers.map((o) => {
      const piece = position.squares[chess.parseSquare(o.from) ?? 0];
      return {
        number: o.number,
        text: `${piece ? names[piece.kind] : '?'} ${o.from} to ${o.to}${o.promotion ? `, becomes ${names[o.promotion]}` : ''}`,
        by: o.by,
        weight: o.weight,
        mine: ballot?.mine === o.number,
        place: placeOf(o, state.offers),
        backers: yours ? (ballot?.backs ?? []).filter((b) => b.offer === o.number && b.name !== o.by).map((b) => b.name).join(', ') : '',
        moved: movedTo(o),
      };
    }),
    dusk: near ? `${left === 1 ? 'Last move each before dusk.' : `${left} moves each until dusk.`} Points: Chalk ${count.chalk}, Soot ${count.soot}.` : '',
    dithers:
      state.dithers.chalk + state.dithers.soot === 0 || state.phase === 'gathering'
        ? ''
        : `Dither marks (of ${forfeitAt}): Chalk ${state.dithers.chalk}, Soot ${state.dithers.soot}`,
    switches: !isRunning(state.phase)
      ? ''
      : [
          state.flags.chalk + state.flags.soot === 0
            ? ''
            : `White flags: Chalk ${state.flags.chalk} of ${state.seated.chalk}, Soot ${state.flags.soot} of ${state.seated.soot}`,
          state.shakes.chalk + state.shakes.soot === 0 ? '' : drawWords(state, side),
        ]
          .filter((line) => line !== '')
          .join('\n'),
    notes,
    hint: hint(),
  };
}

/** The sand still to run, from whole seconds, so that it falls as the number does. More time than the clock's own, after a point of order, is a full glass. */
export const sandLeft = (seconds: number | null, wholeMs: number | undefined): number | null =>
  seconds === null || wholeMs === undefined ? null : Math.min(1, (seconds * 1000) / wholeMs);

/** Whether a turn is in its last ten seconds. */
export const isLow = ({ side, seconds }: Pick<HudContent, 'side' | 'seconds'>): boolean => side !== null && seconds !== null && seconds <= 10;

export const HUD_STYLE = `
.rf-hud { width: var(--rf-hud-width, 270px); max-height: calc(100vh - 60px); overflow-y: auto; scroll-padding-bottom: 44px; padding: 4px 8px 6px;
  font: 13px/1.35 system-ui, sans-serif; }
.rf-hud[hidden] { display: none; }
.rf-hud-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; min-height: 30px; }
.rf-hud-title { display: flex; flex-wrap: wrap; column-gap: 8px; line-height: 1.15; color: var(--rf-soft); }
.rf-hud-move { white-space: nowrap; }
.rf-hud-status { font-size: 16px; font-weight: 700; }
.rf-hud-side { display: inline-block; box-sizing: border-box; width: 20px; height: 20px; margin-right: 6px; border: 2px solid #2a1c12;
  font: 700 13px/16px system-ui, sans-serif; text-align: center; vertical-align: 1px; }
.rf-hud-side.chalk { border-radius: 50%; background: #fffdf4; color: #2a1c12; }
.rf-hud-side.soot { background: #2a1c12; color: #fffdf4; }
.rf-hud-you .rf-hud-side { margin: 0 0 0 6px; }
.rf-hud-status.chalk { color: var(--rf-chalk); }
.rf-hud-status.soot { color: var(--rf-soot); }
.rf-hud-offers { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 3px; }
.rf-hud-offers li { display: grid; grid-template-columns: 20px 1fr auto; gap: 6px; padding: 4px 6px; border-radius: 4px;
  background: var(--rf-tint); }
.rf-hud-offers li.leads { outline: 2px solid var(--rf-ink); }
.rf-hud-offers li.mine { background: var(--rf-mine); }
.rf-hud-number, .rf-hud-weight { font-weight: 700; }
.rf-hud-by { grid-column: 2 / 4; color: var(--rf-soft); }
.crowded > .rf-hud-offers { gap: 2px; }
.crowded > .rf-hud-offers li { row-gap: 0; padding: 2px 6px; line-height: 1.25; }
.crowded .rf-hud-by { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (min-height: 641px) { .crowded :is(.mine, .leads) .rf-hud-by { white-space: normal; } }
@media (max-height: 640px) { .crowded li:not(.mine, .leads) .rf-hud-by { display: none; } }
.rf-hud-dithers { margin-top: 2px; color: var(--rf-red); }
.rf-hud-dusk { margin-top: 2px; color: var(--rf-gold); }
.rf-hud-switches { margin-top: 2px; white-space: pre-line; }
.rf-hud-note { margin-top: 2px; }
.rf-hud-hint { margin-top: 8px; color: var(--rf-soft); }
.rf-hud-refused { margin-top: 6px; color: var(--rf-red); }
.rf-hud-good { margin-top: 6px; color: var(--rf-gold); }
/* When the panel is too long for the window it scrolls, and its buttons stay in sight. */
.rf-hud-buttons { position: sticky; bottom: -6px; display: flex; gap: 6px; padding: 8px 0 6px; margin-bottom: -6px; background: var(--rf-paper); }
/* On a page held upright the panel lies along the top (panelAcross in sight.ts): whose turn, the clock and the offers come first, a line each, and the rest scrolls between them and the buttons. */
.rf-upright .tw-dock-top-right { max-width: none; }
.rf-upright .rf-hud:not([hidden]) { display: grid; grid-template: minmax(0, 1fr) auto / auto 1fr; column-gap: 6px; max-height: var(--rf-hud-height); overflow: hidden; }
.rf-upright .rf-hud-words { grid-column: 1 / 3; display: flex; flex-wrap: wrap; align-content: flex-start; column-gap: 8px; overflow-y: auto; }
.rf-upright .rf-hud-words > * { flex: 0 0 100%; order: 5; margin-top: 2px; }
.rf-upright .rf-hud-words :is(.rf-hud-top, .rf-hud-title) { display: contents; }
.rf-upright .rf-hud-words > .rf-hud-status { order: 1; flex: 1 1 calc(100% - 110px); margin: 0; align-self: center; }
.rf-upright .rf-hud-clock { order: 1; }
.rf-upright .rf-hud-move { order: 2; color: var(--rf-soft); }
.rf-upright .rf-hud-words > .rf-hud-you { order: 2; flex: 0 1 auto; margin: 0; }
.rf-upright .rf-hud-you .rf-hud-side { display: none; }
.rf-upright .rf-hud-words > :is(.rf-hud-refused, .rf-hud-good) { order: 3; }
.rf-upright .rf-hud-words > .rf-hud-offers { order: 4; gap: 2px; }
.rf-upright .rf-hud-offers li.leads { outline-offset: -2px; }
.rf-upright .rf-hud-offers li { grid-template-columns: 12px auto minmax(0, 1fr) auto; padding: 1px 6px; line-height: 1.25; }
.rf-upright .rf-hud .rf-hud-offers .rf-hud-by { grid-area: 1 / 3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* The reader's own offer and the leading one come first, since the rest may be out of sight. */
.rf-upright .rf-hud-offers li.leads { order: -1; }
.rf-upright .rf-hud-offers li.mine { order: -2; }
.rf-upright .rf-hud-offers .rf-hud-weight { grid-area: 1 / 4; }
.rf-upright .rf-hud-name { order: 6; color: var(--rf-soft); }
.rf-upright .rf-hud :is(.rf-hud-buttons, .rf-wheel) { margin: 0; padding: 4px 0 0; line-height: 1.35; }
/* The open wheel needs more room than that, and is soon closed again. */
.rf-upright .rf-hud:has(.rf-wheel-ring:not([hidden])) { max-height: calc(var(--rf-hud-height) + 120px); }
.rf-upright .rf-hud-extras:has(.rf-wheel-ring:not([hidden])) { grid-column: 1 / 3; }
`;

/** Puts the content into the HUD's element. Text only: names come from players. */
export function renderHud(root: HTMLElement, content: HudContent, told: string, good: boolean): void {
  const el = (tag: string, className: string, text = '', ...children: HTMLElement[]): HTMLElement => {
    const e = document.createElement(tag);
    e.className = className;
    if (text !== '') e.textContent = text;
    e.append(...children);
    return e;
  };
  /** A side's letter: Chalk's dark on a light round, Soot's light on a dark square. */
  const letter = (side: chess.Side): HTMLElement => el('span', `rf-hud-side ${side}`, SIDE_LETTERS[side]);
  root.classList.toggle('crowded', isCrowded(content.offers));
  const clock = el('span', 'rf-hud-clock');
  showClock(clock, { seconds: content.seconds, sand: content.sand, low: isLow(content) });
  root.replaceChildren(
    el('div', 'rf-hud-top', '', el('span', 'rf-hud-title', '', el('span', 'rf-hud-name', content.title), ...(content.move === '' ? [] : [el('span', 'rf-hud-move', content.move)])), clock),
    ...(content.you === null ? [] : [el('div', 'rf-hud-you', content.youAre, letter(content.you))]),
    el('div', `rf-hud-status ${content.side ?? ''}`, '', ...(content.side === null ? [] : [letter(content.side)]), el('span', '', content.status)),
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
          [o.mine ? 'mine' : '', o.place].join(' ').trim(),
          '',
          el('span', 'rf-hud-number', String(o.number)),
          el('span', '', o.text),
          el('span', 'rf-hud-weight', o.place === '' ? String(o.weight) : `${o.place} ${o.weight}`),
          el('span', 'rf-hud-by', `${o.mine ? 'your back; ' : ''}offered by ${o.by}${o.moved === '' ? '' : `, ${o.moved}`}${o.backers === '' ? '' : `${o.moved === '' ? ',' : ';'} backed by ${o.backers}`}`),
        ),
      ),
    ),
    ...(content.hint === '' ? [] : [el('div', 'rf-hud-hint', content.hint)]),
    ...(told === '' ? [] : [el('div', good ? 'rf-hud-good' : 'rf-hud-refused', told)]),
  );
}

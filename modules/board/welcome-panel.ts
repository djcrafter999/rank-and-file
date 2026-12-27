import type { ComponentValue } from '@flagstone-engine/sim';
import type { Point } from './layout.ts';
import { button } from './roster.ts';
import { type BoardDef, type Noticeboard, SIDE_NAMES } from './shared.ts';

type Notices = ComponentValue<typeof Noticeboard>['boards'];

/** A key and what it does, for the welcome panel's list. */
export interface KeyHelp {
  readonly key: string;
  readonly does: string;
}

/** How to play, in full (docs/story.md, Panels). */
export const WELCOME = [
  'Stand on a marked square to take that piece.',
  "On your side's turn, click a piece and a square to offer a move, or press a number to back one.",
  'When the glass runs out, the best-backed move is played.',
] as const;

/** Where to find the panel once it is closed. */
const AGAIN = 'To read this again, click the noticeboard at the crossroads, or press E beside it.';

/** The keys of the board module. Other modules add their own. */
export const BOARD_KEYS: readonly KeyHelp[] = [
  { key: 'Arrows', does: 'Walk; so do W A S D and a click' },
  { key: 'Space', does: 'Your marker: arrows move it, Space clicks' },
  { key: '1 to 9', does: 'Back an offer' },
  { key: 'B', does: 'Step in for a statue' },
  { key: 'R', does: 'Players, white flag, leave' },
  { key: 'E', does: 'Open what stands near you' },
  { key: 'Esc', does: 'Close a window, put the marker away' },
  { key: 'C', does: 'Fold the chat away' },
  { key: 'Enter', does: 'Chat' },
];

/** What the welcome panel says (`rank-and-file:panel_welcome`), as plain data, so tests can read it without a page. */
export interface WelcomeContent {
  /** The boards to join first: where somebody waits, then the nearest. The rest follow. */
  readonly boards: readonly {
    readonly name: string;
    readonly doing: string;
    readonly open: boolean;
    /** The way to its gate from where the reader stands, such as "31 steps west, 13 north". */
    readonly way: string;
    readonly gate: Point;
  }[];
  readonly keys: readonly KeyHelp[];
}

/** How to get from one tile to another, in words. */
export function wayTo(from: Point, to: Point): string {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const legs = [
    { steps: Math.abs(dx), way: dx < 0 ? 'west' : 'east' },
    { steps: Math.abs(dy), way: dy < 0 ? 'north' : 'south' },
  ].filter((leg) => leg.steps > 0).sort((a, b) => b.steps - a.steps);
  const [first, second] = legs;
  if (first === undefined) return 'You are at its gate';
  return `${first.steps} ${first.steps === 1 ? 'step' : 'steps'} ${first.way}${second === undefined ? '' : `, ${second.steps} ${second.way}`}`;
}

export function welcomeContent(notices: Notices, defs: ReadonlyMap<string, BoardDef>, keys: readonly KeyHelp[], from: Point): WelcomeContent {
  const isOpen = ({ now }: Notices[number]): boolean => now === 'gathering' || now === 'countdown';
  const far = ({ gate }: Notices[number]): number => Math.abs(gate.x - from.x) + Math.abs(gate.y - from.y);
  const rank = (n: Notices[number]): number => (!isOpen(n) ? 2 : n.players.chalk + n.players.soot > 0 ? 0 : 1);
  const doing = ({ board, now, players }: Notices[number]): string => {
    switch (now) {
      case 'gathering':
        return `Gathering: ${SIDE_NAMES.chalk} ${players.chalk} of ${defs.get(board)?.minimum ?? 1}, ${SIDE_NAMES.soot} ${players.soot} of ${defs.get(board)?.minimum ?? 1}`;
      case 'countdown':
        return 'About to start';
      case 'match':
        return `Match on: ${SIDE_NAMES.chalk} ${players.chalk}, ${SIDE_NAMES.soot} ${players.soot}`;
      case 'finished':
        return 'Just finished';
    }
  };
  return {
    boards: [...notices]
      .sort((a, b) => rank(a) - rank(b) || far(a) - far(b))
      .map((n) => ({ name: defs.get(n.board)?.name ?? n.board, doing: doing(n), open: isOpen(n), way: wayTo(from, n.gate), gate: n.gate })),
    keys,
  };
}

const STYLE = `
.rf-welcome { width: 700px; max-width: 88vw; max-height: 80vh; overflow-y: auto; font: 14px/1.5 system-ui, sans-serif; color: var(--rf-ink); }
.rf-welcome-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.rf-welcome-steps svg { display: block; width: 96px; height: 64px; margin: 0 auto 4px; }
.rf-welcome-lists { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 10px; line-height: 1.35; }
.rf-welcome-heading { font-weight: 700; margin-bottom: 2px; }
.rf-welcome-row { border-top: 1px solid var(--rf-line); padding: 2px 0; }
.rf-welcome-soft { color: var(--rf-soft); }
.rf-welcome-again { margin-top: 6px; }
.rf-welcome-open { color: var(--rf-green); }
.rf-welcome-board { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 0 8px; }
.rf-welcome-key { display: grid; grid-template-columns: 62px 1fr; }
.rf-welcome-key > :first-child { color: var(--rf-gold); font-weight: 700; }
/* On a narrow page the steps and the lists stand one under the other. */
@media (max-width: 640px) { .rf-welcome-steps, .rf-welcome-lists { grid-template-columns: 1fr; } .rf-welcome-steps svg { display: none; } }
@media (max-height: 640px) { .rf-welcome-steps svg { display: none; } .rf-welcome-key { padding: 0; } .rf-welcome-lists { margin-top: 6px; } }
`;

const SQUARES = `<rect width="96" height="64" fill="#66798b"/><path d="M0 0h32v32H0zM64 0h32v32H64zM32 32h32v32H32z" fill="#eee2c4"/>`;
const VILLAGER = (x: number, y: number): string =>
  `<rect x="${x - 6}" y="${y - 12}" width="12" height="9" fill="#f0c89e"/><rect x="${x - 7}" y="${y - 3}" width="14" height="13" fill="#7b5a8a"/>`;
const ARROW = `<path d="M48 48V14m-7 8 7-9 7 9" fill="none" stroke="#f2c14e" stroke-width="5"/>`;
/** One picture for each sentence: a marked square, an offer with its number, and the piece on its new square. */
const PICTURES = [
  `${SQUARES}<rect x="34" y="34" width="28" height="28" fill="none" stroke="#5b9bd5" stroke-width="3"/>${VILLAGER(48, 50)}`,
  `${SQUARES}${VILLAGER(48, 50)}${ARROW}<circle cx="70" cy="30" r="10" fill="#b87a3a" stroke="#1c1a16" stroke-width="2"/><text x="70" y="35" font-size="14" font-weight="700" text-anchor="middle" fill="#1c1a16">1</text>`,
  `${SQUARES}<path d="M32 0h32v64H32z" fill="#f2c14e" opacity=".35"/>${VILLAGER(48, 18)}`,
] as const;

/** The welcome panel on the page. */
export class WelcomePanel {
  private readonly walk: (gate: Point) => void;
  private lists: HTMLElement | undefined;
  private shown = '';

  /** `walk` sets the player off to a board's gate. */
  constructor(walk: (gate: Point) => void) {
    this.walk = walk;
  }

  mount(el: HTMLElement): void {
    const style = document.createElement('style');
    style.textContent = STYLE;
    const root = document.createElement('div');
    root.className = 'rf-welcome';
    const steps = document.createElement('div');
    steps.className = 'rf-welcome-steps';
    for (const [i, sentence] of WELCOME.entries()) {
      const step = document.createElement('div');
      step.innerHTML = `<svg viewBox="0 0 96 64" aria-hidden="true">${PICTURES[i] ?? ''}</svg>`;
      step.append(sentence);
      steps.append(step);
    }
    this.lists = document.createElement('div');
    this.lists.className = 'rf-welcome-lists';
    const again = document.createElement('div');
    again.className = 'rf-welcome-soft rf-welcome-again';
    again.textContent = AGAIN;
    root.append(steps, this.lists, again);
    el.append(style, root);
    this.shown = '';
  }

  /** The page is only touched when something changed. */
  show(content: WelcomeContent): void {
    const next = JSON.stringify(content);
    if (this.lists === undefined || next === this.shown) return;
    this.shown = next;
    const el = (className: string, text: string, ...children: HTMLElement[]): HTMLElement => {
      const e = document.createElement('div');
      e.className = className;
      e.textContent = text;
      e.append(...children);
      return e;
    };
    this.lists.replaceChildren(
      el(
        '',
        '',
        el('rf-welcome-heading', 'The boards'),
        ...content.boards.map((b) =>
          el(
            'rf-welcome-row rf-welcome-board',
            '',
            el('', '', el('', b.name), el(b.open ? 'rf-welcome-open' : 'rf-welcome-soft', b.doing), el('rf-welcome-soft', b.way)),
            button('Walk there', () => this.walk(b.gate)),
          ),
        ),
      ),
      el(
        '',
        '',
        el('rf-welcome-heading', 'Keys'),
        ...content.keys.map((k) => el('rf-welcome-row rf-welcome-key', '', el('', k.key), el('', k.does))),
      ),
    );
  }
}

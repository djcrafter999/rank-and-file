import type { ComponentValue } from '@flagstone-engine/sim';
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

/** The keys of the board module. Other modules add their own. */
export const BOARD_KEYS: readonly KeyHelp[] = [
  { key: '1 to 9', does: 'Back an offer' },
  { key: 'B', does: 'Step in for a statue' },
  { key: 'R', does: 'Players, white flag, leave' },
  { key: 'C', does: 'Fold the chat away' },
];

/** What the welcome panel says (`rank-and-file:panel_welcome`), as plain data, so tests can read it without a page. */
export interface WelcomeContent {
  readonly boards: readonly { readonly name: string; readonly doing: string; readonly open: boolean }[];
  readonly keys: readonly KeyHelp[];
}

export function welcomeContent(notices: Notices, defs: ReadonlyMap<string, BoardDef>, keys: readonly KeyHelp[]): WelcomeContent {
  const doing = ({ board, now, seated }: Notices[number]): string => {
    switch (now) {
      case 'gathering':
        return `Gathering, ${defs.get(board)?.minimum ?? 1} a side to start`;
      case 'countdown':
        return 'About to start';
      case 'match':
        return `Match on: ${SIDE_NAMES.chalk} ${seated.chalk}, ${SIDE_NAMES.soot} ${seated.soot}`;
      case 'finished':
        return 'Just finished';
    }
  };
  return {
    boards: notices.map((n) => ({ name: defs.get(n.board)?.name ?? n.board, doing: doing(n), open: n.now === 'gathering' || n.now === 'countdown' })),
    keys,
  };
}

const STYLE = `
.rf-welcome { width: 560px; max-width: 85vw; max-height: 75vh; overflow-y: auto; font: 14px/1.5 system-ui, sans-serif; color: var(--rf-ink); }
.rf-welcome-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.rf-welcome-steps svg { display: block; width: 96px; height: 64px; margin: 0 auto 4px; }
.rf-welcome-lists { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 12px; }
.rf-welcome-heading { font-weight: 700; margin-bottom: 2px; }
.rf-welcome-row { border-top: 1px solid var(--rf-line); padding: 2px 0; }
.rf-welcome-soft { color: var(--rf-soft); }
.rf-welcome-open { color: var(--rf-green); }
.rf-welcome-key { display: grid; grid-template-columns: 62px 1fr; }
.rf-welcome-key > :first-child { color: var(--rf-gold); font-weight: 700; }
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
  private lists: HTMLElement | undefined;
  private shown = '';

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
    root.append(steps, this.lists);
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
        ...content.boards.map((b) => el('rf-welcome-row', '', el('', b.name), el(b.open ? 'rf-welcome-open' : 'rf-welcome-soft', b.doing))),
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

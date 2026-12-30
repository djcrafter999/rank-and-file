import { KEPT } from './theme.ts';
import type { ComponentValue } from '@flagstone-engine/sim';
import * as chess from '../chess/rules.ts';
import { SIDE_NAMES } from './hud.ts';
import type { Switches } from './shared.ts';
import { type BoardView, isRunning } from './view.ts';

/** What the Players panel says (`rank-and-file:panel_roster`), as plain data, so tests can read it without a page. */
export interface RosterContent {
  readonly sides: readonly {
    readonly side: chess.Side;
    readonly heading: string;
    readonly dithers: string;
    readonly players: readonly { readonly name: string; readonly piece: string; readonly tags: readonly string[] }[];
    /** Pieces no player has. */
    readonly statues: string;
  }[];
  /** This player's switches, or null if they are not seated here. */
  readonly mine: ComponentValue<typeof Switches> | null;
}

export function rosterContent(input: {
  readonly view: BoardView;
  readonly names: Readonly<Record<chess.Kind, string>>;
  readonly forfeitAt: number;
  readonly switches: ComponentValue<typeof Switches> | undefined;
  /** What other modules say of a player, such as a title. */
  readonly tags?: (name: string) => readonly string[];
}): RosterContent {
  const { view, names, forfeitAt, switches, tags = () => [] } = input;
  const { state, position, players } = view;
  const running = isRunning(state.phase);
  return {
    sides: (['chalk', 'soot'] as const).map((side) => {
      const seated = players.filter((p) => p.side === side);
      const pieces = position.squares.filter((p) => p?.side === side).length;
      const statues = pieces - seated.filter((p) => p.square !== null).length;
      return {
        side,
        heading: SIDE_NAMES[side],
        dithers: `Dither marks: ${state.dithers[side]} of ${forfeitAt}`,
        players: seated.map(({ name, square }) => {
          const piece = square === null ? null : position.squares[chess.parseSquare(square) ?? 0];
          return { name, piece: square === null ? 'on the bench' : `${piece ? names[piece.kind] : '?'} on ${square}`, tags: tags(name) };
        }),
        statues: !running ? 'No match is running.' : `${statues} ${statues === 1 ? 'statue' : 'statues'}`,
      };
    }),
    mine: running ? (switches ?? null) : null,
  };
}

/** A button that gives the keyboard back to the game once it is pressed. */
export function button(text: string, press: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'rf-button';
  b.textContent = text;
  b.addEventListener('click', () => {
    b.blur();
    press();
  });
  return b;
}

const STYLE = `
.rf-roster { width: min(390px, 100vw - 48px); max-width: 100%; font: 13px/1.4 system-ui, sans-serif; color: var(--rf-ink); }
.rf-roster-sides { display: grid; grid-template-columns: 1fr 1fr; align-content: start; gap: 12px; }
.rf-roster-heading { font-weight: 700; }
.rf-roster-heading.chalk { color: var(--rf-chalk); }
.rf-roster-heading.soot { color: var(--rf-soot); }
.rf-roster-player { display: flex; justify-content: space-between; gap: 8px; }
.rf-roster-name { overflow-wrap: anywhere; }
.rf-roster-player > .rf-roster-soft { white-space: nowrap; }
.rf-roster-tag { color: var(--rf-gold); }
.rf-roster-soft { color: var(--rf-soft); }
.rf-roster-about { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--rf-line); }
/* In a small window all of this scrolls, and the buttons stay in sight. */
.rf-roster-mine { ${KEPT} }
.rf-roster-buttons { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.rf-roster [hidden] { display: none; }
`;

/** The Players panel on the page. Its buttons stay in place while the lists above them change. */
export class RosterPanel {
  private readonly host: { flip(which: 'flag' | 'shake', on: boolean): void; leave(): void };
  private shown = '';
  private content: RosterContent | null = null;
  private parts:
    | {
        readonly sides: HTMLElement;
        readonly words: HTMLElement;
        readonly mine: HTMLElement;
        readonly flag: HTMLButtonElement;
        readonly shake: HTMLButtonElement;
        readonly ask: HTMLElement;
      }
    | undefined;

  constructor(host: RosterPanel['host']) {
    this.host = host;
  }

  mount(el: HTMLElement): void {
    const make = (className: string, ...children: (HTMLElement | string)[]): HTMLElement => {
      const e = document.createElement('div');
      e.className = className;
      e.append(...children);
      return e;
    };
    const style = document.createElement('style');
    style.textContent = STYLE;
    const flip = (which: 'flag' | 'shake') => () => this.host.flip(which, !(this.content?.mine?.[which] ?? false));
    const flag = button('White flag', flip('flag'));
    const shake = button('Shake hands', flip('shake'));
    const ask = make(
      '',
      make('rf-roster-soft', 'Leave the match? Your piece becomes a statue.'),
      make(
        'rf-roster-buttons',
        button('Yes, leave', () => {
          ask.hidden = true;
          this.host.leave();
        }),
        button('Stay', () => {
          ask.hidden = true;
        }),
      ),
    );
    ask.hidden = true;
    const leave = button('Leave match', () => {
      ask.hidden = false;
    });
    const about = 'More than half of your side flying the white flag resigns. More than half of both sides shaking hands is a draw.';
    const words = make('rf-roster-about rf-roster-soft', about);
    const mine = make('rf-roster-mine', make('rf-roster-buttons', flag, shake, leave), ask);
    const sides = make('rf-roster-sides');
    el.append(style, make('rf-roster', sides, words, mine));
    this.parts = { sides, words, mine, flag, shake, ask };
    this.shown = '';
  }

  /** Shows the content, or a line that no board is near. The page is only touched when something changed. */
  show(content: RosterContent | null): void {
    const { parts } = this;
    const next = JSON.stringify(content);
    if (parts === undefined || next === this.shown) return;
    this.shown = next;
    this.content = content;
    const el = (className: string, text: string, ...children: HTMLElement[]): HTMLElement => {
      const e = document.createElement('div');
      e.className = className;
      e.textContent = text;
      e.append(...children);
      return e;
    };
    // Text only: names come from players.
    parts.sides.replaceChildren(
      ...(content === null
        ? [el('rf-roster-soft', 'You are not near a board.')]
        : content.sides.map(({ side, heading, dithers, players, statues }) =>
            el(
              '',
              '',
              el(`rf-roster-heading ${side}`, heading),
              el('rf-roster-soft', dithers),
              ...players.map((p) => el('rf-roster-player', '', el('rf-roster-name', p.name, ...p.tags.map((t) => el('rf-roster-tag', t))), el('rf-roster-soft', p.piece))),
              el('rf-roster-soft', statues),
            ),
          )),
    );
    const mine = content?.mine ?? null;
    parts.mine.hidden = parts.words.hidden = mine === null;
    if (mine === null) parts.ask.hidden = true;
    parts.flag.classList.toggle('on', mine?.flag === true);
    parts.shake.classList.toggle('on', mine?.shake === true);
    parts.flag.setAttribute('aria-pressed', String(mine?.flag === true));
    parts.shake.setAttribute('aria-pressed', String(mine?.shake === true));
  }
}

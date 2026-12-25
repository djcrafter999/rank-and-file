import type { HudContent } from '../board/hud.ts';
import { button } from '../board/roster.ts';
import { type ClockContent, showClock } from '../board/sandglass.ts';
import type { BoardView } from '../board/view.ts';
import * as chess from '../chess/rules.ts';
import { type LongGameDef, type Village, VILLAGE_IDS, VILLAGES } from './shared.ts';

/** The village question, in full (docs/story.md, Panels). */
export const QUESTION =
  "Which lane did you come down? Upper Cross plays Chalk. Nether Cross plays Soot. You don't get to change your mind; nobody here ever has.";

/** What the Long Game's panel says (`rank-and-file:panel_longgame`), as plain data, so tests can read it without a page. */
export interface LongGameContent {
  readonly history: string;
  /** The village question and its answers, until the character has chosen (R39). */
  readonly question: { readonly text: string; readonly answers: readonly { readonly village: Village; readonly label: string }[] } | null;
  /** Whom this player speaks for. */
  readonly you: string;
  /** Whose turn it is. */
  readonly status: string;
  /** The board from the top row down: a piece's letter (capital for Chalk), or a space. */
  readonly rows: readonly string[];
  /** The squares of the last move. */
  readonly last: readonly string[];
  readonly offers: HudContent['offers'];
  /** The game has ended and the next has not begun. */
  readonly over: boolean;
  /** Whether this player may back an offer now. */
  readonly mayBack: boolean;
}

export function longGameContent(input: {
  readonly def: LongGameDef;
  readonly village: Village | null;
  /** What the turn panel says; the two agree. */
  readonly hud: HudContent;
  readonly view: BoardView;
}): LongGameContent {
  const { def, village, hud, view } = input;
  const [board = ''] = chess.writePosition(view.position).split(' ');
  const { lastMove } = view.state;
  return {
    history: def.history,
    question: village === null ? { text: QUESTION, answers: VILLAGE_IDS.map((id) => ({ village: id, label: VILLAGES[id].name })) } : null,
    you: village === null ? '' : `You are of ${VILLAGES[village].name}, and speak for ${VILLAGES[village].side === 'chalk' ? 'Chalk' : 'Soot'}.`,
    status: hud.status,
    rows: board.split('/').map((row) => row.replace(/\d/g, (n) => ' '.repeat(Number(n)))),
    last: lastMove === null ? [] : [lastMove.from, lastMove.to],
    offers: hud.offers,
    over: view.state.result !== null,
    mayBack: view.state.result === null && village !== null && VILLAGES[village].side === view.position.toMove,
  };
}

/** The small board's squares and figures: every figure is at least 3 to 1 on either square (`tests/theme.test.ts`). */
export const STONES = { light: '#8f9089', dark: '#6e7577', chalk: '#ffffff', soot: '#17140f' } as const;

const STYLE = `
.rf-long { width: 300px; max-width: 80vw; max-height: 80vh; overflow-y: auto; font: 14px/1.45 system-ui, sans-serif; color: var(--rf-ink); }
.rf-long-history { font-style: italic; }
.rf-long-question { margin-top: 8px; }
.rf-long-answers { display: flex; gap: 8px; margin-top: 8px; }
.rf-long-answers .rf-button { flex: 1; padding: 8px 10px; font-weight: 700; }
.rf-long-soft { color: var(--rf-soft); }
.rf-long-you { margin-top: 6px; }
.rf-long-top { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
.rf-long-status { font-size: 16px; font-weight: 700; }
.rf-long-board { display: grid; grid-template-columns: repeat(8, 24px); width: 192px; margin: 6px auto; border: 1px solid var(--rf-soft); }
.rf-long-square { width: 24px; height: 24px; font: 19px/24px 'DejaVu Sans', 'Segoe UI Symbol', 'Apple Symbols', sans-serif; text-align: center; background: ${STONES.light}; color: ${STONES.soot}; }
.rf-long-square.dark { background: ${STONES.dark}; }
.rf-long-square.last { box-shadow: inset 0 0 0 2px #f2c14e, inset 0 0 0 3px ${STONES.soot}; }
.rf-long-square.chalk { color: ${STONES.chalk}; text-shadow: 0 0 2px #17140f, 0 0 2px #17140f; }
.rf-long-offer { display: grid; grid-template-columns: 18px 1fr auto auto; gap: 8px; align-items: center; margin-top: 3px; padding: 3px 6px;
  border-radius: 4px; background: var(--rf-tint); }
.rf-long-offer.leads { outline: 2px solid var(--rf-ink); outline-offset: -2px; }
.rf-long-offer.mine { background: var(--rf-mine); }
.rf-long-offer .rf-button { padding: 2px 8px; }
.rf-long-count { font-weight: 700; }
.rf-long-told { margin-top: 6px; color: var(--rf-red); }
`;

/** Filled chess figures, by letter. The selector after each asks for text, not an emoji. */
const FIGURES: Readonly<Record<string, string>> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

export interface PanelActions {
  choose(village: Village): void;
  back(offer: number): void;
}

/** The Long Game's panel on the page. */
export class LongGamePanel {
  private root: HTMLElement | undefined;
  private clock: HTMLElement | undefined;
  private shown = '';
  private readonly actions: PanelActions;

  constructor(actions: PanelActions) {
    this.actions = actions;
  }

  mount(el: HTMLElement): void {
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.root = document.createElement('div');
    this.root.className = 'rf-long';
    el.append(style, this.root);
    this.shown = '';
  }

  /** Shows the content. The clock changes on its own, so that no button is replaced under a click. */
  show(content: LongGameContent, clock: ClockContent, told: string): void {
    const next = JSON.stringify([content, told]);
    if (this.root === undefined) return;
    if (next !== this.shown) {
      this.shown = next;
      this.render(this.root, content, told);
    }
    if (this.clock !== undefined) showClock(this.clock, clock);
  }

  private render(root: HTMLElement, content: LongGameContent, told: string): void {
    const el = (className: string, text: string, ...children: HTMLElement[]): HTMLElement => {
      const e = document.createElement('div');
      e.className = className;
      e.textContent = text;
      e.append(...children);
      return e;
    };
    const { question } = content;
    this.clock = el('rf-long-clock', '');
    const squares = content.rows.flatMap((row, y) =>
      [...row].map((letter, x) => {
        const side = letter === ' ' ? '' : letter === letter.toUpperCase() ? 'chalk' : 'soot';
        const last = content.last.includes(`${'abcdefgh'[x]}${8 - y}`) ? 'last' : '';
        const figure = FIGURES[letter.toLowerCase()];
        return el(`rf-long-square ${(x + y) % 2 === 1 ? 'dark' : ''} ${side} ${last}`, figure === undefined ? '' : `${figure}\uFE0E`);
      }),
    );
    const offers = content.offers.map((o) =>
      el(
        `rf-long-offer ${o.mine ? 'mine' : ''} ${o.place}`,
        '',
        el('rf-long-count', String(o.number)),
        el('', o.text, el('rf-long-soft', `${o.mine ? 'your back; ' : ''}offered by ${o.by}`)),
        el('rf-long-count', `${o.place === '' ? '' : `${o.place}, `}${o.weight} ${o.weight === 1 ? 'back' : 'backs'}`),
        ...(content.mayBack && !o.mine ? [button('Back it', () => this.actions.back(o.number))] : []),
      ),
    );
    root.replaceChildren(
      el('rf-long-history', content.history),
      ...(question === null
        ? []
        : [
            el('rf-long-question', question.text),
            el('rf-long-answers', '', ...question.answers.map(({ village, label }) => button(label, () => this.actions.choose(village)))),
          ]),
      ...(content.you === '' ? [] : [el('rf-long-you rf-long-soft', content.you)]),
      el('rf-long-top', '', el('rf-long-status', content.status), this.clock),
      el('rf-long-board', '', ...squares),
      ...(offers.length === 0 && !content.over ? [el('rf-long-soft', 'Nobody has offered a move yet.')] : offers),
      ...(told === '' ? [] : [el('rf-long-told', told)]),
    );
  }
}

import { KEPT } from './theme.ts';
import { button } from './roster.ts';
import type { BoardConfig, BoardDef } from './shared.ts';

/** One page of the rules panel (`rank-and-file:panel_rules`). Each line restates rules of docs/design.md, or, with none named, its Systems. */
export interface RulesPage {
  readonly title: string;
  readonly lines: readonly { readonly rules: readonly string[]; readonly text: string }[];
}

const seconds = (ms: number): string => `${ms / 1000} seconds`;

/** What is different on a small board (R36). It comes first there. */
const SMALL_BOARD: RulesPage = {
  title: 'The small board',
  lines: [
    {
      rules: ['R36'],
      text: 'This board has 6 by 6 squares, and the game on it is called Los Alamos chess. Behind the pawns stand a rook, a knight, the queen, the king, a knight and a rook.',
    },
    { rules: ['R36'], text: 'There are no bishops. Pawns step one square and never two, so nobody takes en passant, and nobody castles.' },
    { rules: ['R36'], text: 'A pawn that gets across becomes a queen, a rook or a knight.' },
  ],
};

/** The voting rules in the Umpire's voice, with the numbers of the board they stand at. */
export function rulesPages(def: Pick<BoardDef, 'clockMs' | 'duskMoves' | 'minimum' | 'variant'>, config: BoardConfig): RulesPage[] {
  const small = def.variant === 'los_alamos';
  return [
    ...(small ? [SMALL_BOARD] : []),
    {
      title: 'Taking a piece',
      lines: [
        {
          rules: ['R2', 'R3'],
          text: `Stand on a marked square and you are that piece. With ${def.minimum} on each side I count ${seconds(config.countdownMs)}, and then the rope goes up; empty squares get a statue.`,
        },
        { rules: ['R4'], text: 'A piece does not walk. It is carried when its move is played, and not before.' },
      ],
    },
    {
      title: 'Offers and backs',
      lines: [
        {
          rules: ['R7'],
          text: `On your side's turn, offer any legal move of any of your side's pieces. That is ${config.offersPerPlayer} offers each and ${config.offersPerTurn} in all, and there is no taking them back.`,
        },
        { rules: ['R8'], text: 'You have one back. Put it on the offer you like, and move it as often as you change your mind.' },
        {
          rules: [],
          text: "Everyone near the board sees the offers and what they weigh, and that means the other side too. Only your own side sees who backs what.",
        },
        { rules: ['R9'], text: 'A back counts 1. It counts 2 if the offer moves you, since it is your neck.' },
      ],
    },
    {
      title: 'The clock and ties',
      lines: [
        { rules: ['R6'], text: `Each turn on this board lasts ${seconds(def.clockMs)}. The glass is turned afresh for each side.` },
        {
          rules: ['R10'],
          text: `If more than half of your side backs one offer, I play it at once. I count heads for that, not weight, and never in the first ${seconds(config.earlyPlayMs)}.`,
        },
        {
          rules: ['R11'],
          text: 'When the glass runs out, the heaviest offer is played. A tie goes to the offer backed by the piece it moves, and then to the earliest.',
        },
        {
          rules: ['R13'],
          text: `If only one move is legal, I play it after ${seconds(config.forcedMoveMs)}. There is nothing to vote on.`,
        },
        {
          rules: ['R14'],
          text: `A move takes ${seconds(config.playMs)} to play, and nobody offers or backs until it is done. Then the other side's glass is turned.`,
        },
      ],
    },
    {
      title: 'Dithers',
      lines: [
        {
          rules: ['R12'],
          text: `No offer when the glass runs out? Then I move one for you, and your side takes a dither mark; mark number ${config.dithersToForfeit} loses the match.`,
        },
      ],
    },
    {
      title: 'The bench and stepping in',
      lines: [
        {
          rules: ['R24'],
          text: "Taken pieces go to their side's bench and keep their offers and their back. From the bench a back always counts 1.",
        },
        {
          rules: ['R25'],
          text: "From the bench you may take over one of your side's statues, except while a move is being played. Click it and press B; first to ask gets it.",
        },
        {
          rules: ['R26'],
          text: "Come late? Stand on a side's bench and step in for a statue there, but only while none of that side's own players is on the bench.",
        },
        {
          rules: ['R27'],
          text: 'If you leave, a statue takes your square. Come back to the green before the match ends and you are on the bench.',
        },
      ],
    },
    {
      title: 'Flags and handshakes',
      lines: [
        {
          rules: ['R23'],
          text: 'Press R for your two switches. When more than half of a side fly the white flag it resigns, and when more than half of each side offer to shake hands it is a draw.',
        },
      ],
    },
    {
      title: 'Dusk',
      lines: [
        {
          rules: ['R22'],
          text: `After ${def.duskMoves} moves each it is dusk, and I count what is left: queen 9, rook 5, ${small ? '' : 'bishop 3, '}knight 3, pawn 1. The higher count wins on points, and equal counts are a draw.`,
        },
      ],
    },
  ];
}

const STYLE = `
.rf-rules { width: min(400px, 80vw); max-width: 100%; font: 14px/1.5 system-ui, sans-serif; color: var(--rf-ink); }
.rf-rules-title { font-size: 17px; font-weight: 700; margin-bottom: 4px; }
.rf-rules p { margin: 0 0 8px; }
.rf-rules-foot { display: flex; align-items: center; gap: 8px; margin-top: 4px; ${KEPT} }
.rf-rules-foot span { flex: 1; text-align: center; color: var(--rf-soft); }
.rf-rules .rf-button:disabled { opacity: 0.4; cursor: default; }
`;

/** The rules panel on the page: one short page at a time. */
export class RulesPanel {
  private pages: readonly RulesPage[] = [];
  private at = 0;
  private draw: () => void = () => undefined;

  /** Sets the pages, for the board the player is at. */
  show(pages: readonly RulesPage[]): void {
    this.pages = pages;
    this.at = 0;
    this.draw();
  }

  mount(el: HTMLElement): void {
    const style = document.createElement('style');
    style.textContent = STYLE;
    const root = document.createElement('div');
    root.className = 'rf-rules';
    const page = document.createElement('div');
    const foot = document.createElement('div');
    foot.className = 'rf-rules-foot';
    const count = document.createElement('span');
    const turn = (by: number) => () => {
      this.at = Math.min(Math.max(this.at + by, 0), this.pages.length - 1);
      this.draw();
    };
    const [back, next] = [button('Back', turn(-1)), button('Next', turn(1))];
    foot.append(back, count, next);
    root.append(page, foot);
    el.append(style, root);
    this.draw = () => {
      const now = this.pages[this.at];
      const title = document.createElement('div');
      title.className = 'rf-rules-title';
      title.textContent = now?.title ?? '';
      const lines = (now?.lines ?? []).map(({ text }) => {
        const p = document.createElement('p');
        p.textContent = text;
        return p;
      });
      page.replaceChildren(title, ...lines);
      count.textContent = `${this.at + 1} of ${this.pages.length}`;
      back.disabled = this.at === 0;
      next.disabled = this.at >= this.pages.length - 1;
    };
  }
}

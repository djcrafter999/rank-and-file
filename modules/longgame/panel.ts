import { button } from '../board/roster.ts';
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
}

export function longGameContent({ def, village }: { readonly def: LongGameDef; readonly village: Village | null }): LongGameContent {
  return {
    history: def.history,
    question: village === null ? { text: QUESTION, answers: VILLAGE_IDS.map((id) => ({ village: id, label: VILLAGES[id].name })) } : null,
    you: village === null ? '' : `You are of ${VILLAGES[village].name}, and speak for ${VILLAGES[village].side === 'chalk' ? 'Chalk' : 'Soot'}.`,
  };
}

const STYLE = `
.rf-long { width: 340px; max-width: 80vw; max-height: 80vh; overflow-y: auto; font: 14px/1.5 system-ui, sans-serif; color: #f4ecd8; }
.rf-long-history { font-style: italic; }
.rf-long-question { margin-top: 8px; }
.rf-long-answers { display: flex; gap: 8px; margin-top: 8px; }
.rf-long-answers .rf-button { flex: 1; padding: 8px 10px; font-weight: 700; }
.rf-long-you { margin-top: 6px; color: #cbbf9f; }
.rf-long-told { margin-top: 6px; color: #ff8f7d; }
`;

/** The Long Game's panel on the page. */
export class LongGamePanel {
  private root: HTMLElement | undefined;
  private shown = '';
  private readonly choose: (village: Village) => void;

  constructor(choose: (village: Village) => void) {
    this.choose = choose;
  }

  mount(el: HTMLElement): void {
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.root = document.createElement('div');
    this.root.className = 'rf-long';
    el.append(style, this.root);
    this.shown = '';
  }

  /** The page is only touched when something changed, so a button is not replaced under a click. */
  show(content: LongGameContent, told: string): void {
    const next = JSON.stringify([content, told]);
    if (this.root === undefined || next === this.shown) return;
    this.shown = next;
    const el = (className: string, text: string, ...children: HTMLElement[]): HTMLElement => {
      const e = document.createElement('div');
      e.className = className;
      e.textContent = text;
      e.append(...children);
      return e;
    };
    const { question } = content;
    this.root.replaceChildren(
      el('rf-long-history', content.history),
      ...(question === null
        ? []
        : [
            el('rf-long-question', question.text),
            el('rf-long-answers', '', ...question.answers.map(({ village, label }) => button(label, () => this.choose(village)))),
          ]),
      ...(content.you === '' ? [] : [el('rf-long-you', content.you)]),
      ...(told === '' ? [] : [el('rf-long-told', told)]),
    );
  }
}

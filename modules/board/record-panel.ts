import { VARIANT_SIZE } from '../chess/rules.ts';
import type { BoardRecord, PastResult } from './records.ts';
import { type BoardDef, resultWords } from './shared.ts';

/** What the board record panel says (`rank-and-file:panel_record`), as plain data, so tests can read it without a page. */
export interface RecordContent {
  readonly title: string;
  readonly history: string;
  /** What is played here and how fast. */
  readonly rules: string;
  readonly totals: readonly { readonly name: string; readonly count: number }[];
  /** The last results, newest first. */
  readonly results: readonly { readonly text: string; readonly detail: string }[];
  /** Said in place of the results while there are none. */
  readonly empty: string;
}

const VARIANT_NAMES: Readonly<Record<BoardDef['variant'], string>> = { standard: 'Chess', los_alamos: 'Los Alamos chess' };

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

const detail = ({ moves, players: { chalk, soot } }: PastResult): string =>
  `${count(moves, 'move')}, ${chalk === soot ? `${chalk} a side` : `Chalk ${chalk}, Soot ${soot}`}`;

export function recordContent(def: BoardDef, record: BoardRecord): RecordContent {
  const size = VARIANT_SIZE[def.variant];
  return {
    title: def.name,
    history: def.history,
    rules: `${VARIANT_NAMES[def.variant]} on ${size} by ${size} squares, ${def.clockMs / 1000} seconds a turn.`,
    totals: [
      { name: 'Chalk won', count: record.chalk },
      { name: 'Soot won', count: record.soot },
      { name: 'Drawn', count: record.draws },
    ],
    results: record.results.map((result) => ({ text: resultWords(result), detail: detail(result) })),
    empty: 'No match has ended here yet.',
  };
}

const STYLE = `
.rf-record { width: 340px; max-width: 80vw; max-height: 50vh; overflow-y: auto; font: 14px/1.5 system-ui, sans-serif; color: #f4ecd8; }
.rf-record-title { font-size: 17px; font-weight: 700; }
.rf-record-history { font-style: italic; margin: 2px 0 6px; }
.rf-record-soft { color: #cbbf9f; }
.rf-record-totals { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 10px 0; text-align: center; }
.rf-record-total { background: rgba(255, 255, 255, 0.07); border-radius: 4px; padding: 4px; }
.rf-record-count { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
.rf-record-row { display: flex; justify-content: space-between; gap: 12px; border-top: 1px solid rgba(255, 255, 255, 0.1); padding: 2px 0; }
.rf-record-row > .rf-record-soft { white-space: nowrap; }
`;

/** The board record panel on the page. */
export class RecordPanel {
  private root: HTMLElement | undefined;
  private shown = '';

  mount(el: HTMLElement): void {
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.root = document.createElement('div');
    this.root.className = 'rf-record';
    el.append(style, this.root);
    this.shown = '';
  }

  /** The page is only touched when something changed. */
  show(content: RecordContent): void {
    const next = JSON.stringify(content);
    if (this.root === undefined || next === this.shown) return;
    this.shown = next;
    const el = (className: string, text: string, ...children: HTMLElement[]): HTMLElement => {
      const e = document.createElement('div');
      e.className = className;
      e.textContent = text;
      e.append(...children);
      return e;
    };
    this.root.replaceChildren(
      el('rf-record-title', content.title),
      el('rf-record-history', content.history),
      el('rf-record-soft', content.rules),
      el('rf-record-totals', '', ...content.totals.map((t) => el('rf-record-total', '', el('rf-record-count', String(t.count)), el('rf-record-soft', t.name)))),
      ...(content.results.length === 0
        ? [el('rf-record-soft', content.empty)]
        : content.results.map((r) => el('rf-record-row', '', el('', r.text), el('rf-record-soft', r.detail)))),
    );
  }
}

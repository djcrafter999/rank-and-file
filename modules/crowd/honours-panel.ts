import type { ComponentValue } from '@flagstone-engine/sim';
import { type Honour, HONOURS, type Standing, titleOf, TITLES } from './shared.ts';

/** What the honours panel says (`rank-and-file:panel_honours`), as plain data, so tests can read it without a page. */
export interface HonoursContent {
  readonly title: string;
  /** What the next title takes, or empty with the last one earned. */
  readonly next: string;
  readonly rows: readonly { readonly name: string; readonly count: number }[];
}

export function honoursContent(get: (honour: Honour) => number): HonoursContent {
  const played = get('offers_played');
  const next = TITLES.findLast((t) => t.needs > played);
  return {
    title: titleOf(played) ?? 'No title yet',
    next: next === undefined ? '' : `${next.name} at ${next.needs} offers played. You have ${played}.`,
    rows: (Object.keys(HONOURS) as Honour[]).map((honour) => ({ name: HONOURS[honour], count: get(honour) })),
  };
}

/** What the Players panel says under a name: their title, and the ribbon if they wear it (R34). */
export function tagsOf({ titles, ribbons }: ComponentValue<typeof Standing>, name: string): string[] {
  const ribbon = [ribbons.chalk, ribbons.soot].some((w) => w?.name === name);
  return [...(titles[name] === undefined ? [] : [titles[name]]), ...(ribbon ? ["Caller's ribbon"] : [])];
}

const STYLE = `
.rf-honours { width: 300px; max-height: calc(100vh - 80px); overflow-y: auto; font: 14px/1.5 system-ui, sans-serif; color: var(--rf-ink); }
.rf-honours-title { font-size: 17px; font-weight: 700; color: var(--rf-gold); }
.rf-honours-next { color: var(--rf-soft); margin-bottom: 8px; }
.rf-honours-row { display: flex; justify-content: space-between; border-top: 1px solid var(--rf-line); padding: 2px 0; }
.rf-honours-count { font-weight: 700; font-variant-numeric: tabular-nums; }
`;

/** The honours panel on the page. */
export class HonoursPanel {
  private root: HTMLElement | undefined;
  private shown = '';

  mount(el: HTMLElement): void {
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.root = document.createElement('div');
    this.root.className = 'rf-honours';
    el.append(style, this.root);
    this.shown = '';
  }

  /** The page is only touched when something changed. */
  show(content: HonoursContent): void {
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
      el('rf-honours-title', content.title),
      ...(content.next === '' ? [] : [el('rf-honours-next', content.next)]),
      ...content.rows.map(({ name, count }) => el('rf-honours-row', '', el('', name), el('rf-honours-count', String(count)))),
    );
  }
}

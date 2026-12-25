import { pixels } from './theme.ts';

/** Two brass-capped bulbs, one letter a pixel: `w` wood, `g` glass, `o` where sand can be. */
const GLASS = [
  'wwwwwwwwwww',
  '.gooooooog.',
  '.gooooooog.',
  '.gooooooog.',
  '..gooooog..',
  '...gooog...',
  '....gog....',
  '....gog....',
  '...gooog...',
  '..gooooog..',
  '.gooooooog.',
  '.gooooooog.',
  '.gooooooog.',
  'wwwwwwwwwww',
];
/** Rows of the upper bulb, from its neck up, and of the lower one, from its foot up. */
const UPPER = [6, 5, 4, 3, 2, 1];
const LOWER = [12, 11, 10, 9, 8, 7];

/** The sandglass with this part of its time left, from 1 (all the sand above) to 0: `s` is sand, `t` a grain that falls. */
export function sandglass(left: number): string[] {
  const rows = GLASS.map((row) => [...row]);
  const cells = (bulb: readonly number[]): [number, number][] =>
    // The middle of a row fills before its ends, so the sand lies in a heap.
    bulb.flatMap((y) => [5, 4, 6, 3, 7, 2, 8].filter((x) => rows[y]?.[x] === 'o').map((x): [number, number] => [y, x]));
  const [above, below] = [cells(UPPER), cells(LOWER)];
  const part = Math.min(1, Math.max(0, left));
  // A glass that still runs has a grain left above.
  const sand = part === 0 ? 0 : Math.max(1, Math.round(part * above.length));
  const fill = (into: readonly [number, number][], count: number): void => {
    for (const [y, x] of into.slice(0, count)) (rows[y] ?? [])[x] = 's';
  };
  fill(above, sand);
  fill(below, above.length - sand);
  if (sand > 0) for (const y of [7, 9, 11]) if (rows[y]?.[5] === 'o') (rows[y] ?? [])[5] = 't';
  return rows.map((row) => row.join(''));
}

const COLORS = { w: '#7a4a2a', g: '#8a9aa0', o: '#fbf6e6', s: '#c98a2b', t: '#c98a2b' };
const RED = { ...COLORS, s: '#c8372d', t: '#c8372d' };

/** Seconds as the clock shows them: from 100 on as minutes, or as `1:02:03`. */
export function clockText(seconds: number): string {
  if (seconds < 100) return String(seconds);
  const two = (n: number): string => String(n).padStart(2, '0');
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** What a clock shows: seconds left, what part of the time that is, and whether to show them in red. */
export interface ClockContent {
  readonly seconds: number | null;
  readonly sand: number | null;
  readonly low: boolean;
}

/** Puts a sandglass and the time beside it into an element. */
export function showClock(el: HTMLElement, { seconds, sand, low }: ClockContent): void {
  const next = JSON.stringify([seconds, sand, low]);
  if (el.dataset['shown'] === next) return;
  el.dataset['shown'] = next;
  el.classList.add('rf-clock');
  el.classList.toggle('low', low);
  // The picture is made of the rows above alone; the time is text.
  el.innerHTML = sand === null ? '' : pixels(sandglass(sand), low ? RED : COLORS);
  el.append(seconds === null ? '' : clockText(seconds));
}

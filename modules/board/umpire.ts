import { z } from '@flagstone-engine/schema';

/** Everything the Umpire of a match board has something to say about (docs/content.md, Umpire line sets). */
export const UMPIRE_EVENTS = [
  'gathering_call',
  'countdown_start',
  'countdown_cancelled',
  'match_start',
  'check',
  'capture',
  'promotion',
  'castling',
  'dither',
  'forced_move',
  'point_of_order',
  'early_play',
  'last_ten_seconds',
  'white_flag',
  'handshake',
  'checkmate',
  'stalemate',
  'automatic_draw',
  'dusk_rule',
  'forfeit',
  'abandoned_side',
] as const;
export type UmpireEvent = (typeof UMPIRE_EVENTS)[number];

/** Everything a line set may have lines for: a match board's events, and what only the Long Game's Tallykeeper tells. */
export const LINE_EVENTS = [...UMPIRE_EVENTS, 'move_played', 'no_offer'] as const;
export type LineEvent = (typeof LINE_EVENTS)[number];

/** What a line may leave open, by event: the board, or the Long Game, fills these in. */
export const BLANKS: Readonly<Record<LineEvent, readonly string[]>> = {
  gathering_call: ['board', 'minimum'],
  countdown_start: ['board', 'seconds'],
  countdown_cancelled: ['board', 'side'],
  match_start: ['board', 'side'],
  check: ['side'],
  capture: ['side', 'piece'],
  promotion: ['side', 'piece'],
  castling: ['side'],
  dither: ['side', 'marks', 'limit'],
  forced_move: ['side'],
  point_of_order: ['side', 'seconds'],
  early_play: ['side'],
  last_ten_seconds: ['side'],
  white_flag: ['board', 'winner', 'loser'],
  handshake: ['board'],
  checkmate: ['board', 'winner', 'loser'],
  stalemate: ['board'],
  automatic_draw: ['board', 'why'],
  dusk_rule: ['board', 'result'],
  forfeit: ['board', 'winner', 'loser'],
  abandoned_side: ['board', 'winner', 'loser'],
  move_played: ['side', 'other', 'village', 'piece', 'from', 'to'],
  no_offer: ['side', 'village'],
};

const Line = z.string().min(1).max(160);
const Lines = z.array(Line).min(1);

/** `content/umpire_lines/<name>.json`: an Umpire, and what they say. */
export const UmpireLinesSchema = z
  .strictObject({
    figure: z.string().min(1).describe('The Umpire whose lines these are, as a board names them in `umpire`, or the Long Game in `tallykeeper`.'),
    speaker: z.string().min(1).describe('Shown name.'),
    animation: z.string().min(1).describe('Their picture in the sprite `rank-and-file:umpire`.'),
    lines: z
      .partialRecord(z.enum(LINE_EVENTS), Lines)
      .describe('The lines for each event; one is picked at random. `{side}` and the like are filled in.'),
    draws: z
      .strictObject({ repetition: Line, fifty_moves: Line, material: Line })
      .describe('Why an automatic draw is one: the `{why}` of `automatic_draw`.'),
    dusk: z
      .strictObject({ won: Line, level: Line })
      .optional()
      .describe('How the count at dusk came out: the `{result}` of `dusk_rule`. Only a set with lines for that needs it.'),
  })
  .superRefine((set, ctx) => {
    const check = (path: (string | number)[], line: string, known: readonly string[]): void => {
      for (const [, blank = ''] of line.matchAll(/\{(\w*)\}/g))
        if (!known.includes(blank))
          ctx.addIssue({ code: 'custom', path, message: `{${blank}} is not filled in here. Use ${known.map((k) => `{${k}}`).join(', ') || 'none'}.` });
    };
    for (const event of LINE_EVENTS)
      for (const [i, line] of (set.lines[event] ?? []).entries()) check(['lines', event, i], line, BLANKS[event]);
    for (const [why, line] of Object.entries(set.draws)) check(['draws', why], line, []);
    if (set.dusk === undefined) {
      if (set.lines.dusk_rule !== undefined)
        ctx.addIssue({ code: 'custom', path: ['dusk'], message: 'A set with lines for dusk_rule needs dusk, for their {result}.' });
      return;
    }
    check(['dusk', 'won'], set.dusk.won, ['winner', 'loser']);
    check(['dusk', 'level'], set.dusk.level, []);
  });
export type UmpireLines = z.output<typeof UmpireLinesSchema>;

/** Fills in the blanks of a line. */
export const fillIn = (line: string, words: Readonly<Record<string, string | number>>): string =>
  line.replace(/\{(\w+)\}/g, (blank, name: string) => String(words[name] ?? blank));

/** Breaks a line into rows of about `width` letters, for the words over a figure's head. */
export function rows(text: string, width: number): string {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const last = out.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= width) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out.join('\n');
}

/** Height in tiles of one row of floating words of `size` screen pixels. The type takes up to 1.2 times its size. */
export const rowHeight = (size: number, tileSize: number, zoom: number): number => (size * 1.2) / (tileSize * zoom);
/** The same for 11 pixels at zoom 1. */
const ROW = 0.42;
/** The least space between two lines said, in tiles. */
const GAP = 0.12;
/** How far floating words rise in their time, in tiles. The engine moves all of them at one speed. */
const RISE = 1;

/**
 * The words over one figure's head. Words rise as they float, so what was
 * said earlier has moved up by now. Each new line goes to the lowest place
 * with room for it: under the older lines once they have risen enough, or
 * above them. Lines rise side by side, so what is apart stays apart.
 */
export class Speeches {
  private floating: { readonly from: number; readonly up: number; readonly height: number }[] = [];
  private readonly ms: number;

  /** For words that float for `ms`. */
  constructor(ms: number) {
    this.ms = ms;
  }

  /** Adds words said `now`, in rows of a height in tiles, and gives how many tiles above the usual place they go. */
  add(words: string, now: number, row = ROW): number {
    this.floating = this.floating.filter((s) => s.from + this.ms > now);
    const height = words.split('\n').length * row;
    const taken = this.floating.map((s) => {
      const up = s.up + ((now - s.from) / this.ms) * RISE;
      return { from: up - GAP, to: up + s.height + GAP };
    });
    const free = (up: number): boolean => taken.every((t) => up + height <= t.from || up >= t.to);
    const up = [0, ...taken.map((t) => t.to)].sort((a, b) => a - b).find(free) ?? 0;
    this.floating.push({ from: now, up, height });
    return up;
  }
}

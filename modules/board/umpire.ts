import { z } from '@flagstone-engine/schema';

/** Everything an Umpire has something to say about (docs/content.md, Umpire line sets). */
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

/** What a line may leave open, by event: the board fills these in. */
export const BLANKS: Readonly<Record<UmpireEvent, readonly string[]>> = {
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
};

const Line = z.string().min(1).max(160);
const Lines = z.array(Line).min(1);

/** `content/umpire_lines/<name>.json`: an Umpire, and what they say. */
export const UmpireLinesSchema = z
  .strictObject({
    figure: z.string().min(1).describe('The Umpire whose lines these are, as a board names them in `umpire`.'),
    speaker: z.string().min(1).describe('Shown name.'),
    animation: z.string().min(1).describe('Their picture in the sprite `rank-and-file:umpire`.'),
    lines: z
      .partialRecord(z.enum(UMPIRE_EVENTS), Lines)
      .describe('The lines for each event; one is picked at random. `{side}` and the like are filled in.'),
    draws: z
      .strictObject({ repetition: Line, fifty_moves: Line, material: Line })
      .describe('Why an automatic draw is one: the `{why}` of `automatic_draw`.'),
    dusk: z.strictObject({ won: Line, level: Line }).describe('How the count at dusk came out: the `{result}` of `dusk_rule`.'),
  })
  .superRefine((set, ctx) => {
    const check = (path: (string | number)[], line: string, known: readonly string[]): void => {
      for (const [, blank = ''] of line.matchAll(/\{(\w*)\}/g))
        if (!known.includes(blank))
          ctx.addIssue({ code: 'custom', path, message: `{${blank}} is not filled in here. Use ${known.map((k) => `{${k}}`).join(', ') || 'none'}.` });
    };
    for (const event of UMPIRE_EVENTS)
      for (const [i, line] of (set.lines[event] ?? []).entries()) check(['lines', event, i], line, BLANKS[event]);
    for (const [why, line] of Object.entries(set.draws)) check(['draws', why], line, []);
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

/** Height in tiles of one row of the words over a head. */
const ROW = 0.42;

/** The words over one figure's head, so that a line said while others still float goes above them. */
export class Speeches {
  private floating: { readonly until: number; readonly rows: number }[] = [];

  /** Adds words that float for `ms` from `now`, and gives how many tiles above the usual place they go. */
  add(words: string, now: number, ms: number): number {
    this.floating = this.floating.filter((s) => s.until > now);
    const up = this.floating.reduce((n, s) => n + s.rows, 0) * ROW;
    this.floating.push({ until: now + ms, rows: words.split('\n').length });
    return up;
  }
}

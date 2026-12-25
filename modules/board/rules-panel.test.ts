import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { rulesPages } from './rules-panel.ts';
import { BoardConfigSchema, BoardSchema } from './shared.ts';

const read = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const well = BoardSchema.parse(JSON.parse(read('content/boards/well_dispute.json')));
const pages = rulesPages(well, BoardConfigSchema.parse({}));
const said = (rule: string): string =>
  pages.flatMap((p) => p.lines).filter((l) => l.rules.includes(rule)).map((l) => l.text).join(' ');

describe('the rules panel', () => {
  test('states each of R6 to R14 and R22 to R27 in one or two sentences', () => {
    for (const n of [6, 7, 8, 9, 10, 11, 12, 13, 14, 22, 23, 24, 25, 26, 27]) {
      const text = said(`R${n}`);
      expect(text, `R${n}`).not.toBe('');
      expect(text.match(/[.?!](\s|$)/g)?.length, `R${n}: ${text}`).toBeLessThanOrEqual(2);
    }
  });

  test('has the numbers the game plays by', () => {
    expect(said('R6')).toContain('30 seconds');
    expect(said('R7')).toMatch(/2 offers each and 9 in all/);
    expect(said('R10')).toContain('3 seconds');
    expect(said('R12')).toContain('mark number 3');
    expect(said('R13')).toContain('3 seconds');
    expect(said('R14')).toContain('1.5 seconds');
    expect(said('R22')).toContain('60 moves each');
    // The points are content; the page and `content/pieces` must agree.
    for (const kind of ['queen', 'rook', 'bishop', 'knight', 'pawn'])
      expect(said('R22')).toContain(`${kind} ${JSON.parse(read(`content/pieces/${kind}.json`)).points}`);
  });

  test("a board's own clock and dusk are on its pages", () => {
    const [text] = rulesPages({ ...well, clockMs: 60_000, duskMoves: 40 }, BoardConfigSchema.parse({}))
      .flatMap((p) => p.lines)
      .filter((l) => l.rules.includes('R6'));
    expect(text?.text).toContain('60 seconds');
  });

  test('a small board starts with a page on its own chess, and says nothing of bishops elsewhere', () => {
    const goose = BoardSchema.parse(JSON.parse(read('content/boards/goose_dispute.json')));
    const small = rulesPages(goose, BoardConfigSchema.parse({}));
    expect(small).toHaveLength(pages.length + 1);
    const [first, ...rest] = small;
    const text = first?.lines.map((l) => l.text).join(' ') ?? '';
    expect(first?.lines.every((l) => l.rules.includes('R36'))).toBe(true);
    for (const words of ['6 by 6', 'no bishops', 'one square and never two', 'en passant', 'nobody castles', 'a queen, a rook or a knight'])
      expect(text).toContain(words);
    expect(JSON.stringify(rest)).not.toContain('bishop');
    expect(JSON.stringify(rest)).toContain('40 moves each');
    expect(JSON.stringify(pages)).not.toContain('R36');
  });
});

import { expect, test } from 'vitest';
import { panelAcross, type Sight, sightHint } from './sight.ts';

const TILE = 32;
const WELL = { size: 8, anchor: { x: 20, y: 16 } };
/** The middle of a tile of the enclosure, given as its offset from the anchor. */
const at = ({ anchor }: typeof WELL, x: number, y: number) => ({ x: anchor.x + x + 0.5, y: anchor.y + y + 0.5 });

/** A phone held upright, with the turn panel along the top (its frame, padding and margin take 34) and the chat folded. */
function phone(width: number, height: number): Sight {
  const across = panelAcross({ width, height, tileSize: TILE, zoom: 1 });
  if (across === null) throw new Error('the panel is not along the top');
  const [x, y] = [width / 2 / TILE, height / 2 / TILE];
  return {
    window: { left: -x, top: -y, right: x, bottom: y },
    panel: { left: 8 / TILE - x, top: 8 / TILE - y, right: x - 8 / TILE, bottom: (8 + across.height + 26) / TILE - y },
    chat: null,
    upright: true,
  };
}

test('on a phone held upright the turn panel is above a big board, for a player on any square', () => {
  const { panel } = phone(390, 844);
  // From rank 1 the board's far side is 7.5 tiles up; from any other rank it is lower.
  expect(panel.bottom).toBeLessThanOrEqual(-7.5);
  expect(panelAcross({ width: 390, height: 844, tileSize: TILE, zoom: 1 })).toEqual({ width: 342, height: 144 });
});

test('on a phone the panel gives no advice that needs a keyboard or a bigger window', () => {
  for (const [x, y] of [[1, 1], [8, 8], [4, 5]] as const) expect(sightHint(WELL, at(WELL, x, y), phone(390, 844), false)).toBe('');
  for (const [x, y] of [[1, 11], [8, -2]] as const) expect(sightHint(WELL, at(WELL, x, y), phone(390, 844), true)).toBe('');
});

test('the panel lies along the top only on an upright page with no room beside the board', () => {
  const across = (width: number, height: number) => panelAcross({ width, height, tileSize: TILE, zoom: 1 });
  expect(across(960, 540)).toBeNull();
  expect(across(844, 390)).toBeNull();
  expect(across(1080, 1920)).toBeNull();
  expect(across(768, 1024)).toEqual({ width: 720, height: 234 });
  // Too low to stay above the board: the least height it can do with.
  expect(across(390, 664)).toEqual({ width: 342, height: 100 });
});

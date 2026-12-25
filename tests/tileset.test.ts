import { readFileSync } from 'node:fs';
import { TilesetFileSchema } from '@flagstone-engine/schema';
import { expect, test } from 'vitest';
import { BOARD_TAGS } from '../modules/board/shared.ts';

const file = new URL('../content/tilesets/green_tiles.tileset.json', import.meta.url);
const { tiles } = TilesetFileSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
const HEDGE = '10';

test('rope blocks walking but not sight, and hedge blocks both', () => {
  const rope = Object.values(tiles).find((t) => t.tags.includes(BOARD_TAGS.rope));
  expect(rope).toMatchObject({ blocksMove: true, blocksSight: false });
  expect(tiles[HEDGE]).toMatchObject({ blocksMove: true, blocksSight: true });
});

test('every tag of the board module is on one tile, and only rope blocks', () => {
  for (const tag of Object.values(BOARD_TAGS)) {
    const tagged = Object.values(tiles).filter((t) => t.tags.includes(tag));
    expect(tagged, tag).toHaveLength(1);
    expect(tagged[0]?.blocksMove, tag).toBe(tag === BOARD_TAGS.rope);
  }
});

import type { MapBuilder, MapEditor } from '@flagstone-engine/schema';
import { boardLayout, isDark, localToSquare, type Point } from '../modules/board/layout.ts';

/**
 * Builds the green, `rank-and-file:midsummer_cross`.
 *
 * content/maps/midsummer_cross/ is this script's output. To change the map,
 * edit this script, delete that folder and run:
 *   npx flagstone map script map-scripts/midsummer_cross.ts
 *
 * The Long Game has its rope and nothing inside it until milestone M5.
 */

const T = {
  grass: 'green_tiles/0',
  grassTuft: 'green_tiles/1',
  grassDeep: 'green_tiles/2',
  lane: 'green_tiles/3',
  light: 'green_tiles/4',
  dark: 'green_tiles/5',
  rope: 'green_tiles/6',
  gate: 'green_tiles/7',
  benchChalk: 'green_tiles/8',
  stands: 'green_tiles/9',
  hedge: 'green_tiles/10',
  water: 'green_tiles/11',
  trunk: 'green_tiles/12',
  canopy: 'green_tiles/13',
  benchSoot: 'green_tiles/16',
  /** Grass that nobody walks on, inside a rope with no gates. */
  closed: 'green_tiles/17',
} as const;

/** Draws a board's enclosure and places its anchor and its signpost. */
function board(map: MapEditor, name: string, size: number, anchor: Point): void {
  const layout = boardLayout(size);
  const at = (points: readonly Point[]): Point[] => points.map((p) => ({ x: anchor.x + p.x, y: anchor.y + p.y }));
  for (let y = 1; y <= size; y++)
    for (let x = 1; x <= size; x++) {
      const square = localToSquare(size, { x, y });
      if (square !== null) map.set(anchor.x + x, anchor.y + y, isDark(square) ? T.dark : T.light);
    }
  map.cells(at(layout.rope), T.rope).cells(at(layout.gates), T.gate).cells(at(layout.stands), T.stands);
  map.cells(at(layout.bench.chalk), T.benchChalk).cells(at(layout.bench.soot), T.benchSoot);
  const props = { board: `rank-and-file:${name}` };
  map.place({ id: name, type: 'board_anchor', ...anchor, props });
  for (const p of at([layout.signpost])) map.place({ id: `${name}_signpost`, type: 'board_signpost', ...p, props });
}

export default (b: MapBuilder): string => {
  const [width, height] = [112, 80];
  const green = b.newMap('midsummer_cross', {
    width,
    height,
    tilesets: ['rank-and-file:green_tiles'],
    layers: [
      { id: 'ground', pass: 'ground' },
      { id: 'leaves', pass: 'overhead' },
    ],
  });
  green.fill(T.grass);
  green.scatter(T.grassTuft, { count: 1500, seed: 1 }).scatter(T.grassDeep, { count: 1500, seed: 2 });
  // Hedges two deep along the edges. The village lanes cut through them.
  green.rect(0, 0, width, 2, T.hedge).rect(0, height - 2, width, 2, T.hedge);
  green.rect(0, 0, 2, height, T.hedge).rect(width - 2, 0, 2, height, T.hedge);

  // Lanes are three tiles wide. The crossroads is at (56,67), with the lane to Nether Cross south of it.
  green.rect(55, 62, 3, 18, T.lane);
  // West to the Goose Dispute, and north from there to the Well Dispute.
  green.rect(24, 66, 34, 3, T.lane).rect(24, 64, 3, 2, T.lane);
  green.rect(38, 30, 3, 36, T.lane).rect(24, 30, 14, 2, T.lane);
  // East to the Bridge Toll.
  green.rect(58, 66, 29, 3, T.lane).rect(84, 64, 3, 2, T.lane);
  // The lane to Upper Cross goes round the Scold's Oak, then round the Long Game, and leaves at column 56.
  green.rect(52, 54, 9, 9, T.lane).rect(54, 56, 5, 5, T.grass);
  green.rect(55, 49, 3, 5, T.lane).rect(58, 49, 11, 3, T.lane);
  green.rect(66, 26, 3, 23, T.lane).rect(55, 26, 11, 3, T.lane).rect(55, 0, 3, 26, T.lane);
  // From it, east to the Hedge Dispute.
  green.rect(69, 30, 16, 2, T.lane);

  // The Scold's Oak.
  green.set(56, 58, T.trunk).rect(55, 57, 3, 3, T.canopy, { layer: 'leaves' });
  // The pond, with its corners rounded.
  green.rect(97, 36, 7, 9, T.water).rect(96, 37, 9, 7, T.water);

  green.place({ id: 'start', type: 'spawn_point', x: 56, y: 72 });
  green.place({ id: 'noticeboard', type: 'board_noticeboard', x: 58, y: 68 });
  board(green, 'well_dispute', 8, { x: 20, y: 16 });
  board(green, 'hedge_dispute', 8, { x: 78, y: 16 });
  board(green, 'goose_dispute', 6, { x: 22, y: 52 });
  board(green, 'bridge_toll', 6, { x: 82, y: 52 });
  // The Long Game's rope never opens (R38), so it has no gates. Each village has a lectern two tiles wide, on its own side.
  green.rect(50, 34, 10, 10, T.closed).rect(50, 34, 10, 10, T.rope, { outline: true });
  const longGame = { x: 50, y: 34 };
  green.place({ id: 'long_game', type: 'longgame_anchor', ...longGame, props: { game: 'rank-and-file:long_game' } });
  for (const [village, y] of [['upper_cross', 11], ['nether_cross', -2]] as const)
    for (const x of [4, 5])
      green.place({ id: `lectern_${village}_${x - 3}`, type: 'longgame_lectern', x: longGame.x + x, y: longGame.y + y, props: { village } });
  return 'Built Midsummer Cross.';
};

/**
 * The badges, the statues and the villager.
 *
 *   node art-scripts/pieces.mjs     writes badges, statue_chalk, statue_soot and villager in content/sprites/
 */
import { HATS, KINDS } from './hats.mjs';
import { outline, sheetOf } from './lib/figure.mjs';
import { mirror } from './lib/pixelkit.mjs';
import { CHALK, INK, SKIN, SOOT, WOOD } from './palette.mjs';

const hatColors = (side) => ({ b: side.base, l: side.light, s: side.shade, t: side.trim, d: side.trimDark });

// Badges: the hat alone, 16 x 16. Chalk's has a dark line round it and Soot's a pale one, so each shows on both square colours.
const badge = (side, line) => (kind) => (c) => {
  const rows = HATS[kind];
  c.art(1, 15 - rows.length, rows, hatColors(side));
  outline(c, line);
};
sheetOf([KINDS.map(badge(CHALK, '#27303c')), KINDS.map(badge(SOOT, '#f2dcc4'))], 16).save('content/sprites/badges.png', 1);

// Statues: a stone figure in the hat, on a plinth, 32 x 32.
const statue = (side) => (kind) => (c) => {
  const { base, light, shade, trim, trimDark, edge } = side;
  // Shoulders and robe.
  c.ellipse(15.5, 22, 7, 5.5, base);
  c.rect(9, 22, 14, 5, base);
  c.rect(9, 21, 2, 5, light);
  c.rect(20, 20, 3, 7, shade);
  c.rect(14, 21, 1, 6, shade);
  c.rect(17, 21, 1, 6, shade);
  // Head.
  c.ellipse(15.5, 15.5, 4.5, 4, base);
  c.rect(11, 14, 2, 3, light);
  c.rect(18, 14, 2, 4, shade);
  c.set(14, 16, edge);
  c.set(17, 16, edge);
  // The hat comes down to the brow.
  const rows = HATS[kind];
  c.art(9, 14 - rows.length, rows, hatColors(side));
  // Plinth, with a band in the side's colour.
  c.rect(8, 26, 16, 1, light);
  c.rect(7, 27, 18, 2, trim);
  c.rect(7, 28, 18, 1, trimDark);
  c.rect(6, 29, 20, 2, base);
  c.rect(6, 30, 20, 1, shade);
  outline(c, edge);
};
for (const [name, side] of [['chalk', { ...CHALK, edge: '#3a434d' }], ['soot', SOOT]])
  sheetOf([KINDS.map(statue(side))], 32).save(`content/sprites/statue_${name}.png`, 1);

// The villager, 16 wide and 19 tall in a frame of 32: small enough that a badge fits between them and the next rank.
const villager = {
  k: INK, h: '#7a4a28', H: '#9c6638', s: SKIN.base, d: SKIN.shade, r: '#e39a80', c: '#8a5a8c', e: '#6b4270', C: '#a878a8',
  w: '#f3ead2', t: '#4c3322', p: '#54617a', b: WOOD.dark,
};
const legs = {
  stand: ['...kppppppppk...', '...kbbkkkkbbk...', '...kkkk..kkkk...'],
  left: ['...kppppppppk...', '...kbbk.kbbkk...', '...kkkk..kkk....'],
  right: ['...kppppppppk...', '...kkbbk.kbbk...', '....kkk..kkkk...'],
};
const south = [
  '....kkkkkkkk....',
  '..kkhhHHHhhhkk..',
  '.khhHHHhhhhhhhk.',
  '.khHHhhhhhhhhhk.',
  '.khhsssssssshhk.',
  '.khsssssssssshk.',
  '.kssksssssskssk.',
  '.kssksssssskssk.',
  '..krssssssssrk..',
  '..kksssddssskk..',
  '....kwwwwwwk....',
  '..kkcccwwccekk..',
  '.kCccccccccccek.',
  '.kCccccccccceek.',
  '.ksccccccccccsk.',
  '..kttttttttttk..',
];
const north = [
  '....kkkkkkkk....',
  '..kkhhHHHhhhkk..',
  '.khhHHHhhhhhhhk.',
  '.khHHhhhhhhhhhk.',
  '.khHhhhhhhhhhhk.',
  '.khhhhhhhhhhhhk.',
  '.khhhhhhhhhhhhk.',
  '.kshhhhhhhhhhsk.',
  '..khhhhhhhhhhk..',
  '..kkdhhhhhhdkk..',
  '....kwwwwwwk....',
  '..kkcccccccekk..',
  '.kCccccccccceek.',
  '.kCccccccccceek.',
  '.ksccccccccccsk.',
  '..kttttttttttk..',
];
const west = [
  '....kkkkkkkk....',
  '..kkhHHHhhhhkk..',
  '.khHHHhhhhhhhhk.',
  '.khHhhhhhhhhhhk.',
  '.kssssshhhhhhhk.',
  '.ksssssshhhhhhk.',
  '.kskssssshshhhk.',
  '.kskssssssshhhk.',
  '.ksssssssdhhhk.',
  '..kdsssssddkkk..',
  '....kwwwwwk.....',
  '...kCcccccekk...',
  '..kCcccccccek...',
  '..kCcceccceek...',
  '..kccesscccek...',
  '...kttttttttk...',
];
const sideLegs = {
  stand: ['....kppppppk....', '....kbbbbbk.....', '....kkkkkkk.....'],
  left: ['....kppppppk....', '..kbbkkkkbbk....', '..kkkk..kkkk....'],
  right: ['....kppppppk....', '....kbbkbbk.....', '....kkkkkkk.....'],
};
const pose = (body, feet) => (c) => c.art(8, 13, [...body, ...feet], villager);
const walk = (body, l) => [pose(body, l.stand), pose(body, l.left), pose(body, l.right)];
const flip = Object.fromEntries(Object.entries(sideLegs).map(([k, rows]) => [k, mirror(rows)]));
sheetOf([walk(south, legs), walk(west, sideLegs), walk(mirror(west), flip), walk(north, legs)], 32).save('content/sprites/villager.png', 1);

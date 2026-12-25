/**
 * The Umpires and the furniture of the green.
 *
 *   node art-scripts/figures.mjs     writes umpire and furniture in content/sprites/
 */
import { outline, sheetOf } from './lib/figure.mjs';
import { GOLD, GRASS, INK, PARCHMENT, ROPE, SKIN, SOOT, WOOD } from './palette.mjs';

/** A face looking at you, 12 wide: hair at the sides, eyes and a mouth. */
const face = (c, x, y, { hair, hairLight = hair, mouth = SKIN.shade }) => {
  c.rect(x + 1, y, 10, 9, SKIN.base);
  c.rect(x, y, 2, 7, hair);
  c.rect(x + 10, y, 2, 7, hair);
  c.rect(x + 1, y, 10, 2, hair);
  c.rect(x + 2, y, 4, 1, hairLight);
  for (const e of [3, 8]) c.rect(x + e, y + 4, 1, 2, INK);
  c.set(x + 2, y + 6, '#e39a80');
  c.set(x + 9, y + 6, '#e39a80');
  c.rect(x + 5, y + 7, 2, 1, mouth);
};
/** A coat to the knee, with sleeves and hands, `y` to the ground at 30. */
const coat = (c, y, { base, light, dark }, { w = 14, hem = 26 } = {}) => {
  const x = 16 - w / 2;
  c.rect(x + 1, y, w - 2, hem - y, base);
  c.rect(x, y + 1, w, 7, base);
  c.rect(x, y + 1, 1, 7, light);
  c.rect(x + 2, y + 2, 1, hem - y - 3, light);
  c.rect(x + w - 1, y + 1, 1, 7, dark);
  c.rect(x + w - 3, y + 2, 1, hem - y - 2, dark);
  c.rect(x, y + 8, 2, 2, SKIN.base);
  c.rect(x + w - 2, y + 8, 2, 2, SKIN.base);
};
const boots = (c, y, color) => {
  c.rect(11, y, 4, 30 - y, color);
  c.rect(17, y, 4, 30 - y, color);
};

const UMPIRES = {
  /** Hob Quillon: a tall green hat, a red neckerchief and a sandglass on a stick. */
  hob: (c) => {
    boots(c, 25, WOOD.dark);
    coat(c, 16, { base: '#3f6b45', light: '#5c8a5b', dark: '#2c4d33' });
    c.rect(15, 18, 2, 8, '#2c4d33');
    c.rect(12, 16, 8, 2, ROPE.red);
    c.rect(15, 18, 2, 2, ROPE.redDark);
    face(c, 10, 8, { hair: '#6b4326' });
    c.rect(11, 14, 10, 1, '#6b4326');
    c.rect(11, 1, 10, 7, '#33573a');
    c.rect(12, 1, 2, 7, '#4c7a50');
    c.rect(8, 7, 16, 2, '#33573a');
    c.rect(11, 5, 10, 2, GOLD.base);
    c.rect(25, 11, 1, 19, WOOD.light);
    c.art(23, 5, ['ggggg', '.www.', '..w..', '.www.', 'ggggg'], { g: GOLD.dark, w: '#fff3c4' });
  },
  /** Dame Ottoline Farthing: a plum gown, a wide hat with a plume and a scroll. */
  ottoline: (c) => {
    for (let i = 0; i < 12; i++) c.rect(11 - Math.floor(i / 2), 18 + i, 10 + 2 * Math.floor(i / 2), 1, '#7d4380');
    coat(c, 16, { base: '#7d4380', light: '#a567a5', dark: '#592c5e' }, { w: 12, hem: 22 });
    for (const x of [10, 15, 20]) c.rect(x, 23, 1, 7, '#592c5e');
    c.rect(6, 28, 20, 1, GOLD.base);
    c.rect(11, 16, 10, 2, '#fbf3dc');
    face(c, 10, 8, { hair: '#cfcad0', hairLight: '#ece9ee' });
    c.rect(9, 11, 2, 5, '#cfcad0');
    c.rect(21, 11, 2, 5, '#cfcad0');
    c.ellipse(15.5, 5, 6, 3, '#7d4380');
    c.rect(5, 6, 22, 3, '#592c5e');
    c.rect(5, 6, 22, 1, '#a567a5');
    c.art(20, 0, ['...www', '.wwwwW', 'wwwwW.', 'wwW...', 'wW....'], { w: '#fbf3dc', W: '#d8c9a8' });
    c.rect(20, 23, 6, 3, PARCHMENT.light);
    c.rect(20, 25, 6, 1, PARCHMENT.dark);
  },
  /** Pip Tansy: young and small, a yellow cap askew, short breeches and too many fingers to count on. */
  pip: (c) => {
    c.rect(12, 27, 3, 1, SKIN.base);
    c.rect(17, 27, 3, 1, SKIN.base);
    c.rect(12, 28, 3, 2, '#7a3b2a');
    c.rect(17, 28, 3, 2, '#7a3b2a');
    c.rect(11, 24, 10, 3, '#7b6a4a');
    coat(c, 18, { base: '#d9853b', light: '#f0a75c', dark: '#a85f22' }, { w: 12, hem: 25 });
    c.rect(13, 18, 1, 7, '#7b6a4a');
    c.rect(18, 18, 1, 7, '#7b6a4a');
    face(c, 10, 10, { hair: '#c9622f', hairLight: '#e58a4a', mouth: '#a5493a' });
    c.rect(14, 17, 4, 1, '#ffffff');
    c.ellipse(16, 9, 6, 3, GOLD.base);
    c.rect(11, 7, 4, 1, GOLD.light);
    c.rect(18, 10, 7, 2, GOLD.dark);
    // One arm up, counting.
    c.rect(22, 14, 2, 6, '#d9853b');
    c.art(21, 10, ['s.s.s', 's.s.s', 'sssss', '.sss.'], { s: SKIN.base });
  },
  /** Old Marrow: a long white beard, a flat grey cap and the toll box. */
  marrow: (c) => {
    boots(c, 26, '#2e2a28');
    coat(c, 17, { base: '#6d5b4b', light: '#8a7662', dark: '#4c3e33' }, { w: 16, hem: 27 });
    face(c, 10, 9, { hair: '#dcd8cf' });
    for (const [x, y, w] of [[10, 15, 12], [11, 17, 10], [12, 20, 8], [13, 22, 6], [15, 24, 2]]) c.rect(x, y, w, 3, '#eeebe2');
    c.rect(13, 16, 1, 7, '#cbc6b9');
    c.rect(17, 17, 1, 6, '#cbc6b9');
    c.rect(15, 16, 2, 1, SKIN.shade);
    c.rect(9, 7, 14, 3, '#5a6470');
    c.rect(11, 5, 10, 2, '#5a6470');
    c.rect(11, 5, 5, 1, '#7f8a97');
    c.rect(8, 10, 16, 1, '#3e4650');
    c.rect(21, 23, 7, 6, WOOD.base);
    c.rect(21, 23, 7, 1, WOOD.pale);
    c.rect(24, 24, 1, 2, GOLD.base);
  },
  /** Wenna Shale: a slate-blue shawl over her hair, and the ledger. */
  wenna: (c) => {
    for (let i = 0; i < 14; i++) c.rect(10 - Math.floor(i / 4), 16 + i, 12 + 2 * Math.floor(i / 4), 1, '#4a5a72');
    for (const x of [12, 19]) c.rect(x, 24, 1, 6, '#34415a');
    c.ellipse(15.5, 9.5, 8, 7.5, '#6d8199');
    c.ellipse(13, 6, 4, 3, '#8ea1b6');
    c.rect(8, 14, 16, 4, '#6d8199');
    c.rect(8, 17, 16, 1, '#4f6178');
    face(c, 10, 7, { hair: '#8b8078' });
    c.rect(11, 6, 10, 2, '#8b8078');
    c.rect(14, 16, 4, 2, GOLD.dark);
    c.rect(9, 20, 14, 8, '#7a3b2a');
    c.rect(10, 20, 6, 7, PARCHMENT.light);
    c.rect(16, 20, 6, 7, PARCHMENT.base);
    for (const y of [22, 24]) {
      c.rect(11, y, 4, 1, '#8a7a5c');
      c.rect(17, y, 4, 1, '#8a7a5c');
    }
    c.rect(8, 23, 2, 2, SKIN.base);
    c.rect(22, 23, 2, 2, SKIN.base);
  },
};

const FURNITURE = {
  signpost: (c) => {
    c.rect(15, 4, 3, 26, WOOD.base);
    c.rect(15, 4, 1, 26, WOOD.light);
    c.rect(14, 28, 5, 2, GRASS.shade);
    // Two arms, one each way.
    c.art(5, 6, ['.lllllllllllllllll.', 'bbbbbbbbbbbbbbbbbbb', 'bbkkbkkkbkkbkkkkbbb', '.bbbbbbbbbbbbbbbbbb', '..ddddddddddddddddd'], { l: '#e3b97f', b: WOOD.pale, d: WOOD.base, k: WOOD.dark });
    c.art(9, 14, ['lllllllllllllllll..', 'bbbbbbbbbbbbbbbbbb.', 'bkkkkbkkbkkkbkkbbbb', 'bbbbbbbbbbbbbbbbbb.', 'ddddddddddddddddd..'], { l: '#e3b97f', b: WOOD.pale, d: WOOD.base, k: WOOD.dark });
  },
  noticeboard: (c) => {
    for (const x of [5, 25]) {
      c.rect(x, 6, 2, 24, WOOD.base);
      c.rect(x, 6, 1, 24, WOOD.light);
    }
    c.rect(3, 9, 26, 15, WOOD.base);
    c.rect(4, 10, 24, 13, '#b98d55');
    // A little roof.
    for (let i = 0; i < 6; i++) c.rect(7 - i, 3 + i, 18 + 2 * i, 1, i % 2 ? ROPE.redDark : ROPE.red);
    c.rect(6, 11, 9, 11, PARCHMENT.light);
    c.rect(17, 12, 9, 7, PARCHMENT.base);
    for (const y of [13, 15, 17, 19]) c.rect(7, y, y === 19 ? 4 : 7, 1, '#8a7a5c');
    // A picture of a board.
    for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) c.set(18 + x, 13 + y, (x + y) % 2 ? '#66798b' : '#ffffff');
    c.set(10, 11, ROPE.red);
    c.set(21, 12, ROPE.red);
  },
  lectern: (c) => {
    c.rect(13, 17, 6, 11, WOOD.base);
    c.rect(13, 17, 2, 11, WOOD.light);
    c.rect(18, 17, 1, 11, WOOD.dark);
    c.rect(8, 27, 16, 3, WOOD.base);
    c.rect(8, 27, 16, 1, WOOD.light);
    // The slope, with an open book.
    for (let i = 0; i < 8; i++) c.rect(6 - (i >> 2), 9 + i, 20 + 2 * (i >> 2), 1, i === 7 ? WOOD.dark : WOOD.base);
    c.rect(7, 8, 8, 6, PARCHMENT.light);
    c.rect(17, 8, 8, 6, PARCHMENT.light);
    c.rect(15, 9, 2, 6, PARCHMENT.dark);
    c.rect(7, 14, 18, 1, PARCHMENT.dark);
    for (const y of [10, 12]) {
      c.rect(8, y, 6, 1, '#8a7a5c');
      c.rect(18, y, 5, 1, '#8a7a5c');
    }
    c.rect(15, 14, 1, 5, ROPE.red);
  },
  tally_stone: (c) => {
    c.ellipse(15.5, 12, 10, 9.5, '#a5a295');
    c.rect(6, 12, 20, 17, '#a5a295');
    c.ellipse(13, 10, 6, 6, '#bcb9ac');
    c.rect(7, 12, 3, 16, '#bcb9ac');
    c.rect(23, 11, 3, 18, '#7f7c70');
    // Tallies in fives, one side in chalk and one in soot.
    for (const [x, y, color] of [[10, 10, '#ffffff'], [17, 10, SOOT.shade], [10, 17, '#ffffff'], [17, 17, SOOT.shade]]) {
      for (let i = 0; i < 3; i++) c.rect(x + i * 2, y, 1, 5, color);
      for (let i = 0; i < 6; i++) c.set(x - 1 + i, y + 4 - Math.floor(i * 0.7), color);
    }
    c.rect(5, 27, 22, 3, '#7f7c70');
    c.rect(5, 28, 5, 2, GRASS.deep);
    c.rect(22, 26, 5, 4, GRASS.deep);
    c.rect(23, 26, 2, 1, GRASS.light);
  },
};

const lined = (paint) => (c) => {
  paint(c);
  outline(c, INK);
};
sheetOf([Object.values(UMPIRES).map(lined)], 32).save('content/sprites/umpire.png', 1);
sheetOf([Object.values(FURNITURE).map(lined)], 32).save('content/sprites/furniture.png', 1);

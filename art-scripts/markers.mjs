/**
 * What the overlay and the panels mark a board with.
 *
 *   node art-scripts/markers.mjs     writes markers in content/sprites/
 *
 * The browser can't turn a sprite, so there is an arrow head for each of the
 * 16 ways a chess piece can go: frame 0 points east, and 17 to 31 go on
 * clockwise from there. Arrow heads and the check ring are drawn pale and
 * take their colour from the code.
 */
import { outline, sheetOf } from './lib/figure.mjs';
import { GOLD, INK, ROPE, SKIN, WOOD } from './palette.mjs';

/** The ways a piece can go, clockwise from east: straight, a knight's, slantwise, a knight's, and so on. */
const WAYS = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1], [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1]];

const DIGITS = {
  1: ['.##.', '###.', '.##.', '.##.', '.##.', '.##.', '####'],
  2: ['.###.', '##.##', '...##', '..##.', '.##..', '##...', '#####'],
  3: ['####.', '...##', '...##', '.###.', '...##', '...##', '####.'],
  4: ['...##', '..###', '.#.##', '#..##', '#####', '...##', '...##'],
  5: ['#####', '##...', '####.', '...##', '...##', '##.##', '.###.'],
  6: ['..##.', '.##..', '##...', '####.', '##.##', '##.##', '.###.'],
  7: ['#####', '...##', '...##', '..##.', '..##.', '.##..', '.##..'],
  8: ['.###.', '##.##', '##.##', '.###.', '##.##', '##.##', '.###.'],
  9: ['.###.', '##.##', '##.##', '.####', '...##', '..##.', '.##..'],
};

/** A barbed head whose point is in the middle of the frame. */
const arrow = ([dx, dy]) => (c) => {
  const length = Math.hypot(dx, dy);
  const [ux, uy] = [dx / length, dy / length];
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const [px, py] = [x + 0.5 - 16, y + 0.5 - 16];
      const back = -(px * ux + py * uy);
      const side = Math.abs(px * -uy + py * ux);
      if (back > 0 && back < 12 && side < back * 0.62 && (back < 8.5 || side > (back - 8.5) * 1.6)) c.set(x, y, side > back * 0.62 - 1.6 ? '#e8e2d2' : '#ffffff');
    }
  outline(c, INK, true);
};
/** A sawn slice of a branch with its number burnt in. */
const disc = (n) => (c) => {
  c.ellipse(15.5, 16.5, 12, 12, WOOD.dark);
  c.ellipse(15.5, 15.5, 12, 12, WOOD.base);
  c.ellipse(15.5, 15.5, 10.5, 10.5, '#e3b97f');
  for (let i = 0; i < 40; i++) {
    const turn = (i / 40) * 2 * Math.PI;
    if (i % 7 > 1) c.set(Math.round(15.5 + Math.cos(turn) * 8.6), Math.round(15.5 + Math.sin(turn) * 8.6), WOOD.pale);
  }
  c.ellipse(12, 10, 3, 1, '#f3d5a4');
  // Twice the size, so it is read at a glance.
  const rows = DIGITS[n];
  const width = Math.max(...rows.map((r) => r.length)) * 2;
  rows.forEach((row, y) => [...row].forEach((p, x) => p === '#' && c.rect(16 - width / 2 + x * 2, 9 + y * 2, 2, 2, '#3a2413')));
  outline(c, INK);
};
/** Four gold corners round a square. */
const corners = (c) => {
  for (const [color, from, to] of [[GOLD.dark, 2, 9], [GOLD.base, 0, 2]])
    for (const [x, y, sx, sy] of [[1, 1, 1, 1], [30, 1, -1, 1], [1, 30, 1, -1], [30, 30, -1, -1]])
      for (let i = from; i < 9; i++)
        for (let k = from; k < Math.min(to, 3); k++) {
          c.set(x + sx * i, y + sy * k, color);
          c.set(x + sx * k, y + sy * i, color);
        }
};
const lit = (c) => {
  c.ellipse(15.5, 15.5, 5, 5, '#1f5c2b');
  c.ellipse(15.5, 15.5, 4, 4, '#4fbf62');
  c.ellipse(14, 14, 1.5, 1.5, '#c9f2c4');
};
/** A purple flag with a point to it: "that one". */
const call = (c) => {
  c.ellipse(15.5, 13, 11, 10, '#6b46b8');
  c.art(12, 21, ['pppppppp', '.pppppp.', '..pppp..', '...pp...'], { p: '#6b46b8' });
  c.ellipse(12, 8, 5, 3, '#8d6bd6');
  c.rect(14, 6, 4, 9, '#ffffff');
  c.rect(14, 17, 4, 3, '#ffffff');
  outline(c, '#2f1c5c');
};
const ribbon = (c) => {
  c.art(9, 15, ['.rrrr..rrrr.', '.rrrr..rrrr.', '.rRrr..rrRr.', 'rrRr....rRrr', 'rrRr....rRrr', 'rrRr....rRrr', 'rRr......rRr', 'rR........Rr', 'r..........r'], { r: ROPE.red, R: ROPE.redDark });
  c.ellipse(15, 10, 8, 8, ROPE.red);
  for (let i = 0; i < 8; i++) c.set(Math.round(15 + Math.cos((i * Math.PI) / 4) * 7), Math.round(10 + Math.sin((i * Math.PI) / 4) * 7), ROPE.redDark);
  c.ellipse(15, 10, 5, 5, GOLD.dark);
  c.ellipse(15, 10, 4, 4, GOLD.base);
  c.ellipse(14, 8, 1.5, 1.5, GOLD.light);
  outline(c, INK);
};
const ring = (c) => {
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      if (d < 15.8 && d > 11.5) c.set(x, y, d > 14.8 || d < 12.4 ? '#ffffff88' : '#ffffff');
    }
};
const flag = (c) => {
  c.rect(6, 3, 3, 27, WOOD.base);
  c.rect(6, 3, 1, 27, WOOD.light);
  c.art(9, 4, ['wwwwwww.........', 'wwwwwwwwww..www.', 'wwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwww', 'wwWwwwwwwwwwwwww', 'wwwWwwwwwwwwwwww', 'wwwwwWWwwwwwwwww', 'wwwwwwwwwwWwwwww', 'wwwwwwwwwwwwWwww', 'wwwwwwwwwwwwwwww', '.wwwwwwwwwwwwww.', '......wwwww.....'], { w: '#ffffff', W: '#cfd3dc' });
  outline(c, INK);
};
const handshake = (c) => {
  c.rect(1, 11, 7, 10, '#3f78a8');
  c.rect(24, 11, 7, 10, '#8f3f1f');
  c.rect(8, 11, 2, 10, '#ffffff');
  c.rect(22, 11, 2, 10, '#ffffff');
  c.rect(10, 12, 9, 7, SKIN.base);
  c.rect(14, 12, 8, 7, SKIN.shade);
  c.rect(12, 9, 6, 4, SKIN.base);
  for (const [x, y] of [[13, 19], [15, 20], [17, 19]]) c.rect(x, y - 2, 2, 3, SKIN.base);
  for (const x of [12, 14, 16]) c.rect(x, 15, 1, 4, '#b57f55');
  outline(c, INK);
};

const [east, ...others] = WAYS.map(arrow);
sheetOf([[east, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(disc), corners, lit, call, ribbon, ring, flag, handshake, ...others]], 32).save('content/sprites/markers.png', 1);

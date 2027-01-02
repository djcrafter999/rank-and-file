/** Somebody or something with a name on the map, on its tile. */
export interface Named {
  readonly id: number;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly floor: number;
}

/** What is drawn over a head: the text, and whether it is a little lower than usual. */
export interface NameTag {
  readonly label: string;
  readonly low: boolean;
}

/** How wide a letter of the map's monospace type is, as a part of its size. */
const LETTER = 0.602;
/**
 * How far a name is moved down to the head, in screen pixels. It is clear of
 * the badge in the row behind, and a low one only touches the hair. The step
 * between the two parts names that have no space between them.
 */
export const DROP = { usual: 3, low: 7 } as const;
/** Two names with less than this many letters between them run into each other, unless one is lower. */
const APART = 1.5;

/** How many tiles wide a letter is, for names of `size` screen pixels. */
export const letterWidth = (size: number, tileSize: number, zoom: number): number => (size * LETTER) / (tileSize * zoom);

/** The first letters of a name and its last `tail`, `room` in all. */
const cut = (letters: readonly string[], room: number, tail: number): string =>
  letters.length <= room ? letters.join('') : [...letters.slice(0, room - tail), ...letters.slice(letters.length - tail)].join('');

/**
 * A name in at most `room` letters: its start, or whole words of it. Where
 * another name would come out the same, as with Player1 and Player2, it ends
 * with as many of its own last letters as tell them apart.
 */
export function shorten(name: string, room: number, others: readonly string[]): string {
  const letters = [...name];
  if (letters.length <= room) return name;
  const rivals = others.filter((o) => o !== name).map((o) => [...o]);
  for (let tail = 0; tail < room; tail++) {
    const text = cut(letters, room, tail);
    if (rivals.some((o) => cut(o, room, tail) === text)) continue;
    const space = text.lastIndexOf(' ');
    return tail === 0 && space > 0 && letters[room] !== ' ' ? text.slice(0, space) : text.trimEnd();
  }
  return cut(letters, room, 0);
}

/**
 * The names over the heads of everyone in view, so that those side by side
 * can be told apart. Each name has the room up to its neighbours in the same
 * row, and what a shorter neighbour leaves over. Who is `pointed` at has the
 * whole name, and the names it would cover are left out. `letter` is the width
 * of a letter in tiles.
 */
export function nameTags(everyone: readonly Named[], letter: number, pointed: ReadonlySet<number> = new Set()): Map<number, NameTag> {
  const rows = new Map<string, Named[]>();
  for (const one of everyone) {
    const key = `${one.floor} ${one.y}`;
    const row = rows.get(key);
    if (row === undefined) rows.set(key, [one]);
    else row.push(one);
  }
  const names = [...new Set(everyone.map((e) => e.name))];
  const out = new Map<number, NameTag>();
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x || a.id - b.id);
    /** Letters that fit between the middles of two neighbours. Two on one tile can't be told apart by room. */
    const between = row.slice(1).map((b, i) => {
      const apart = b.x - (row[i]?.x ?? b.x);
      return apart === 0 ? Number.POSITIVE_INFINITY : Math.max(1, Math.floor(apart / letter));
    });
    const gaps = (i: number): [number, number] => [between[i - 1] ?? Number.POSITIVE_INFINITY, between[i] ?? Number.POSITIVE_INFINITY];
    const long = row.map((e) => [...e.name].length);
    const size = long.map((n, i) => Math.min(n, ...gaps(i)));
    for (const [i, n] of long.entries()) {
      const [left, right] = gaps(i);
      size[i] = Math.min(n, 2 * left - (size[i - 1] ?? 0), 2 * right - (size[i + 1] ?? 0));
    }
    const labels = row.map((e, i) => shorten(e.name, size[i] ?? 0, names));
    for (const [i, e] of row.entries()) {
      if (!pointed.has(e.id)) continue;
      labels[i] = e.name;
      for (const [j, other] of row.entries())
        if (!pointed.has(other.id) && Math.abs(other.x - e.x) < (((labels[j]?.length ?? 0) + e.name.length + 1) / 2) * letter) labels[j] = '';
    }
    const tight = (i: number, j: number): boolean => {
      const [a, b] = [labels[i], labels[j]];
      const [from, to] = [row[i], row[j]];
      if (!a || !b || from === undefined || to === undefined) return false;
      return Math.abs(to.x - from.x) < ((a.length + b.length) / 2 + APART) * letter;
    };
    for (const [i, e] of row.entries()) out.set(e.id, { label: labels[i] ?? e.name, low: pointed.has(e.id) || (e.x % 2 !== 0 && (tight(i, i - 1) || tight(i, i + 1))) });
  }
  return out;
}

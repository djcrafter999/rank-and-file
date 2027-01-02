import { afterEach, expect, test, vi } from 'vitest';
import { markerKeys } from './cursor.ts';
import { standStill, type WalkControls } from './still.ts';

const WALKING_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];

/** A field of the page, as the engine tells one. */
class Field {
  readonly tagName = 'INPUT';
}

afterEach(() => vi.unstubAllGlobals());

/**
 * A page where keys walk by what the engine says of `canStep` and `holdWalking`: a bot has no keys, and the
 * engine's own client needs a browser. `captures/standing-still.ts` checks the same rules there.
 */
function page() {
  vi.stubGlobal('HTMLElement', Field);
  const target = new EventTarget();
  const walked: string[] = [];
  const marked: string[] = [];
  const others: string[] = [];
  const down = new Set<string>();
  const spent = new Set<string>();
  const holds = new Set<symbol>();
  const rules: Parameters<WalkControls['canStep']>[0][] = [];
  const frames: ((now: number) => void)[] = [];
  const here = { x: 0, y: 0, floor: 0 };
  /** The engine asks for a step at each press, and all the time while a key is down. */
  const walk = (): void => {
    const code = [...down].at(-1);
    if (code !== undefined && holds.size === 0 && rules.every((rule) => rule(here, here))) walked.push(code);
  };
  target.addEventListener('keydown', (event) => {
    const { code, repeat, target: on } = event as KeyboardEvent;
    if (on instanceof Field) return;
    if (!WALKING_KEYS.includes(code)) return void others.push(code);
    if (repeat && spent.has(code)) return;
    spent.delete(code);
    down.add(code);
    walk();
  });
  target.addEventListener('keyup', (event) => {
    down.delete((event as KeyboardEvent).code);
    spent.delete((event as KeyboardEvent).code);
  });
  const state = { held: false };
  const look = standStill(
    {
      canStep: (rule) => void rules.push(rule),
      onFrame: (handler) => void frames.push(handler),
      holdWalking: (options) => {
        const hold = Symbol('hold');
        holds.add(hold);
        return () => {
          if (!holds.delete(hold) || options?.resume !== 'press') return;
          for (const code of down) spent.add(code);
          down.clear();
        };
      },
    },
    () => state.held,
  );
  markerKeys(target, () => state.held, (code) => marked.push(code));
  const press = (code: string, { repeat = false, on }: { repeat?: boolean; on?: Field } = {}): void => {
    const event = Object.assign(new Event('keydown'), { code, repeat });
    if (on !== undefined) Object.defineProperty(event, 'target', { value: on });
    target.dispatchEvent(event);
  };
  const release = (code: string): void => void target.dispatchEvent(Object.assign(new Event('keyup'), { code }));
  const tap = (code: string): void => {
    press(code);
    release(code);
  };
  const frame = (): void => {
    for (const handler of frames) handler(0);
    walk();
  };
  return { state, walked, marked, others, holds, press, release, tap, frame, look };
}

test('R4: no walking key walks a piece, each moves the marker, and every other key works', () => {
  const { state, walked, marked, others, tap, press, release, frame } = page();
  tap('KeyW');
  expect(walked).toEqual(['KeyW']);
  expect(marked).toEqual([]);

  state.held = true;
  // Before the next frame too.
  tap('KeyW');
  frame();
  for (const code of WALKING_KEYS) {
    tap(code);
    frame();
  }
  expect(walked).toEqual(['KeyW']);
  expect(marked).toEqual(['KeyW', ...WALKING_KEYS]);

  // A key that is held down moves the marker once.
  press('KeyA');
  press('KeyA', { repeat: true });
  frame();
  release('KeyA');
  expect(marked).toHaveLength(WALKING_KEYS.length + 2);

  tap('Digit1');
  tap('KeyR');
  expect(others).toEqual(['Digit1', 'KeyR']);
  expect(walked).toEqual(['KeyW']);

  state.held = false;
  frame();
  tap('KeyD');
  expect(walked).toEqual(['KeyW', 'KeyD']);
  expect(marked).toHaveLength(WALKING_KEYS.length + 2);
});

test('R4: a walking key that is down when the match starts is let go: it walks again only when it is pressed again', () => {
  const { state, walked, marked, holds, press, release, frame } = page();
  press('KeyW');
  frame();
  expect(walked).toEqual(['KeyW', 'KeyW']);

  state.held = true;
  for (let n = 0; n < 3; n++) {
    frame();
    press('KeyW', { repeat: true });
  }
  expect(walked).toHaveLength(2);
  // It moves no marker either: nobody pressed it in the match.
  expect(marked).toEqual([]);
  // One hold, however many frames the match has.
  expect(holds.size).toBe(1);

  state.held = false;
  for (let n = 0; n < 3; n++) {
    frame();
    press('KeyW', { repeat: true });
  }
  expect(walked).toHaveLength(2);
  expect(holds.size).toBe(0);

  release('KeyW');
  press('KeyW');
  expect(walked).toHaveLength(3);
});

test('R30: a piece can still type a W', () => {
  const { state, walked, marked, press, frame } = page();
  state.held = true;
  frame();
  press('KeyW', { on: new Field() });
  expect(marked).toEqual([]);
  expect(walked).toEqual([]);
});

test('whoever puts the marker away with a click can walk in the same moment', () => {
  const { state, holds, frame, look } = page();
  state.held = true;
  frame();
  state.held = false;
  look();
  expect(holds.size).toBe(0);
});

import { expect, test } from 'vitest';
import { holdKeys } from './hold-keys.ts';

/** Runs its capturing listeners first, as a page does with an event on something in it. Node's `EventTarget` has no such order. */
class Page extends EventTarget {
  private readonly capturing = new EventTarget();
  override addEventListener(type: string, listener: (event: Event) => void, options?: AddEventListenerOptions): void {
    if (options?.capture === true) this.capturing.addEventListener(type, listener);
    else super.addEventListener(type, listener);
  }
  press(event: Event): void {
    let stopped = false;
    const stop = event.stopImmediatePropagation.bind(event);
    event.stopImmediatePropagation = () => {
      stopped = true;
      stop();
    };
    this.capturing.dispatchEvent(event);
    if (!stopped) this.dispatchEvent(event);
  }
}

/** A page with a listener of the engine's kind on it, added first, as the client does. */
function page(typing = false) {
  const target = new Page();
  const walked: string[] = [];
  const letGo: string[] = [];
  const codeOf = (e: Event) => (e as KeyboardEvent).code;
  target.addEventListener('keydown', (e) => walked.push(codeOf(e)));
  target.addEventListener('keyup', (e) => letGo.push(codeOf(e)));
  const state = { held: false, told: 0 };
  const frame = holdKeys(target, () => state.held, () => state.told++);
  const press = (code: string, repeat = false) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { code, repeat });
    if (typing) Object.defineProperty(event, 'target', { value: { matches: () => true } });
    target.press(event);
    return event.defaultPrevented;
  };
  return { state, walked, letGo, frame, press };
}

test('R4: the engine never sees a walking key of a player who is a piece, and sees every other key', () => {
  const { state, walked, press } = page();
  press('KeyW');
  expect(walked).toEqual(['KeyW']);
  state.held = true;
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']) expect(press(code)).toBe(true);
  expect(walked).toEqual(['KeyW']);
  expect(state.told).toBe(8);
  // A key that is held down is told of once.
  press('KeyW', true);
  expect(state.told).toBe(8);
  press('Digit1');
  press('KeyR');
  expect(walked).toEqual(['KeyW', 'Digit1', 'KeyR']);
  state.held = false;
  press('KeyD', true);
  expect(walked).toEqual(['KeyW', 'Digit1', 'KeyR', 'KeyD']);
});

test('R4: a key that is down when the match starts is let go once', () => {
  const { state, letGo, frame } = page();
  frame();
  expect(letGo).toEqual([]);
  state.held = true;
  frame();
  frame();
  expect(letGo).toHaveLength(8);
  state.held = false;
  frame();
  expect(letGo).toHaveLength(8);
});

test('R30: a piece can still type a W', () => {
  const { state, walked, press } = page(true);
  state.held = true;
  expect(press('KeyW')).toBe(false);
  expect(walked).toEqual(['KeyW']);
  expect(state.told).toBe(0);
});

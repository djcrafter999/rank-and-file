import { button } from '../board/roster.ts';

/** What the wheel's keys do: G opens it, then 1 to 8 calls one out, for keyboards without function keys (R31). */
export class WheelKeys {
  open = false;
  private readonly heckles: readonly string[];
  private readonly call: (heckle: string) => void;

  /** `heckles` are content IDs, in the order of their numbers. */
  constructor(heckles: readonly string[], call: (heckle: string) => void) {
    this.heckles = heckles;
    this.call = call;
  }

  /** A key that is pressed while the wheel has the keyboard. True if the wheel took it; any other key puts the wheel away and does what it always does. */
  press(code: string): boolean {
    const number = Number(/^(?:Digit|Numpad)(\d)$/.exec(code)?.[1] ?? Number.NaN);
    if (!this.open) {
      this.open = code === 'KeyG';
      return this.open;
    }
    this.open = false;
    if (Number.isNaN(number)) return code === 'KeyG' || code === 'Escape';
    this.pick(number);
    return true;
  }

  /** Calls out the heckle with a number, if there is one. */
  pick(number: number): void {
    this.open = false;
    const heckle = this.heckles[number - 1];
    if (heckle !== undefined) this.call(heckle);
  }
}

const STYLE = `
.rf-wheel { margin-top: 8px; font: 13px/1.2 system-ui, sans-serif; outline: none; }
.rf-wheel-ring { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
.rf-wheel-ring[hidden] { display: none; }
.rf-wheel-ring .rf-button { padding: 4px 2px; min-height: 44px; white-space: pre-line; }
.rf-wheel-ring .rf-button::first-line { font-weight: 700; }
.rf-wheel-hub { display: grid; place-content: center; text-align: center; color: var(--rf-soft); }
`;

/** Where each heckle sits in the three rows of three: clockwise from the top left, round the middle. */
const RING = [1, 2, 3, 8, null, 4, 7, 6, 5] as const;

/** The wheel in the turn panel: a button, and the heckles round it once it is open. */
export class HeckleWheel {
  readonly element = document.createElement('div');
  private readonly ring = document.createElement('div');
  private readonly opener: HTMLElement;
  private readonly keys: WheelKeys;

  constructor(texts: readonly string[], keys: WheelKeys) {
    this.keys = keys;
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.element.className = 'rf-wheel';
    this.element.tabIndex = -1;
    this.ring.className = 'rf-wheel-ring';
    for (const number of RING) {
      if (number === null) {
        const hub = document.createElement('div');
        hub.className = 'rf-wheel-hub';
        hub.textContent = 'Press a number';
        this.ring.append(hub);
        continue;
      }
      this.ring.append(
        button(`${number}\n${texts[number - 1] ?? ''}`, () => {
          keys.pick(number);
          this.show();
        }),
      );
    }
    this.opener = button('Heckle (G)', () => this.toggle());
    // While the wheel has the keyboard, a number is a heckle and not a back.
    this.element.addEventListener('keydown', (e) => {
      if (!keys.open) return;
      if (keys.press(e.code)) e.stopPropagation();
      this.show();
    });
    this.element.addEventListener('focusout', (e) => {
      if (e.relatedTarget instanceof Node && this.element.contains(e.relatedTarget)) return;
      keys.open = false;
      this.show();
    });
    this.element.append(style, this.opener, this.ring);
    this.show();
  }

  toggle(): void {
    this.keys.press('KeyG');
    this.show();
  }

  private show(): void {
    this.ring.hidden = !this.keys.open;
    this.opener.hidden = this.keys.open;
    if (this.keys.open) {
      this.element.focus({ preventScroll: true });
      // In a small window the panel may be scrolled to somewhere else.
      this.element.scrollIntoView({ block: 'end' });
    } else if (this.element.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    // Back to the clock.
    if (!this.keys.open) this.element.closest('.rf-hud')?.scrollTo(0, 0);
  }
}

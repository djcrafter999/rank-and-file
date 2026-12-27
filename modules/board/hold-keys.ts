/** The keys the engine walks on. */
const WALKING_KEYS: ReadonlySet<string> = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

/**
 * Keeps the walking keys from the engine while a player is a piece (R4), or
 * moves the marker on a board with them.
 * The server refuses the step anyway, but the client draws a step before the
 * answer comes, so without this a held key makes the player shake.
 *
 * ENGINE-GAP: https://github.com/djcrafter999/rank-and-file/issues/180. Remove
 * when a module's browser part can stop its own player from walking.
 *
 * @param held whether the player is held where they are now
 * @param pressed runs once for each press that is held back
 * @returns to be called every frame: it lets go of a key that was down when that began
 */
export function holdKeys(page: EventTarget, held: () => boolean, pressed: (code: string) => void): () => void {
  // In the capture phase this runs before the engine's own listener on the same page.
  page.addEventListener(
    'keydown',
    (event) => {
      const { code, repeat, target } = event as KeyboardEvent;
      const typing = (target as Partial<Element> | null)?.matches?.('input, textarea') === true;
      if (!WALKING_KEYS.has(code) || typing || !held()) return;
      event.stopImmediatePropagation();
      // The engine does the same for these keys: an arrow must not scroll the page.
      event.preventDefault();
      if (!repeat) pressed(code);
    },
    { capture: true },
  );
  let before = false;
  return () => {
    const now = held();
    if (now && !before) for (const code of WALKING_KEYS) page.dispatchEvent(Object.assign(new Event('keyup'), { code }));
    before = now;
  };
}

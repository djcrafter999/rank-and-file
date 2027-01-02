/**
 * The parchment look of every window: ink on old paper, in a frame of dark
 * wood with a brass stud at each corner.
 *
 * The engine's windows and chat have no theme variables yet, so this styles
 * them by their class names (docs/engine-notes.md, "Windows can't be themed").
 *
 * ENGINE-GAP: https://github.com/djcrafter999/rank-and-file/issues/138. Remove
 * the rules for `.tw-` classes when the engine has variables for them.
 */

/** Every colour of words is at least 4.5 to 1 on the paper and on its tints (`tests/theme.test.ts`). */
const PAPER = '#f3e6c6';
export const COLORS = {
  paper: PAPER,
  ink: '#33241a',
  soft: '#66502f',
  line: '#c9b080',
  tint: '#e9d8b0',
  mine: '#f6d67f',
  red: '#a1261b',
  gold: '#7a4e00',
  chalk: '#1d5a8c',
  soot: '#96390f',
  green: '#2c6327',
} as const;

/** The slate behind the chat's lines, a little see-through. */
export const CHAT = { slate: '#26222a', alpha: 0.85 } as const;

/** The frame, one letter a pixel: ink, wood, light wood, brass, brass light, paper shade, paper. */
const FRAME = [
  '..kkkkkkkk..',
  '.kwwllllwwk.',
  'kwbBwwwwbBwk',
  'kwBbssssBbwk',
  'klwsppppswlk',
  'klwsppppswlk',
  'klwsppppswlk',
  'klwsppppswlk',
  'kwbBssssbBwk',
  'kwBbwwwwBbwk',
  '.kwwwwwwwwk.',
  '..kkkkkkkk..',
];
const PIXELS: Readonly<Record<string, string>> = { k: '#2a1c12', w: '#7a4a2a', l: '#a06a3f', b: '#c98a2b', B: '#f2c14e', s: '#dcc795', p: PAPER };

/** Pixel rows as an SVG, so the stylesheet can carry a picture. */
export function pixels(rows: readonly string[], colors: Readonly<Record<string, string>>): string {
  const rects = rows.flatMap((row, y) =>
    [...row].flatMap((letter, x) => (colors[letter] === undefined ? [] : [`<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[letter]}"/>`])),
  );
  const width = rows[0]?.length ?? 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${rows.length}" width="${width * 2}" height="${rows.length * 2}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
}

const FRAME_URL = `url("data:image/svg+xml,${encodeURIComponent(pixels(FRAME, PIXELS))}")`;
const SHEET = `background: var(--rf-paper) padding-box; border: 8px solid transparent; border-image: ${FRAME_URL} 8 fill / 8px stretch; border-radius: 0; color: var(--rf-ink);`;
const SERIF = `Georgia, 'Times New Roman', 'Liberation Serif', serif`;

/** For a window's buttons at its bottom: they stay in sight there while the engine scrolls the rest. The -6px is the padding of the window. */
export const KEPT = 'position: sticky; bottom: -6px; padding: 6px 0; background: var(--rf-paper);';

const THEME = `
.tw-panels, .tw-ui { ${Object.entries(COLORS)
  .map(([name, color]) => `--rf-${name}: ${color};`)
  .join(' ')} }

.tw-panels .tw-window, .rf-hud { ${SHEET} }
.tw-panels .tw-window-title { background: none; color: var(--rf-ink); border-bottom: 1px solid var(--rf-line); border-radius: 0; padding: 1px 6px 3px;
  font: 700 15px/1.3 ${SERIF}; }
.tw-panels .tw-window-title button { color: var(--rf-soft); }
.tw-panels .tw-window-title button:hover { color: var(--rf-red); }

/* A window in the corner may be as wide as the page, so that nothing of it is cut off in a small window. */
.tw-panels .tw-dock-top-left { max-width: calc(100vw - 16px); }

/* The row of buttons that touch screens get. It goes while the turn panel is there: on a phone the row, or the panel pushed down below it, would cover the board's far side. */
.tw-panels .tw-window-buttons button { background: var(--rf-paper); color: var(--rf-ink); border: 2px solid #7a4a2a; border-radius: 4px; }
.tw-panels .tw-window-buttons button[aria-pressed='true'] { background: var(--rf-mine); border-color: #7a4e00; color: var(--rf-ink); }
.tw-panels:has(.rf-hud:not([hidden])) .tw-window-buttons { display: none; }

.tw-panels .tw-chat { gap: 0; max-width: calc(100vw - 16px); font-size: 13px; }
.tw-panels .tw-chat-tabs { padding-left: 6px; }
.tw-panels .tw-chat-tabs button { background: var(--rf-line); color: var(--rf-ink); border: 2px solid #7a4a2a; border-bottom: 0; border-radius: 4px 4px 0 0; }
.tw-panels .tw-chat-tabs button.active { background: var(--rf-paper); color: var(--rf-ink); font-weight: 700; }
/* The engine colours each line for a dark background, so the lines are chalked on a slate in a wooden frame. */
.tw-panels .tw-chat-log { background: color-mix(in srgb, ${CHAT.slate} ${CHAT.alpha * 100}%, transparent); border: 2px solid #7a4a2a; border-radius: 0; }
/* On a page held upright the log is lower, so that it ends below the board for a player on any square. */
.rf-upright .tw-panels .tw-chat-log { height: 90px; }
.tw-panels .tw-chat-input { background: var(--rf-paper); color: var(--rf-ink); border: 2px solid #7a4a2a; border-top: 0; border-radius: 0; }
.tw-panels .tw-chat-input::placeholder { color: var(--rf-soft); opacity: 1; }
/* Folded, the chat is one word in the corner. It opens for as long as somebody types in it. */
.rf-chat-folded .tw-chat:not(:focus-within) { width: auto; }
.rf-chat-folded .tw-chat:not(:focus-within) > .tw-chat-tabs, .rf-chat-folded .tw-chat:not(:focus-within) > .tw-chat-log { display: none; }
.rf-chat-folded .tw-chat:not(:focus-within) > .tw-chat-input { position: absolute; width: 1px; height: 1px; padding: 0; border: 0; opacity: 0; }
.rf-chat-folded .tw-chat:not(:focus-within)::after { content: 'Chat (C)'; padding: 1px 8px; background: var(--rf-paper); color: var(--rf-ink); border: 2px solid #7a4a2a; border-radius: 4px; }

.tw-status { background: ${CHAT.slate} !important; color: ${PAPER} !important; }

.rf-button { padding: 4px 10px; border: 1px solid #7a4a2a; border-radius: 3px; background: var(--rf-tint); color: var(--rf-ink);
  font: inherit; cursor: pointer; box-shadow: inset 0 -2px 0 var(--rf-line); }
.rf-button:hover { background: var(--rf-mine); }
.rf-button.on { background: #f2c14e; border-color: #7a4e00; font-weight: 700; box-shadow: none; }

.rf-button.on::before { content: '\\2713  '; }

.rf-clock { display: flex; align-items: center; gap: 6px; font: 700 22px/1 ${SERIF}; font-variant-numeric: tabular-nums; }
.rf-clock svg { display: block; width: 22px; height: 30px; }
.rf-clock.low { color: var(--rf-red); }
`;

/** Puts the look on the page, once. Without a page, as in tests, it does nothing. */
export function applyTheme(): void {
  if (typeof document === 'undefined' || document.getElementById('rf-theme') !== null) return;
  const style = document.createElement('style');
  style.id = 'rf-theme';
  style.textContent = THEME;
  document.head.append(style);
}

/** Folds the chat away, or opens it again. */
export function foldChat(): void {
  document.body.classList.toggle('rf-chat-folded');
}

/** Where the open chat is on the page, or null while it is folded away. */
export function chatBox(): DOMRect | null {
  if (document.body.classList.contains('rf-chat-folded')) return null;
  return document.querySelector('.tw-panels .tw-chat')?.getBoundingClientRect() ?? null;
}

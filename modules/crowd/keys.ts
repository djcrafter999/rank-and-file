import type { KeyHelp } from '../board/welcome-panel.ts';

/** The keys of this module, for the welcome panel's list. */
export const CROWD_KEYS: readonly KeyHelp[] = [
  { key: 'Y', does: 'Talk to your own side' },
  { key: 'P', does: 'Ask for more time, once a match' },
  { key: 'G', does: 'Heckle: then 1 to 8' },
  { key: 'F1 to F8', does: 'Heckle at once' },
  { key: 'H', does: 'Your honours' },
];

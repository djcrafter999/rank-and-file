import type { ComponentValue } from '@flagstone-engine/sim';
import { type BoardView, boardView } from '../board/view.ts';
import type { LongGameState } from './shared.ts';

const NONE = { chalk: 0, soot: 0 } as const;

/** The Long Game as the `board` module's drawing and clicks take a board: one with no players on it. */
export const longView = (state: ComponentValue<typeof LongGameState>): BoardView | null =>
  boardView({
    board: '',
    size: 8,
    phase: 'playing',
    endsAt: null,
    offers: [],
    result: null,
    seated: NONE,
    dithers: NONE,
    flags: NONE,
    shakes: NONE,
    ...state,
  });

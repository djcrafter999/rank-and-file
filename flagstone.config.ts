import { board } from '#board';
import { chess } from '#chess';
import { crowd } from '#crowd';
import { longgame } from '#longgame';
import { audio } from '@flagstone-engine/audio';
import { chat } from '@flagstone-engine/chat';
import { flags } from '@flagstone-engine/flags';
import { particles } from '@flagstone-engine/particles';
import { defineGame } from '@flagstone-engine/schema';

export default defineGame({
  id: 'rank-and-file',
  name: 'Rank & File',
  version: '1.0.0',
  tileSize: 32,
  tickRate: 20,
  // From any stands tile the whole board and both benches are in view.
  viewRadius: 16,
  // A player on any square of a big board sees 7.5 tiles each way to its far side: 15 down.
  // Across, 23 leaves room for the turn panel beside it (modules/board/sight.ts).
  minTiles: { across: 23, down: 15 },
  // No smaller than the words on the page. Names that would run together are cut short (modules/board/names.ts).
  mapText: { names: 13, floating: 14 },
  allowDiagonal: false,
  startMap: 'rank-and-file:midsummer_cross',
  startPosition: { x: 56, y: 72 },
  player: { sprite: 'rank-and-file:villager', speedMs: 200 },
  modules: [
    // Local speech crosses a big board from the stands.
    [chat, { localRange: 14, global: true, whisper: true, maxLength: 200 }],
    [flags, {}],
    [particles, { maxParticles: 2000 }],
    [audio, { musicVolume: 0.4, maxVoices: 16 }],
    [chess, {}],
    [board, {}],
    [crowd, {}],
    [longgame, {}],
  ],
});

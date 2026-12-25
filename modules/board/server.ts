import { defineServer } from '@flagstone-engine/server';
import { type BoardApi, boardModule } from './shared.ts';

export const board = defineServer(boardModule, (ctx): BoardApi => ({ config: ctx.config }));

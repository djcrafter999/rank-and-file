import type {} from '@flagstone-engine/chat/client';
import { defineClient } from '@flagstone-engine/client';
import type { IntentResult } from '@flagstone-engine/sim';
import type {} from '../board/client.ts';
import { rulesPage } from './rules.ts';
import { crowdModule, HeckleIntent, REFUSALS, SIDE_CHANNEL } from './shared.ts';
import { SideInput } from './side-input.ts';

/** Longest line of the chat module (`flagstone.config.ts`). */
const MAX_LINE = 200;

export const crowd = defineClient(crowdModule, (ctx) => {
  const board = ctx.use('board');
  const chat = ctx.use('chat');

  // The side channel (R30): a tab, `/side` from any tab, and key Y.
  chat.channel({ channel: SIDE_CHANNEL, label: 'Side', slash: 'side', color: '#f2c14e' });
  let sideInput: SideInput | undefined;
  board.hud(() => {
    sideInput = new SideInput((text) => chat.submit(`/side ${text}`), MAX_LINE);
    return sideInput.element;
  });
  ctx.bind('KeyY', 'Talk to your side', () => {
    if (board.seat() === null) board.tell(REFUSALS.not_seated ?? '');
    else sideInput?.open();
  });

  // Heckles (R31), on F1 to F8.
  const answer = (result: Promise<IntentResult>): void =>
    void result.then((r) => {
      if (!r.ok) board.tell(REFUSALS[r.code] ?? `Refused (${r.code}).`);
    });
  const heckles = [...ctx.content('heckles')].sort(([, a], [, b]) => a.key.localeCompare(b.key));
  for (const [id, { key, text }] of heckles)
    ctx.bind(key, `Heckle: ${text}`, () => answer(ctx.send(HeckleIntent, { heckle: id })));

  board.rules(rulesPage(ctx.config, heckles.map(([, h]) => h)));
  return {};
});

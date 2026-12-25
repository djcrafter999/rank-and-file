import type {} from '@flagstone-engine/flags/client';
import { defineClient } from '@flagstone-engine/client';
import type { IntentResult } from '@flagstone-engine/sim';
import type {} from '../board/client.ts';
import type {} from '../chess/client.ts';
import { longGameContent, LongGamePanel } from './panel.ts';
import { ChooseIntent, Lectern, longgameModule, REFUSALS, VILLAGE_FLAG, villageOf } from './shared.ts';

export const longgame = defineClient(longgameModule, (ctx) => {
  const flags = ctx.use('flags');
  const [def] = ctx.content('long_games').values();
  if (def === undefined) return {};

  /** Why the last thing this player asked for was refused. */
  let told = '';
  const answer = (result: Promise<IntentResult>): void =>
    void result.then((r) => {
      told = r.ok ? '' : (REFUSALS[r.code] ?? `Refused (${r.code}).`);
    });

  const panel = new LongGamePanel((village) => answer(ctx.send(ChooseIntent, { village })));
  const panelWindow = ctx.panel({
    id: 'longgame',
    title: def.name,
    position: 'top-left',
    mount: (el) => {
      panel.mount(el);
      return undefined;
    },
  });
  ctx.onEntityClick((id) => {
    if (ctx.entity(id)?.get(Lectern) === undefined) return false;
    told = '';
    panelWindow.toggle();
    return true;
  });
  ctx.onFrame(() => {
    if (panelWindow.isOpen) panel.show(longGameContent({ def, village: villageOf(flags.get(VILLAGE_FLAG)) }), told);
  });
  return {};
});

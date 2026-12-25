import type {} from '@flagstone-engine/flags/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { OK, reject } from '@flagstone-engine/sim';
import { placeFigure } from '../board/figures.ts';
import { parseSquare, writePosition } from '../chess/rules.ts';
import { LongGameRun } from './run.ts';
import { ChooseIntent, Lectern, type LongGameApi, longgameModule, VILLAGE_FLAG, VILLAGE_IDS, VILLAGES, villageOf } from './shared.ts';

export const longgame = defineServer(longgameModule, (ctx): LongGameApi => {
  const flags = ctx.use('flags');
  const village = (entity: number) => villageOf(flags.get(entity as EntityId, VILLAGE_FLAG));

  const [place, ...more] = ctx.placed('longgame_anchor');
  if (place === undefined) ctx.log('No map has a longgame_anchor, so there is no Long Game.');
  for (const { entity } of more) ctx.log(`There is one Long Game; the anchor ${entity.id} is left out.`);

  const run = place === undefined ? undefined : new LongGameRun(ctx, place);
  if (run !== undefined)
    ctx.system({
      id: 'longgame:run',
      after: ['core:movement'],
      run(instance) {
        if (instance === run.instance) run.tick();
      },
    });

  // A character chooses once (R39). The browser asks, and only the first answer counts.
  ctx.intent(ChooseIntent, (_instance, entity, { village: chosen }) => {
    if (village(entity) !== null) return reject('village_chosen');
    if (run?.hasNear(entity) !== true) return reject('not_at_the_long_game');
    flags.set(entity, VILLAGE_FLAG, VILLAGES[chosen].flag);
    return OK;
  });

  ctx.command({
    name: 'longgame:village',
    role: 'admin',
    usage: '<player> <upper_cross|nether_cross|none>',
    description: "Changes a character's village, or lets them choose again.",
    run([who = '', name = '']) {
      const player = ctx.findPlayer(who);
      if (player === undefined) return { ok: false, output: `Nobody called ${who || '(nothing)'} is playing.` };
      const chosen = VILLAGE_IDS.find((id) => id === name);
      if (chosen === undefined && name !== 'none') return { ok: false, output: `'${name}' is not a village. Use ${VILLAGE_IDS.join(', ')} or none.` };
      flags.set(player.entity, VILLAGE_FLAG, chosen === undefined ? 0 : VILLAGES[chosen].flag);
      return { ok: true, output: chosen === undefined ? `${player.name} may choose a village again.` : `${player.name} is of ${VILLAGES[chosen].name}.` };
    },
  });

  // The Tally Stone, and the lecterns: two tiles for each village, the first of each with its name.
  const stones = ctx.placed('longgame_tally_stone').map(({ mapId, entity }) => ({ mapId, at: entity, figure: null as EntityId | null }));
  const lecterns = ctx.placed('longgame_lectern').map(({ mapId, entity, props }, i, all) => ({
    mapId,
    at: entity,
    props,
    name: all.findIndex((l) => l.props.village === props.village) === i ? VILLAGES[props.village].name : undefined,
    figure: null as EntityId | null,
  }));
  ctx.system({
    id: 'longgame:figures',
    run(instance) {
      for (const lectern of lecterns) {
        if (ctx.world.instance(lectern.mapId) !== instance) continue;
        if (lectern.figure !== null && instance.entities.exists(lectern.figure)) continue;
        lectern.figure = placeFigure(instance, { at: lectern.at, sprite: 'rank-and-file:furniture', animation: 'lectern', name: lectern.name });
        instance.entities.set(lectern.figure, Lectern, lectern.props);
      }
      for (const stone of stones) {
        if (ctx.world.instance(stone.mapId) !== instance) continue;
        if (stone.figure !== null && instance.entities.exists(stone.figure)) continue;
        stone.figure = placeFigure(instance, { at: stone.at, sprite: 'rank-and-file:furniture', animation: 'tally_stone', name: 'The Tally Stone' });
      }
    },
  });

  return {
    village,
    position: () => (run === undefined ? '' : writePosition(run.game.position)),
    pieceOn: (name) => {
      const square = parseSquare(name);
      return square === null ? undefined : run?.statues.get(square);
    },
  };
});

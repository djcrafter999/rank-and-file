import type {} from '@flagstone-engine/flags/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { OK, Position, reject } from '@flagstone-engine/sim';
import { placeFigure } from '../board/figures.ts';
import { boardLayout, isInEnclosure } from '../board/layout.ts';
import { ChooseIntent, Lectern, type LongGameApi, longgameModule, VILLAGE_FLAG, VILLAGE_IDS, VILLAGES, villageOf } from './shared.ts';

/** The Long Game plays ordinary chess. */
const LAYOUT = boardLayout(8);

export const longgame = defineServer(longgameModule, (ctx): LongGameApi => {
  const flags = ctx.use('flags');
  const village = (entity: number) => villageOf(flags.get(entity as EntityId, VILLAGE_FLAG));

  const [place, ...more] = ctx.placed('longgame_anchor');
  if (place === undefined) ctx.log('No map has a longgame_anchor, so there is no Long Game.');
  for (const { entity } of more) ctx.log(`There is one Long Game; the anchor ${entity.id} is left out.`);

  /** Whether a player stands in the Long Game's enclosure. */
  const isThere = (entity: EntityId): boolean => {
    const instance = ctx.world.instanceOf(entity);
    const at = instance?.entities.get(entity, Position);
    return place !== undefined && at?.floor === 0 && instance?.mapId === place.mapId && isInEnclosure(LAYOUT, place.entity, at);
  };

  // A character chooses once (R39). The browser asks, and only the first answer counts.
  ctx.intent(ChooseIntent, (_instance, entity, { village: chosen }) => {
    if (village(entity) !== null) return reject('village_chosen');
    if (!isThere(entity)) return reject('not_at_the_long_game');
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

  // The lecterns, two tiles for each village. The first tile of each has its name.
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
    },
  });

  return { village };
});

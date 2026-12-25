import type {} from '@flagstone-engine/flags/shared';
import type { EntityId } from '@flagstone-engine/schema';
import { defineServer } from '@flagstone-engine/server';
import { type IntentResult, OK, reject } from '@flagstone-engine/sim';
import { placeFigure } from '../board/figures.ts';
import { parseSquare, writePosition } from '../chess/rules.ts';
import { type Chronicle, NO_GAMES } from './chronicle.ts';
import type { Voter } from './game.ts';
import { LongGameRun } from './run.ts';
import { ChooseIntent, Lectern, LongBackIntent, LongOfferIntent, type LongGameApi, longgameModule, TallyStone, VILLAGE_FLAG, VILLAGE_IDS, VILLAGES, villageOf } from './shared.ts';

/** Games the Tally Stone tells those near of; the chronicle keeps them all. */
const GAMES_SHOWN = 20;

export const longgame = defineServer(longgameModule, (ctx): LongGameApi => {
  const flags = ctx.use('flags');
  const village = (entity: number) => villageOf(flags.get(entity as EntityId, VILLAGE_FLAG));

  const [place, ...more] = ctx.placed('longgame_anchor');
  if (place === undefined) ctx.log('No map has a longgame_anchor, so there is no Long Game.');
  for (const { entity } of more) ctx.log(`There is one Long Game; the anchor ${entity.id} is left out.`);

  const def = ctx.content('long_games').get(place?.props.game ?? '');
  if (place !== undefined && def === undefined) ctx.log(`${place.entity.id} names '${place.props.game}', which is not in content/long_games.`);
  const run = place === undefined || def === undefined ? undefined : new LongGameRun(ctx, place, def);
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

  // A character who earned honours while away has them on their next login (R35).
  ctx.onPlayerEnter((instance, entity) => run?.settle(instance, entity));

  // Offers and backs (R38). Where someone stands and their village say if they have a say.
  const vote = (entity: EntityId, cast: (run: LongGameRun, voter: Voter) => string | null): IntentResult => {
    const voter = run?.voter(entity) ?? 'not_at_the_long_game';
    const refused = run === undefined || typeof voter === 'string' ? String(voter) : cast(run, voter);
    return refused === null ? OK : reject(refused);
  };
  ctx.intent(LongOfferIntent, (_instance, entity, { from, to, promotion }) => {
    const [a, b] = [parseSquare(from), parseSquare(to)];
    if (a === null || b === null) return reject('cannot_go_there');
    return vote(entity, ({ game }, voter) => game.offer(voter, { from: a, to: b, ...(promotion && { promotion }) }));
  });
  ctx.intent(LongBackIntent, (_instance, entity, { offer }) => vote(entity, ({ game }, voter) => game.back(voter, offer)));

  ctx.command({
    name: 'longgame:advance',
    role: 'admin',
    usage: '',
    description: 'Ends the current turn of the Long Game now, as if its clock had run out.',
    run() {
      if (run === undefined) return { ok: false, output: 'There is no Long Game on any map.' };
      run.endTurn();
      return { ok: true, output: run.describe() };
    },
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
      const before = village(player.entity);
      flags.set(player.entity, VILLAGE_FLAG, chosen === undefined ? 0 : VILLAGES[chosen].flag);
      // A back this turn was for the village they have left.
      if (chosen !== before) run?.withdraw(player.entity);
      return { ok: true, output: chosen === undefined ? `${player.name} may choose a village again.` : `${player.name} is of ${VILLAGES[chosen].name}.` };
    },
  });

  // The Tally Stone, and the lecterns: two tiles for each village, the first of each with its name.
  const stones = ctx.placed('longgame_tally_stone').map(({ mapId, entity }) => ({ mapId, at: entity, figure: null as EntityId | null, told: null as Chronicle | null }));
  const lecterns = ctx.placed('longgame_lectern').map(({ mapId, entity, props }, i, all) => ({
    mapId,
    at: entity,
    props,
    name: all.findIndex((l) => l.props.village === props.village) === i ? VILLAGES[props.village].name : undefined,
    figure: null as EntityId | null,
  }));
  ctx.system({
    id: 'longgame:figures',
    after: ['longgame:run'],
    run(instance) {
      for (const lectern of lecterns) {
        if (ctx.world.instance(lectern.mapId) !== instance) continue;
        if (lectern.figure !== null && instance.entities.exists(lectern.figure)) continue;
        lectern.figure = placeFigure(instance, { at: lectern.at, sprite: 'rank-and-file:furniture', animation: 'lectern', name: lectern.name });
        instance.entities.set(lectern.figure, Lectern, lectern.props);
      }
      for (const stone of stones) {
        if (ctx.world.instance(stone.mapId) !== instance) continue;
        if (stone.figure === null || !instance.entities.exists(stone.figure)) {
          stone.figure = placeFigure(instance, { at: stone.at, sprite: 'rank-and-file:furniture', animation: 'tally_stone', name: 'The Tally Stone' });
          stone.told = null;
        }
        const chronicle = run?.chronicle ?? NO_GAMES;
        if (stone.told === chronicle) continue;
        stone.told = chronicle;
        instance.entities.set(stone.figure, TallyStone, { ...chronicle, games: chronicle.games.slice(0, GAMES_SHOWN) });
      }
    },
  });

  return {
    village,
    position: () => (run === undefined ? '' : writePosition(run.game.position)),
    result: () => run?.game.result ?? null,
    chronicle: () => run?.chronicle ?? NO_GAMES,
    ticksLeft: () => run?.game.ticksLeft ?? 0,
    offers: () => run?.offerViews() ?? [],
    pieceOn: (name) => {
      const square = parseSquare(name);
      return square === null ? undefined : run?.statues.get(square);
    },
  };
});

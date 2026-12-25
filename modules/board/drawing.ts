import { fileURLToPath } from 'node:url';
import { type AudioBackend, audio, createAudio } from '@flagstone-engine/audio/client';
import { audioModule } from '@flagstone-engine/audio/shared';
import type { Bot } from '@flagstone-engine/bots';
import { chatModule } from '@flagstone-engine/chat/shared';
import { defineClient, type EffectItem, type HeadlessClient, headlessClient } from '@flagstone-engine/client';
import { flags } from '@flagstone-engine/flags/client';
import { particles } from '@flagstone-engine/particles/client';
import { particlesModule } from '@flagstone-engine/particles/shared';
import { clientContent, openProject } from '@flagstone-engine/server';
import { chess } from '../chess/client.ts';
import { chessModule } from '../chess/shared.ts';
import { crowd } from '../crowd/client.ts';
import { crowdModule } from '../crowd/shared.ts';
import { longgame } from '../longgame/client.ts';
import { longgameModule } from '../longgame/shared.ts';
import { board } from './client.ts';
import { boardModule } from './shared.ts';
import { GREEN } from './testing.ts';

/** Helpers for tests of what the browser draws. */

export type SpriteItem = Extract<EffectItem, { kind: 'sprite' }>;

const { project } = await openProject(fileURLToPath(new URL('../..', import.meta.url)));
if (project === null) throw new Error('The game does not load.');
export const PROJECT = project;
const content = clientContent(project, 0, {
  ...particlesModule.contentTypes,
  ...audioModule.contentTypes,
  ...chessModule.contentTypes,
  ...boardModule.contentTypes,
  ...crowdModule.contentTypes,
  ...longgameModule.contentTypes,
});

/** The game needs chat to be there, and draws nothing with it; its real browser part needs a page. */
const chat = defineClient(chatModule, () => ({ channel: () => {}, submit: () => {}, print: () => {} }));

/** The game's browser part without a page, fed what a bot was sent. It can be `only` some modules, and play its sounds on a `speaker`. */
export function clientOf(bot: Bot, { only, speaker }: { only?: readonly string[]; speaker?: AudioBackend } = {}): HeadlessClient {
  const sound = speaker === undefined ? audio : createAudio(() => speaker);
  const client = headlessClient({ content, modules: [chat, flags, particles, sound, chess, board, longgame, crowd], ...(only && { only }) });
  for (const message of bot.received) client.receive(message);
  return client;
}

/** Everything the browser draws over the green, some time after the page opened. */
export const itemsOf = (client: HeadlessClient, nowMs = 0): readonly EffectItem[] =>
  client.effects({
    nowMs,
    tileSize: 32,
    zoom: 1,
    originX: 0,
    originY: 0,
    width: 3584,
    height: 2560,
    bounds: { x0: 0, y0: 0, x1: 112, y1: 80 },
    mapId: GREEN,
    floor: 0,
    highestFloor: 0,
    underRoof: false,
  }).world;

/** What the browser draws once it has been open for some time, at ten frames a second, so that the glow of an offer is there. */
export function itemsAfter(client: HeadlessClient, ms: number): readonly EffectItem[] {
  let items = itemsOf(client);
  for (let now = 0; now <= ms; now += 100) {
    client.setClock(now);
    client.frame(now);
    items = itemsOf(client, now);
  }
  return items;
}

/** The sprites the browser draws over the green, by sheet. */
export const drawn = (client: HeadlessClient, sprite: string): SpriteItem[] =>
  itemsOf(client).filter((i): i is SpriteItem => i.kind === 'sprite' && i.sprite === sprite);

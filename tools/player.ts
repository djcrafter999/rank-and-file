import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, openSync, rmSync } from 'node:fs';
import { createConnection, createServer } from 'node:net';
import { text } from 'node:stream/consumers';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { type Bot, connectBot } from '@flagstone-engine/bots';
import { PlayerView } from './player-view.ts';

/**
 * Lets somebody who can only run commands, such as an AI agent, play as one
 * character of a running server. The first command logs the character in and
 * leaves a process behind that stays in the world; each later command asks
 * it for one thing and prints the answer:
 *
 *   node tools/player.ts ann join --url http://127.0.0.1:3000
 *   node tools/player.ts ann help
 *
 * It knows only what the server sent this character. What is printed and what
 * may be done is the game's part, in `player-view.ts`; nothing here is about
 * this game.
 */
const FOLDER = fileURLToPath(new URL('../data/players/', import.meta.url));
/** How long after an action its effects are waited for before the answer is printed. */
const SETTLE_MS = 250;
/** Longest `wait`, kept under the two minutes many agents give a command. */
const WAIT_SECONDS = 100;

const COMMANDS = `  join --url <url>   log in and stay in the world
  look               print everything you can see
  wait [seconds]     sleep until something needs you (at most ${WAIT_SECONDS} seconds), then print it
  quit               log out`;

const [name = '', command = 'help', ...args] = process.argv.slice(2);
if (!/^[a-z][a-z0-9_]{1,15}$/i.test(name)) {
  console.error(`Usage: node tools/player.ts <name> <command>\n${COMMANDS}`);
  process.exit(2);
}
const socketPath = `${FOLDER}${name}.sock`;

/** Asks this character's process for one thing. Null when there is no such process. */
async function ask(words: readonly string[]): Promise<string | null> {
  const socket = createConnection({ path: socketPath, allowHalfOpen: true });
  try {
    await new Promise<void>((done, fail) => socket.once('connect', done).once('error', fail));
  } catch {
    return null;
  }
  socket.end(JSON.stringify(words));
  return text(socket);
}

/** Runs one command of a logged-in character and says what to print. */
async function run(bot: Bot, view: PlayerView, [verb = '', ...rest]: readonly string[]): Promise<string> {
  if (bot.closedReason !== null) return `You are no longer connected: ${bot.closedReason}. Use quit, then join.`;
  if (verb === 'help') return `${COMMANDS}\n${view.help()}`;
  if (verb === 'look') return view.screen();
  if (verb === 'wait') {
    const asked = Number(rest[0] ?? WAIT_SECONDS);
    const until = Date.now() + Math.min(WAIT_SECONDS, Number.isFinite(asked) ? asked : WAIT_SECONDS) * 1000;
    while (!view.needsYou() && Date.now() < until && bot.closedReason === null) await sleep(50);
    return view.needsYou() ? view.screen() : `${view.brief()}\nNothing needs you yet. Wait again.`;
  }
  const said = await view.act(verb, rest);
  if (said === null) return `There is no command '${verb}'.\n${COMMANDS}\n${view.help()}`;
  await sleep(SETTLE_MS);
  return `${said}\n${view.brief()}`;
}

/** Stays in the world as the character and answers `ask` until told to quit. */
async function serve(url: string): Promise<void> {
  const bot = await connectBot(url, { name });
  const content: unknown = await (await fetch(new URL('/game/content.json', url))).json();
  const view = new PlayerView(bot, content);
  setInterval(() => view.watch(), 50);
  const log = (entry: object): void => appendFileSync(`${FOLDER}${name}.jsonl`, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
  view.onNews = (news) => log({ news });
  rmSync(socketPath, { force: true });
  const server = createServer({ allowHalfOpen: true }, (socket) => {
    socket.on('error', () => undefined);
    let asked = '';
    // Not `text(socket)`, which closes the socket once it is read.
    socket.setEncoding('utf8').on('data', (part) => (asked += part));
    socket.on('end', async () => {
      const words = JSON.parse(asked) as string[];
      const began = Date.now();
      const quits = words[0] === 'quit';
      const answer = quits ? 'You have left the world.' : await run(bot, view, words).catch((e: unknown) => `That failed: ${String(e)}`);
      log({ command: words, ms: Date.now() - began, answer });
      socket.end(answer, () => {
        if (!quits) return;
        bot.close();
        rmSync(socketPath, { force: true });
        process.exit(0);
      });
    });
  });
  server.listen(socketPath);
}

const option = (key: string): string | undefined => (args.includes(key) ? args[args.indexOf(key) + 1] : undefined);
const url = option('--url') ?? 'http://127.0.0.1:3000';
mkdirSync(FOLDER, { recursive: true });

if (command === 'serve') await serve(url);
else if (command !== 'join') {
  const answer = await ask([command, ...args]);
  console.log(answer ?? `${name} is not in the world. Use join first.`);
  if (answer === null) process.exitCode = 1;
} else {
  let answer = await ask(['look']);
  if (answer === null) {
    const errors = openSync(`${FOLDER}${name}.err`, 'w');
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), name, 'serve', '--url', url], { detached: true, stdio: ['ignore', errors, errors] });
    child.unref();
    for (let i = 0; i < 100 && answer === null && child.exitCode === null; i++) {
      await sleep(200);
      answer = await ask(['look']);
    }
  }
  console.log(answer ?? `${name} could not join; see data/players/${name}.err`);
  if (answer === null) process.exitCode = 1;
}

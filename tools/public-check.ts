// Checks that nothing private goes into this public repository.
//
//   node tools/public-check.ts                 files, and commits not on origin/main
//   node tools/public-check.ts --text <file>   the text of a pull request, issue or comment, before posting
//
// On a pull request, CI also checks its branch, title and text.
//
// Private words are not listed here. They come from PRIVATE_WORDS, one per
// line; a line `allow:<address>` is an email address that commits may use.
// A finding says where and what kind, and never repeats the text it found.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export interface Rules {
  /** Words that must not appear anywhere. */
  words: RegExp[];
  /** Email addresses that may appear, besides GitHub's no-reply ones. */
  addresses: string[];
  /** Private repositories that only the plugin setting may name. */
  repositories: RegExp[];
}

export interface Finding {
  where: string;
  kind: string;
}

const SETTINGS = '.claude/settings.json';
const PUBLIC_REPOSITORIES = ['rank-and-file', 'flagstone-engine'];

/** Kinds of text that are private whatever they say. Safe to look for in pictures and sounds too. */
const SHAPES: [kind: string, shape: RegExp][] = [
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['a GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/g],
  ['an API key', /\b(?:sk-[A-Za-z0-9_-]{20,}|(?:AKIA|ASIA)[A-Z0-9]{16}\b|AIza[A-Za-z0-9_-]{35}|npm_[A-Za-z0-9]{36}|xox[abprs]-[A-Za-z0-9-]{10,})/g],
  ['a signed token', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  // The bare address claude.ai/code is the product's own page, which GitHub footers link to.
  ['a link to a private page', /\bclaude\.ai\/(?!code(?![\w/?#-]))[a-z]/gi],
  ['the ID of a private page', /\b(?:session|cmsg|chan|cse)_0[A-Za-z0-9]{15,}/g],
];

/** Kinds that random bytes can look like, so only text is checked for them. */
const TEXT_SHAPES: [kind: string, shape: RegExp][] = [
  ['a password in a URL', /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@"'`<>${}]+:[^\s/@"'`<>${}]+@/gi],
  ['a password or key', /\b(?:password|passwd|secret|token|api[_-]?key)["']?\s*[:=]\s*(["'])(?!\1)[^"'\s${}]{8,}\1/gi],
  ['a folder in someone’s home', /(?:\/home\/|\/Users\/|[A-Z]:\\Users\\)[A-Za-z0-9]/g],
  [
    'an issue number of a private repository',
    /\b(?:issues?|pull requests?|PRs?)\s+#?\d+\b[^.]{0,60}\bprivate\s+(?:[a-z]+\s+)?(?:repositor|tracker)/gi,
  ],
];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g;
const OWNED_REPOSITORY = /\bdjcrafter999\/([A-Za-z0-9._-]*[A-Za-z0-9_-])/gi;

/** Finds a word in any case, also when its parts are split by a space, dot, hyphen or underscore. */
const wordShape = (word: string) =>
  new RegExp([...word].map((c) => c.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')).join('[ ._-]?'), 'gi');

export function readRules(list: string, settings: string): Rules {
  const lines = list.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const markets: Record<string, { source?: { repo?: string } }> = JSON.parse(settings).extraKnownMarketplaces ?? {};
  const names = Object.values(markets).flatMap((m) => m.source?.repo?.split('/').at(-1) ?? []);
  return {
    words: lines.filter((l) => !l.startsWith('allow:')).map(wordShape),
    addresses: lines.filter((l) => l.startsWith('allow:')).map((l) => l.slice(6).trim().toLowerCase()),
    repositories: names.map(wordShape),
  };
}

/** Whether a commit may be written with this address. */
export const commitAddress = (email: string, rules: Rules) =>
  /^(?:[^@\s]+@users\.noreply\.github\.com|noreply@github\.com)$/i.test(email) ||
  rules.addresses.includes(email.toLowerCase());

/** Whether text may show this address: also other no-reply ones, names kept for examples, and git remotes. */
const shownAddress = (email: string, rules: Rules) =>
  commitAddress(email, rules) || /^noreply@|^git@|@(?:.+\.)?example\.(?:com|org|net)$/i.test(email);

const isBinary = (bytes: Buffer) => bytes.subarray(0, 8000).includes(0);

export function checkText(where: string, bytes: string | Buffer, rules: Rules, isSettings = false): Finding[] {
  const binary = typeof bytes !== 'string' && isBinary(bytes);
  const text = typeof bytes === 'string' ? bytes : bytes.toString(binary ? 'latin1' : 'utf8');
  const found: Finding[] = [];
  const add = (kind: string, at: number) =>
    found.push({ where: binary ? where : `${where}, line ${text.slice(0, at).split('\n').length}`, kind });

  for (const word of rules.words) for (const m of text.matchAll(word)) add('a private word', m.index);
  for (const [kind, shape] of SHAPES) for (const m of text.matchAll(shape)) add(kind, m.index);
  if (!isSettings)
    for (const name of rules.repositories) for (const m of text.matchAll(name)) add('the name of a private repository', m.index);
  if (binary) return found;

  for (const [kind, shape] of TEXT_SHAPES) for (const m of text.matchAll(shape)) add(kind, m.index);
  for (const m of text.matchAll(EMAIL)) if (!shownAddress(m[0], rules)) add('an email address', m.index);
  if (!isSettings)
    for (const m of text.matchAll(OWNED_REPOSITORY))
      if (!PUBLIC_REPOSITORIES.includes(m[1].toLowerCase().replace(/\.git$/, '')))
        add('a repository that is not known to be public', m.index);
  return found;
}

export function checkPerson(where: string, name: string, email: string, rules: Rules): Finding[] {
  const found = checkText(where, name, rules).map(({ kind }) => ({ where, kind: `${kind} in the name` }));
  if (!commitAddress(email, rules)) found.push({ where, kind: 'an address that is not GitHub’s no-reply one' });
  return found;
}

const git = (args: string[], input?: string) => execFileSync('git', args, { input, maxBuffer: 1 << 30 });
const parts = (out: Buffer) => out.toString().split('\0').filter(Boolean);

interface FileVersion {
  id: string;
  path: string;
  /** Said before the path, for a version that is only in an older commit. */
  commit: string;
}

/** Reads all the files with one call of git, since a call for each is slow. */
function checkFiles(files: FileVersion[], rules: Rules): Finding[] {
  const out = git(['cat-file', '--batch'], files.map((f) => `${f.id}\n`).join(''));
  const found: Finding[] = [];
  let at = 0;
  for (const { id, path, commit } of files) {
    const start = out.indexOf(10, at) + 1;
    const header = out.toString('utf8', at, start - 1);
    const [, size] = /^\w+ blob (\d+)$/.exec(header) ?? [];
    if (size === undefined) throw new Error(`git can't read file ${id}`);
    const end = start + Number(size);
    at = end + 1;
    const isSettings = path === SETTINGS;
    const inName = checkText('', path, rules, isSettings);
    // A path with something private in it is not repeated.
    const shown = inName.length > 0 ? `file ${id.slice(0, 10)}` : path;
    for (const { kind } of inName) found.push({ where: `${commit}the name of ${shown}`, kind });
    for (const f of checkText(shown, out.subarray(start, end), rules, isSettings))
      found.push({ ...f, where: commit + f.where });
  }
  return found;
}

function checkRepository(base: string, head: string, rules: Rules): Finding[] {
  const found: Finding[] = [];
  const files = new Map<string, FileVersion>();
  const add = (id: string, path: string, commit: string) => {
    const key = `${id} ${path}`;
    if (!files.has(key)) files.set(key, { id, path, commit });
  };
  for (const entry of parts(git(['ls-tree', '-rz', head]))) {
    const [, type, id, path] = /^\d+ (\w+) (\w+)\t(.*)$/s.exec(entry)!;
    if (type === 'blob') add(id, path, '');
  }
  for (const commit of git(['rev-list', head, `^${base}`]).toString().split('\n').filter(Boolean)) {
    const short = `commit ${commit.slice(0, 10)}`;
    const [author, authorEmail, committer, committerEmail, message] = git([
      'show', '-s', '--format=%an%x00%ae%x00%cn%x00%ce%x00%B', commit,
    ]).toString().split('\0');
    found.push(...checkPerson(`${short}, author`, author, authorEmail, rules));
    found.push(...checkPerson(`${short}, committer`, committer, committerEmail, rules));
    found.push(...checkText(`${short}, message`, message, rules));
    // Each commit's files, so that one added and removed again is seen too.
    // -m compares a merge with each parent.
    const changes = parts(git(['diff-tree', '-r', '-m', '--root', '--no-commit-id', '--no-renames', '-z', commit, '--']));
    for (let i = 0; i + 1 < changes.length; i += 2) {
      const [, mode, , id] = changes[i].split(' ');
      if (mode !== '160000' && !/^0+$/.test(id)) add(id, changes[i + 1], `${short}, `);
    }
  }
  return [...checkFiles([...files.values()], rules), ...found];
}

function main(args: string[]) {
  const list = process.env.PRIVATE_WORDS ?? '';
  const rules = readRules(list, readFileSync(SETTINGS, 'utf8'));
  const inCI = process.env.GITHUB_ACTIONS === 'true';
  const found: Finding[] = [];

  if (args[0] === '--text') {
    found.push(...checkText('the text', readFileSync(args[1], 'utf8'), rules));
  } else {
    // The event is read from its file: a value passed through the workflow would show in the log.
    const event = inCI ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH!, 'utf8')) : {};
    const pr = event.pull_request;
    const branch: string = pr?.head.ref ?? git(['branch', '--show-current']).toString().trim();
    found.push(...checkRepository(pr?.base.sha ?? 'origin/main', pr?.head.sha ?? 'HEAD', rules));
    found.push(...checkText('the branch name', branch, rules));
    if (pr) {
      found.push(...checkText('the pull request’s title', pr.title, rules));
      found.push(...checkText('the pull request’s text', pr.body ?? '', rules));
    }
  }

  const report = [...new Set(found.map((f) => `${f.where}: ${f.kind}`))];
  if (rules.words.length === 0) {
    const missing = 'The list of private words is not set, so private words were NOT checked. Everything else was.';
    console.log(inCI ? `::warning title=Public check::${missing}` : missing);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**Warning:** ${missing}\n`);
  }
  for (const line of report) console.log(inCI ? `::error title=Public check::${line}` : line);
  console.log(report.length === 0 ? 'Public check: nothing found.' : `Public check: ${report.length} found. The text itself is not shown.`);
  process.exitCode = report.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));

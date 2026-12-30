import { expect, test } from 'vitest';
import { checkPerson, checkText, commitAddress, readRules } from '../tools/public-check.ts';

// Samples are put together from parts, so that this file passes the check itself.
const join = (...parts: string[]) => parts.join('');
const settings = JSON.stringify({ extraKnownMarketplaces: { x: { source: { repo: 'someone/secret-plugin' } } } });
const rules = readRules('Wobble\n\nallow:Public@Example.com\n', settings);
const kinds = (text: string | Buffer, isSettings = false) => checkText('f', text, rules, isSettings).map((f) => f.kind);

test.each([
  ['a private key', join('-----BEGIN RSA ', 'PRIVATE KEY-----')],
  ['a GitHub token', join('gh', 'p_', 'a1'.repeat(18))],
  ['a GitHub token', join('github', '_pat_', 'a1'.repeat(18))],
  ['an API key', join('sk', '-ant-', 'a1'.repeat(18))],
  ['an API key', join('AK', 'IA', 'ABCDEFGH12345678')],
  ['a signed token', join('ey', 'JhbGciOiJIUzI1', '.ey', 'JzdWIiOiIxMjM0', '.abcdefghijkl')],
  ['a link to a private page', join('https://claude', '.ai/code/x')],
  ['a link to a private page', join('https://claude', '.ai/code?x=1')],
  ['a link to a private page', join('https://claude', '.ai/share/x')],
  ['the ID of a private page', join('session', '_01', 'Ab'.repeat(10))],
  ['a password in a URL', join('postgres://bob:', 'hunter2@db/x')],
  ['a password or key', join('pass', 'word: "correct-horse"')],
  ['a folder in someone’s home', join('/Us', 'ers/bob/game')],
  ['an email address', join('bob', '@', 'work.test')],
  ['an issue number of a private repository', join('issue 12 in the engine’s ', 'private\n  development repository')],
  ['a repository that is not known to be public', join('djcrafter999', '/other')],
  ['the name of a private repository', 'from the secret-plugin'],
  ['a private word', 'a WOBBLE here'],
  ['a private word', 'a wob-ble here'],
])('finds %s', (kind, text) => {
  expect(kinds(text)).toContain(kind);
});

test('lets ordinary text through', () => {
  const text = [
    'git@github.com:x/y, noreply@github.com, someone@example.com, public@example.com',
    'github.com/djcrafter999/rank-and-file/issues/12 and djcrafter999/flagstone-engine.',
    '@flagstone-engine/cli@1.4.0, issue #12 here, https://claude.com/claude-code, [x](https://claude.ai/code)',
    'password: `bot-${name}-password`, https://example.com:3000/a@b',
  ].join('\n');
  expect(kinds(text)).toEqual([]);
});

test('says the line and the kind, never the text', () => {
  expect(checkText('a.md', 'one\ntwo wobble', rules)).toEqual([{ where: 'a.md, line 2', kind: 'a private word' }]);
});

test('looks inside pictures, but not for shapes that random bytes have', () => {
  expect(kinds(Buffer.from('\0\0 a wobble'))).toEqual(['a private word']);
  expect(kinds(Buffer.from(join('\0\0 q', '@', 'z.ab')))).toEqual([]);
});

test('only the plugin setting may name the private repository', () => {
  expect(kinds(settings, true)).toEqual([]);
  expect(kinds(settings)).toContain('the name of a private repository');
});

test('commits use a no-reply address of GitHub, or one the list allows', () => {
  expect(commitAddress('1+bob@users.noreply.github.com', rules)).toBe(true);
  expect(commitAddress('public@example.com', rules)).toBe(true);
  expect(commitAddress(join('noreply', '@', 'elsewhere.test'), rules)).toBe(false);
  expect(checkPerson('c', 'Wobble B', '1+bob@users.noreply.github.com', rules)).toEqual([
    { where: 'c', kind: 'a private word in the name' },
  ]);
});

test('without a list, everything else is still checked', () => {
  const none = readRules('', settings);
  expect(checkText('f', 'wobble', none)).toEqual([]);
  expect(checkText('f', 'secret-plugin', none)).toHaveLength(1);
});

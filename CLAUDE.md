# Rank & File

A Flagstone game (top-down, tile-based, multiplayer, in the browser).

## Read first

1. `docs/design.md`: what the game is. Keep it current.
2. `AUTHORING.md`: the folder, the content formats, scripts and tests.
   `npx flagstone docs` has the full reference.
3. The open issues of this repository that the task touches: they are
   the backlog.

## How to work

- Change the game in small steps. After each: `npx flagstone validate`,
  then `npx flagstone test`. Both must pass before you move on.
- Look at your maps (`npx flagstone map ascii <map>`) and, for art and UI,
  take a screenshot (`npx flagstone screenshot --out shot.png`) and look at it.
- Start new content from existing objects (`npx flagstone content new
  <type> <name> --from <id>`); add art with `npx flagstone art`.
- Write a scenario test in `tests/` for every rule a script implements.
- Use `--json` when you parse a command's output.
- When a rule, map or system changes, update `docs/design.md` in the same
  commit. Ideas and bugs for later become issues, not notes.
- Commits are small, one change each, with an imperative subject
  (`maps: add the mill`). Work on a branch and open a pull request;
  CI (`.github/workflows/ci.yml`) runs validate, test and build.
- Commit `package-lock.json`: CI installs from it with `npm ci`.

## Team rules

- Merging and approvals follow the project instructions.
- Every pull request that changes what players see or hear shows it in the description: screenshots taken after the work is done, or a capture where motion matters.
- End each milestone with a visual HTML report: what was built, screenshots and captures, test results, and what is next. Don't wait for it to be viewed.
- Keep every @flagstone-engine package at the same exact version, with no ^ range.
- Write each known engine problem and any stand-in for it in docs/engine-notes.md, and open an issue here labelled "engine" to remove the stand-in later.

## Public check

This repository is public. `.github/workflows/public-check.yml` runs
`tools/public-check.ts` on every pull request. It looks through the files,
every commit's changes, message, author and committer, and the branch, title
and text of the pull request.

- It looks for keys, tokens and passwords; email addresses; links to private
  pages and their IDs; names and issue numbers of private repositories; and a
  list of private words. Commits use GitHub's no-reply address.
- The words are in the repository secret `PRIVATE_WORDS`. Never write them in
  a file, a log or a pull request. A run without the list shows a warning.
- It says where a finding is and what kind, not what it says. It can't read
  pictures or judge meaning, so read your own changes too.
- Before a push: commit, then `node tools/public-check.ts`. Before posting on
  GitHub: `node tools/public-check.ts --text <file>`.
- Fix what it finds. Never loosen or skip it to get green.

## Rules

- Content is JSON in `content/`; logic is TypeScript in `scripts/`.
- Scripts are deterministic: use `ctx.rng` and ticks, never `Math.random`
  or `Date`.
- IDs are `rank-and-file:<name>`.
- `data/` holds the database and generated files: never commit it.
- Art packs as bought go in `art-source/`, which git ignores. Only what
  `npx flagstone art` imports into `content/` is committed. List every
  art, sound and music source with its license in `CREDITS.md`. A
  repository holding paid art stays private.

## The engine

- Do not edit `node_modules/` or the engine, and do not work around an
  engine bug in the game. Stop and report it instead.
- Send engine problems to the flagstone-engine project as a message, with
  the plugin's `engine-bug-report` skill. Don't file or comment on the
  engine's repository. Search its open and closed issues first: a closed
  one may name the release that fixes it. Include the engine version (from
  `package-lock.json`), the command and its full output with the problem
  code, and a failing scenario test that shows the problem as the
  smallest repro. Never push to that repository.
- A module only this game needs lives here (`npx flagstone module new
  <id>`). One that any game could use is proposed to the flagstone-engine
  project as a message too.
- Upgrade the engine only in a round the director starts, in a pull
  request of its own. Read the
  [CHANGELOG](https://github.com/djcrafter999/flagstone-engine/blob/main/CHANGELOG.md),
  run `npm install --save-exact @flagstone-engine/cli@<version>` with that
  round's version, and the same for each `@flagstone-engine/*` package in
  `package.json` (all at one version), then validate and test.

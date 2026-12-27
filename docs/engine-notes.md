# Rank & File: engine notes

- **Targets:** Flagstone v1.4.0, every engine package pinned to exactly
  1.4.0. Written on v1.2.2, started on 1.3.0, moved to 1.4.0 on 2026-12-27
- **Packet made:** 2026-12-22, Game Studio round 2026-12-v1.2.2-r7

## What v1.4.0 changed for this game

Every test passed on 1.4.0 with no change to the game's code, and a save
made on 1.3.0 (honours, a board record, a Long Game under way) loaded with
nothing gone. There is no database migration.

- **Walkers in a crowd no longer freeze for good.** One that stepped aside
  walks on after 10 steps at most, and one that waits behind others looks for
  another way after 10 seconds or stops. The game had no stand-in for it.
- **Tile changes and transfers are in the engine's module guide,** under
  "Changing the world from a module", so that gap is closed. What the guide
  says agrees with "Proved on the engine" below, which stays, with its test.
- **`ctx.savedStore`** is a module's store whose writes commit with the
  characters, in one transaction. `ctx.store` still writes at once.
- **A guard can name an action** and then gets its checked details. See
  "Two kinds of guard".
- **The server gives login memory back,** about 70 MB, with one line that a
  game made earlier adds itself. It is in the `Dockerfile` and
  `deploy/rank-and-file.service`. It counts from the next deploy.
- **Nothing changed in the browser client, the chat module's code or the
  particles module,** so every gap below that is about them is still open.
- **Looked at, and no matter here:** everything for `building`, `inventory`,
  `skills`, `npc`, `combat` and `dialogue`, which are off; short names for
  player commands, since every command of the game is an admin's; sounds that
  stay in one copy of a map, since the green is one shared copy.

## What v1.3.0 changed for this game

This packet was written on v1.2.2 and checked on 2026-12-25 against
v1.3.0 (released 2026-12-24): its release notes, source and open issues.
Nothing was run.

- **No engine module's code changed,** so the module facts here hold.
  The open engine issues named below are still open.
- **Saving got cheaper, which changes nothing here.** A save now writes
  only what changed. The green saves no tiles or entities, and the Long
  Game and the board records are in module stores, which still write at
  once.
- **Long walks no longer stop for good** at the first person in the way,
  a v1.2.2 bug that a crowded green would have met, and a bot's walk no
  longer reports "stopped" while it waits for someone. Start on v1.3.0
  or later.

## Read in the engine at the start

The game started on v1.3.0. The kickoff read the installed 1.3.0
source again for what the plan leans on. The next section has what was run.

- **Several transfers in one tick run in the order they were asked for,**
  after that tick's intents and systems (`World.step` in `sim`). Each one
  looks for a free tile only when its turn comes, so asking for the taken
  piece first and the mover second should put the mover exactly on the
  square. The call is `MapInstance.requestTransfer`.
- **A module can colour an entity's name tag** (`labelColor` in
  `ClientContext.decorate`). It is not a sprite tint or a second line, so
  that gap stays open, but it can help tell Chalk from Soot.
- **`ChatClientApi.submit('/side ...')` sends to the side channel,** so the
  game's own one-line input for key Y uses it. Opening the chat window's
  input on a channel is still missing.
- **A map saves run-time tile changes only with `persistence.tiles` on,**
  which is off by default. Leave it off, so gates are open after a restart
  (R37).

## Proved on the engine

Run on 1.3.0 on 2026-12-25 and on 1.4.0 on 2026-12-27 by
`modules/board/engine.test.ts`. Keep that
file: it catches an engine change under the game. No fallback was needed.

- **A plain spawned entity** with a position, a sprite, a name and the core
  blocker holds its tile (`occupied`). With the core `Unsaved` mark it is
  gone after a restart even on a map that saves its entities.
- **One tick is enough to play a capture.** Destroying the taken statue, or
  asking for the taken player's transfer first, and then asking for the
  mover's transfer puts the mover exactly on the square. Asked for in the
  other order, the mover is pushed to the nearest free tile. So: empty the
  square first, always.
- **Writing a position in the same tick does the same without a transfer.**
  With the square emptied first, the mover is exactly on it when the tick
  ends, and their client gets a change of position and no new map.
- **A transferred player's client is sent the map again** (`enter`), even
  within one map, and `onPlayerArrive` runs. State the client needs must
  survive that: keep it in components, not in one-off events.
- **Setting a gate to rope** refuses a step (`blocked`) and a click-to-move
  (`no_path`); `clearTile` opens it again.
- **A guard** can refuse `core:step` and `core:moveTo` for one entity by
  name while its chat still works. A walk already under way is not an
  intent, so seating a player must also stop them (a transfer does).

- **A test runs the server's module parts,** so `flagstone.config.ts` gives a
  headless client nothing to draw. Import `client.ts` files directly, as
  `modules/board/overlay.test.ts` does.

## Modules

| Module | On? | Config that matters (in words) | Why |
|--------|-----|--------------------------------|-----|
| chat | Yes (M1) | Local range 14 so speech crosses a big board from the stands; global and whisper on; longest line 200; flood limit default (5 lines in 5 seconds). The `crowd` module adds the `crowd:side` channel. | The argument is the game (R30, R31) |
| flags | Yes (M3) | Default limit of 1,000 flags a character; the game uses 18. | Honours and the village (R35, R39) |
| particles | Yes (M6) | Default cap of 2,000 particles a frame. | Offer glow, capture, check, promotion, mate |
| audio | Yes (M6) | Music volume 0.4; map music `rank-and-file:green_afternoon`; 16 voices. A map has one music track, so the game's browser code starts `rank-and-file:birdsong` as a named loop. | Knock, tick, bell and the rest |
| stats, inventory, combat, npc, quests, shops, dialogue, skills, trade, parties, guilds, pvp, instances, building, lighting, weather | No | | Pieces do not fight, carry, level, trade or build; sides belong to a match, not a party or guild; the green is one shared map in daylight |

List the four modules one by one in the game config. Do not start from
kit-rpg: the game uses one of its 16 modules.

Project settings: tile size 32, tick rate 20, diagonal walking off,
walking time 200 ms a tile, view radius 16 (from any stands tile the
whole board and both benches are in view), start map
`rank-and-file:midsummer_cross`, start position (56,72), linger time
the default 10 s, 5 characters an account.

## Game-local modules

| Id | What it does | Depends on | Milestone |
|----|--------------|------------|-----------|
| `chess` | Rules library for the standard and Los Alamos variants: legal moves, applying a move, check, mate, stalemate, automatic draws, material count, positions as one line of text. Shared by server and browser. Content type `pieces`. | none | M1 (standard core), M2 (castling, en passant, promotion, draws), M4 (Los Alamos) |
| `board` | Content types `boards` and `umpire_lines`; placed types `board_anchor`, `board_signpost`, `board_noticeboard`; phases, seating, statues, the rope and gates, the walking guard, offers, backs, the clock, playing moves, the bench, stepping in, leaving, switches, match end, records; the overlay, HUD, roster, rules, welcome and record panels; Umpire figures and lines; the `board:*` commands | chess, chat, flags (from M4, for the welcome flag) | M1, growing to M4 |
| `crowd` | The `crowd:side` channel, heckles (content type `heckles`), points of order, calling, the caller's ribbon, honours, titles, the honours panel | board, chat, flags | M3 |
| `longgame` | Content type `long_games`; placed types `longgame_anchor`, `longgame_lectern`, `longgame_tally_stone`; the persistent board, villages, lecterns, the Tally Stone, the chronicle, the `longgame:*` commands | chess, board (overlay drawing), chat, flags | M5 |

## Hooks and scripts

- **No formula hooks.** Stats and combat are off.
- **Guard.** `board` registers one guard. It receives the map
  instance, the entity and the intent's name, which is all it needs:
  it refuses the core walking intents when the entity is seated and
  stands inside a rope (R4). It never needs the target tile.
- **Two kinds of guard.** `ctx.guard(check)` runs before every player action
  and sees only its name. `ctx.guard(Intent, check)`, new in 1.4.0, runs
  before that one action and gets its details, already checked against the
  action's schema. A guard that needs the details uses the second kind, and
  no guard throws.
- **Carrying.** Every move of a piece, every trip to the bench or the
  stands and every step-in writes the entity's position and clears its walk,
  in one tick (`BoardRun.carry`). A taken tile gives the nearest free one, as
  a transfer would, so the play step empties the destination square first
  (R14). To trade two squares, give each entity the other's tile without
  looking for a free one: no move of the game needs it. M1 used the engine's
  transfer. It works, but it sends the player's browser the whole map again,
  and their screen goes dark for a moment; writing the position does not.
  The Long Game still uses a transfer for somebody found inside its rope,
  who has just arrived there.
- **Run-time tile changes.** The four gate tiles of a board are set to
  rope when a match starts and cleared when it ends. The map does not
  save tile changes, so after a restart every gate is open, which
  matches R37. A walker caught on a closing gate is moved to the
  nearest free tile by the engine, then by R5 if that is inside.
- **Spawned entities.** Statues and Umpire figures are plain entities
  with a sprite, marked as not saved with the map. An entity
  blocks a tile only if it has the core blocker component, so statues
  and figures get one. A statue has no name: 28 name tags hid the badges. The
  module makes them again at boot (figures) or per match (statues).
- **Tile-click mode and keys.** The browser part of `board` handles
  tile clicks inside a board's squares (select, offer, call) and
  returns "not handled" elsewhere so click-to-move still works off the
  board. Keys: 1 to 9, P, B, C, E, G, Y, R, H, Esc and F1 to F8 through the key
  bindings registry. Space has a listener of its own (`modules/board/cursor.ts`):
  a bound key never reaches the page, and Space must still press a button.
- **The offer glow and the confetti.** The particles module plays its
  steady effects and its cues for everybody, and has no setting for less
  motion. So the browser part of `board` plays these two itself
  (`modules/board/motion.ts`), with the particles module's public calls, and
  leaves them out where the system asks for reduced motion.
- **Effect layers.** One `world` layer per client draws the overlay
  (badges, lit squares, arrows, numbers, last move, check, ribbon,
  call marks) from board state sent to every player in the enclosure.
  One `screen` layer or HUD widget draws the clock and offer list.
- **Events the modules raise** (broadcast, so particles and sounds can
  cue on them): match started, offer made, back moved, move played
  (with from, to, piece, taken, check, mate and its players), promotion,
  stepped in, dither and match ended from `board`; point of order from
  `crowd`; Long Game move played from `longgame`. A call made right is sent
  only to its caller. Each one that an effect or a sound plays on has its place
  in it, a tile or an entity (`tests/cues.test.ts` lists them). `board` also
  raises one event that no client is sent: who backed the move played.
- **Owner-only state.** Who backed which offer is sent only to the
  backer's side; a player's own call is sent only to that player.
- **Random numbers.** The Umpire's dither move, line variants and the
  Long Game's no-offer move use the world's seeded generator, so
  scenario tests are exact.
- **Time.** All clocks count ticks: 30 s is 600 ticks, the Long Game's
  30 minutes is 36,000 ticks of server running time. Nothing reads the
  wall clock.
- **Saved data.** Characters save their flags through the flags
  module. Board records and the whole Long Game live in the modules'
  key-value stores, which the engine writes at once, not with the 10
  second character save. After a crash a character's honours can be
  up to 10 seconds behind a board record; that is accepted. The store writes one key at a time, so when the Long Game has more than
  one to write it first puts them all under one key, and the next start
  finishes the job (`tests/drills.test.ts` stops the server between each two).
- **Admin commands the game relies on:** the engine's `chat:mute`,
  `flags:show` and `flags:set`, and the game's own `board:*` and
  `longgame:*` commands in content.md.

## Performance budget

The engine is measured at 100 players and 1,000 wandering NPCs on 2
cores. This game has no NPCs that think: at most 4 match boards with 32
pieces each and the Long Game's 32 statues, so under 170 entities
besides players. Per tick the modules do a countdown per board and
nothing else; legal-move lists are computed once per position (a few
hundred moves at most) and when an offer arrives. The busiest network
moment is 100 players in view of one another around one board. Budget:
100 players, 99th-percentile tick under 25 ms, memory under 400 MB.

Measured in M7 on engine 1.3.0, 2026-12-25, on a 4-core cloud machine.
100 players: 32 on each big board, 12 on each small one and 12 watching,
who heckle, walk and vote in the Long Game.

| | Median tick | 99th percentile | Longest | Memory |
|---|---|---|---|---|
| `tests/load.test.ts`: ten simulated minutes, bots in the same process | 2.3 ms | 7.3 ms | 25.3 ms | 63 MB in use, bots included |
| A server process of its own, 100 real connections, one minute | 2.0 ms | 10.1 ms | 16.9 ms | 237 MB for the process |

Nobody was dropped, and every board matched its position at the end.

Measured in M3 (`tests/full-board.test.ts`, engine 1.3.0, 2026-12-25): 32
seated players and 8 in the stands play a 45-move game, with everyone
voting, calling and heckling. Over 4,050 ticks the median was 0.5 ms, the
99th percentile 3.8 ms and the longest 10.4 ms with the test alone, and
5.0 and 15.4 ms with the whole suite running. These bots run in the
server's own process, so the cost of real connections is not in it.

## Engine gaps

None block the game. Each has a small stand-in inside the game; none is
a patch to the engine. Engine bugs and missing features go to the
flagstone-engine project as a message, with the plugin's
engine-bug-report skill, never as an issue or comment on its repository.

### A module can't open the chat input on its own channel

- **Needed for:** the side channel (R30), M3.
- **What works:** the chat module's browser part lets a module add a tab for
  its channel with a slash word. The game has a Side tab, and `/side` lines
  from any tab. The channel's ID is `crowd:side`, since the chat module asks
  that a channel's ID starts with its module's.
- **Stand-in in the game:** key Y opens a one-line input in the turn panel
  (`modules/crowd/side-input.ts`), which sends its text with the chat
  module's `submit('/side ...')`. This is the way of typing the game uses.
  Issue #103 here tracks removing it.
- **Engine's answer:** missing on v1.4.0. The report is written but had not
  reached flagstone-engine on 2026-12-25. The engine's open issue 37, a way to choose the open tab, is related.
- **In the engine:** issue 173 in the engine's private development
  repository, already known (2026-12-27).

### Windows can't be themed

- **Needed for:** the parchment look (art-and-audio.md, UI feel), M6.
- **What works:** only the login page and its kin have theme variables
  (`--tw-ui-*`). The game's own panels style what is inside them.
- **Stand-in in the game:** `modules/board/theme.ts` styles the engine's
  windows, their title bars, the chat and the status line by their class
  names. Issue #138 here tracks removing it.
- **Could not be themed:**
  - The colour of a line of chat. The engine sets it on each line and
    chose it for a dark background, so the lines stay on a dark slate in
    a wooden frame.
  - The login and character pages. They show before any code of the game
    runs, so they keep the engine's look.
  - Name tags and the words that float over a head. The renderer draws them.
- **Engine's answer:** still missing on v1.4.0; the engine's issue 16.
- **Message draft:** none; the issue covers it.

### A module can't keep its own player from walking

- **Needed for:** a piece that stands still (R4).
- **What happens:** the walking guard refuses the step, but the client draws
  a step before the answer comes. A seated player who held W shook: the
  picture moved in 61 of 82 frames.
- **Stand-in in the game:** the browser part of `board` stops the walking
  keys before the engine's own listener gets them, and lets go of a key that
  was down when the match started (`modules/board/hold-keys.ts`). Clicks on
  the map were handled already. The keys it stops move the keyboard's marker
  instead, so its removal needs a way to get them. Issue #180 here tracks
  removing it.
- **Engine's answer:** missing on 1.4.0 (seen in a browser on 2026-12-27).
  The request is in that issue.
- **In the engine:** issue 200 in the engine's private development
  repository, already known (2026-12-27).

### No per-entity tint and no second line on a name tag

- **Needed for:** telling Chalk from Soot and showing the piece and
  title on a player (M1, M3).
- **Stand-in in the game:** the overlay (`modules/board/overlay.ts`) draws
  a badge on every piece and, from M3, the ribbon beside it; titles show in
  the roster panel. Issue #79 here tracks removing it.
- **Engine's answer:** still missing on v1.4.0; the engine's issues 15 and 31.
- **Message draft:** none; the issues cover both. When either lands,
  note it here and drop the matching overlay work.

### Captures cannot press panel buttons

- **Needed for:** M7's capture set.
- **Stand-in in the game:** every action of a turn is a tile click or a
  key, never a panel button, so `flagstone capture` can play a whole
  match. The switches, Leave match and the village choice are panel
  buttons and are covered by scenario tests instead.
- **Engine's answer:** missing, confirmed 2026-12-24, and the same on v1.4.0; the
  engine's issue 10.
- **Message draft:** none; the issue covers it.

### A capture can't bring in more than 20 new bots

- **Needed for:** pictures of a full board (M3, M7).
- **What happens:** a capture's bot tries to log in before it registers.
  The 21st new name meets the server's limit on failed logins, and the
  capture stops with `rate_limited`.
- **Stand-in in the game:** `captures/full-board.ts` registers its accounts
  first, with `/auth/register`. Issue #111 here tracks removing it.
- **Engine's answer:** the same on v1.4.0. Not asked yet on 2026-12-25; no
  engine issue covered it then.
- **In the engine:** issue 271 in the engine's private development
  repository, a new bug (2026-12-27).

### A game can't say how many tiles its view must show

- **Needed for:** seeing a whole big board from any square of it (R7).
- **What happens:** the client picks the largest whole zoom that shows 12
  tiles across the shorter side of the window, centred on the player. A
  player on rank 1 needs 15 to see rank 8. In a 1440 by 789 window the
  zoom is 2 and only 12.3 are shown.
- **Stand-in in the game:** the turn panel tells a seated player whose window
  cuts the board off to zoom the page out (`modules/board/sight.ts`).
  Issue #158 here tracks removing it.
- **Engine's answer:** missing on v1.4.0. The report was written on
  2026-12-25 and is in that issue.
- **In the engine:** issue 226 in the engine's private development
  repository, fixed after 1.4.0 and not released yet (2026-12-27).

### The login page doesn't show the game's name

- **Needed for:** a new player's first page.
- **What happens:** the login page's heading and the browser tab say
  "Flagstone", in `flagstone dev` and in a build. The config's `name` is
  called the "Shown title of the game", but no page shows it.
- **Stand-in in the game:** none. A module could set the tab's title but not
  the heading. Issue #161 here tracks it.
- **Engine's answer:** the same on 1.4.0 (read on 2026-12-25, not run). The
  report is in that issue.
- **In the engine:** issue 223 in the engine's private development
  repository, fixed after 1.4.0 and not released yet (2026-12-27).

### Names over a full rank run into each other

- **Needed for:** seeing who stands where when a side is full.
- **What happens:** the renderer draws every name in full. With 16 a side,
  names over 5 letters overlap in a window of 960 by 540, and names over 10
  letters at 1366 by 768. `decorate` can colour a name but not shorten or
  hide it.
- **Stand-in in the game:** none; the Players panel lists who stands where.
  Issue #165 here tracks it.
- **Engine's answer:** the same on its `main` on 2026-12-25. The request is
  in that issue.
- **In the engine:** issue 195 in the engine's private development
  repository, already known (2026-12-27).

### Name tags and floating words have one small size

- **Needed for:** reading the Umpire's words, heckles and names (R31).
- **What happens:** the renderer draws name tags in 10 pixel type and
  floating words in 11, at every zoom. Words on the page are 13 or more.
- **Stand-in in the game:** none. The Umpire's words are also in the chat,
  and the Players panel lists every name. Issue #169 here tracks it.
- **Engine's answer:** the same on 1.4.0 (read on 2026-12-25, not run). The
  request is in that issue.
- **In the engine:** issue 236 in the engine's private development
  repository, already known (2026-12-27).

### The page has no width for phones

- **Needed for:** reading the game on a phone or tablet.
- **What happens:** the client's page has no viewport meta tag, so a phone
  lays it out 980 pixels wide and shrinks it: 13 pixel words come out at 5.
- **Stand-in in the game:** none. The panels fit a page 360 pixels wide.
  Issue #168 here tracks it.
- **Engine's answer:** the same on 1.4.0 (read on 2026-12-25, not run). The
  report is in that issue.
- **In the engine:** fixed after 1.4.0 and not released yet; no number yet
  (2026-12-27).

### No spectator camera

- **Needed for:** watching a match (pillar 4).
- **Stand-in in the game:** stands are 2 to 4 tiles from the rope and
  the view radius is 16, so a spectator sees the whole board. Nothing
  more is needed.
- **Engine's answer:** not asked, and not needed.
- **Message draft:** none.

## Known engine problems

All three were read again in 1.4.0 on 2026-12-27, and none is fixed. Read this list before an engine
upgrade, and check each entry against the new version. An entry gives the
problem, the stand-in and where it is in the code, when to remove it, and
its issue here (label `engine`).

The stand-ins for missing features are under "Engine gaps".

### The guide's restore keeps the old write-ahead log

- **Problem:** the deploy guide restores a backup by copying it over the
  database file. After a crash the old `-wal` file is still there, and the
  next start plays it back over the restored database, so the restore
  undoes itself. After a clean stop the file is gone and all is well.
- **Stand-in:** `docs/operations.md`, Restore, has its own steps, which
  remove `-wal` and `-shm` first. Nothing in the code.
- **Remove it when** the guide or a command covers this. Issue #152 here.
- **In the engine:** issue 261 in the engine's private development
  repository, a new bug, confirmed (2026-12-27).

### A planned stop puts players out for good

- **Problem:** a clean stop kicks every page with the reason `shutdown`, and
  a kicked page doesn't reconnect, though it does after a crash. "Back to
  characters", pressed while the server is down, hangs on "Loading...".
  Seen on 1.3.0 on 2026-12-25; the code read the same on the engine's `main`.
- **Stand-in:** none in the code. `docs/operations.md`, "Stop, restart and
  update", has the operator tell players to reload the page.
- **Remove it when** pages come back by themselves after a planned stop.
  Issue #164 here has the report.
- **In the engine:** issue 260 in the engine's private development
  repository, a new bug (2026-12-27).

### Enter doesn't press a focused button

- **Problem:** with a panel's button focused, Enter opens the chat instead of
  pressing the button, because a game's key bindings run first. Space works.
  Seen on 1.3.0 on 2026-12-25; the code read the same on 1.4.0.
- **Stand-in:** none, since a workaround would hide it.
- **Remove it when** Enter presses the button. Issue #167 here has the report.
- **In the engine:** issue 259 in the engine's private development
  repository, a new bug (2026-12-27).

# Rank & File: milestones

From the scaffolded starter game to launch. Each milestone ends with
something playable and testable. Rule ids are from design.md.

| # | Name | Goal | Size |
|---|------|------|------|
| M1 | First move | One board, two a side, a whole match to checkmate by offers and backs, on placeholder art | M |
| M2 | The whole rulebook | Every rule of chess, the bench, stepping in, leaving, resigning and draws | M |
| M3 | The crowd | Side channel, heckles, points of order, calling, honours, titles, the ribbon, the first Umpire | M |
| M4 | The green | The full map, four boards, small boards, board records, signposts, four Umpires | M |
| M5 | The Long Game | The persistent village board, villages, lecterns, the Tally Stone | S |
| M6 | Hats and bells | Drawn art, particles, sounds, music, the parchment theme | M |
| M7 | Fair day | Balance, load test, moderation, captures, deploy, launch | S |

## M1: First move

**Goal.** Four players can walk onto the Well Dispute, stand on
squares, and play a whole match to checkmate by offering and backing
moves against a 30 second clock. Empty squares are statues the side
moves by vote.

**Includes.** The engine config with chat only; the placeholder
tileset and sprites; the north-west corner of
`rank-and-file:midsummer_cross` with `rank-and-file:well_dispute`; the
`chess` module's standard movement, captures, check, checkmate and
stalemate (R15, R16, R20); the `board` module's gathering, seating,
guard, rope, offers, backs, clock, forced move, playing a move, match
end and the `board:*` admin commands (R1 to R11, R13, R14, R29, R40);
the overlay and turn HUD with letters for pieces. Taken players go to
the stands and stop voting until M2 adds the bench. A turn with no
offers passes a seeded legal move without a mark until M2 adds
dithers. Story Act 1, first half.

**Done when.**

- [x] `npx flagstone validate` and `npx flagstone test` pass with no
  starter content left.
- [x] A scenario test plays a scripted 2-a-side match from Gathering to
  checkmate (the four-move mate) using only offer and back intents,
  and checks every piece's tile after every move. It is
  `tests/first-match.test.ts`.
- [x] Scenario tests named for R1 to R11, R13 to R16, R20, R29 and R40
  pass.
- [x] A map render of the Well Dispute enclosure matches the layout
  table in design.md (Maps).
- [x] A `flagstone capture` GIF shows one full turn: an offer, two
  backs, the clock, the move. The script is `captures/first-turn.ts`,
  and the report is `docs/reports/m1/index.html`.

**Playtest.** Two browser tabs, one a side, with minimum a side set to
1 for the session. Offer and back from both, let a clock run out with
a tie, try to walk off a square, log a third character in on the
board mid-match and watch it get moved to the stands.

**Risks.** Several transfers in one tick may land a piece on "the
nearest free tile" instead of its square; the proving issue comes
first, and the fallback is to spread a played move over consecutive
ticks inside the 1.5 s. If the walking guard cannot tell walking from
other intents by name, fall back to snapping a seated player back to
their square each tick.

## M2: The whole rulebook

**Goal.** Nothing in chess is missing and nobody is ever stuck: taken
players argue from the bench, statues can be replaced, people can
leave, sides can resign or agree a draw, and no match runs forever.

**Includes.** Castling, en passant, promotion, automatic draws and the
dusk rule in `chess` and `board` (R17, R18, R19, R21, R22); dithers
(R12); the bench (R24); stepping in and late arrivals (R25, R26);
leaving, returning and abandoned sides (R27, R28); white flag and
shake hands (R23); the roster panel with its switches and the rules
panel (`rank-and-file:panel_roster`, `rank-and-file:panel_rules`).
Story Act 1, second half.

**Done when.**

- [x] Scenario tests named for R12, R17, R18, R19, R21 to R28 pass.
- [x] A rules test file checks the `chess` module's legal-move counts
  from the starting position to depth 3 (20, 400 and 8,902 positions)
  and from two published test positions that exercise castling, en
  passant and promotion.
- [x] A scenario test plays 60 moves a side of shuffling and ends "on
  points" (R22).
- [x] A scenario test: a taken player on the bench offers a move, it is
  played, and their back counted 1.

**Playtest.** Three tabs. Get one player taken and argue from the
bench; close a tab mid-match and step in for the statue from the
bench; fly white flags until the side resigns; let a clock run out
three times with no offer.

**Risks.** Repetition and the 50-move count are easy to get subtly
wrong; lean on the published positions. Stepping in during a turn
could confuse offers already made for that piece: offers name squares,
not players, so they stay valid, and the test proves it.

## M3: The crowd

**Goal.** A match sounds like a village meeting. Every player has
something to do on every turn, and good callers become known.

**Includes.** The flags module; the `crowd` module: the `side` channel
(R30), the eight heckles (R31), points of order (R32), calling (R33),
the ribbon (R34), honours and titles (R35) with
`rank-and-file:panel_honours`; Hob Quillon
(`rank-and-file:umpire_hob`) and `rank-and-file:lines_hob`; a
16-a-side bot match. Story Act 2.

**Done when.**

- [x] Scenario tests named for R30 to R35 pass.
- [x] A scenario test with 32 bots plays 20 moves on the Well Dispute
  with every bot offering or backing each turn, and the 99th-percentile
  tick stays under 25 ms. It is `tests/full-board.test.ts`, which plays 45
  moves.
- [x] Every flag in content.md (Honours) for M3 is changed by exactly
  the event its row names, checked one test per row.
- [x] Hob's lines appear for all 21 events in scripted matches. The
  report is `docs/reports/m3/index.html`.

**Playtest.** Three or more tabs. Use the side channel and check the
other side cannot read it. Heckle from the stands. Raise a point of
order with two seconds left. Call the other side's move and get it
right.

**Risks.** The chat box can't be opened on a module's channel from a
key (engine-notes.md, gaps), so key Y opens a one-line input in the
HUD. Heckles count against the chat flood limit; the 3 second
gap keeps a player under it.

## M4: The green

**Goal.** The whole green is open: four match boards with different
tempers, each with a record, a signpost and an Umpire, and a new
player who knows where to go.

**Includes.** The rest of `rank-and-file:midsummer_cross`;
`rank-and-file:hedge_dispute`; Los Alamos chess (R36) with
`rank-and-file:goose_dispute` and `rank-and-file:bridge_toll`; board
records in the store (R37) and `rank-and-file:panel_record`; the
noticeboard and `rank-and-file:panel_welcome`;
`rank-and-file:umpire_ottoline`, `rank-and-file:umpire_pip`,
`rank-and-file:umpire_marrow` and their line sets. Story Act 3.

**Done when.**

- [x] `npx flagstone map check rank-and-file:midsummer_cross` reports
  no problems, and a full map render is attached to the pull request.
- [x] Scenario tests named for R36 and R37 pass, including a restart:
  records are kept and a match in progress is gone.
- [x] A scenario test runs four matches at once, one per board, and a
  bot seated on one cannot be seated on another (R40). It is
  `tests/four-boards.test.ts`.
- [x] A Los Alamos rules test checks legal-move counts from its
  starting position to depth 2 (10 and 100 positions).
- [x] A new character's first login opens the welcome panel once. The
  report is `docs/reports/m4/index.html`.

**Playtest.** Play a small-board match one against one. Walk between
boards as a spectator. Read each signpost before and after a result.
Restart the server mid-match and log back in.

**Risks.** A player who logged out on a square logs back in on a board
that is Gathering again and is counted as standing on a starting
square; that is fine and is what R2 says. The 60 second board may feel
slow; it is one content value.

## M5: The Long Game

**Goal.** The stone board in the middle is alive: players choose a
village, add a voice at a lectern, and a move is played every half
hour of server time, across restarts.

**Includes.** The `longgame` module (R38, R39);
`rank-and-file:long_game` with 32 statues, lecterns and the Tally
Stone; `rank-and-file:panel_longgame` and `rank-and-file:panel_tally`;
`rank-and-file:tallykeeper_wenna` and `rank-and-file:lines_wenna`; the
flags `rank-and-file:village`, `rank-and-file:longgame_votes` and
`rank-and-file:longgame_wins`. Story Act 4.

**Done when.**

- [x] Scenario tests named for R38 and R39 pass.
- [x] A scenario test: offers and backs are made, the server restarts
  with 10 minutes left on the turn, and position, clock, offers and
  backs are the same afterwards.
- [x] A scenario test plays a Long Game to mate with
  `longgame:advance`, and checks the Tally Stone, the chronicle and
  that a new game starts one turn later.
- [x] A character with no village cannot offer or back; a character of
  Upper Cross cannot back a Soot move.
- [x] Two villages play a Long Game to mate through restarts beside a
  match on the Well Dispute. It is `tests/long-game.test.ts`, and the
  report is `docs/reports/m5/index.html`.

**Playtest.** Choose different villages in two tabs. Offer and back at
the lecterns, advance the turn with the admin command, read the Tally
Stone. Try to walk onto the stone board.

**Risks.** A quiet server may see every move played by the
Tallykeeper's seeded choice; that is acceptable and keeps the board
moving. Store writes on every back could be frequent on a busy
server; write at most once a second.

## M6: Hats and bells

**Goal.** The game looks and sounds like a fair on a village green,
with no placeholder left.

**Includes.** The particles and audio modules; every asset in
art-and-audio.md drawn and synthesized in the project; the five
particle effects; the fourteen sounds; the parchment theme;
`CREDITS.md`.

**Done when.**

- [x] `npx flagstone validate` reports no missing art or sound file.
- [x] A golden-image test of the Well Dispute at the start position,
  with one offer live, matches.
- [x] Each sound and particle in content.md is cued by its event in a
  scenario test that checks the event was sent.
- [x] The visual report shows each board, the overlay and every panel,
  and badge outlines are told apart in a greyscale copy.

**Playtest.** One full match with sound on. Check the last-ten-seconds
tick plays only for the side to move, and the right-call chime only
for the caller.

**Risks.** Hats drawn over heads may hide the name tag or the next
rank's piece; keep badges 16 pixels and on the piece's own tile. Drawn art
can wait: nothing in M7 depends on it but the captures.

## M7: Fair day

**Goal.** The game is tuned, proven under a full green, moderated,
documented and released.

**Includes.** Clock and threshold tuning from playtests; a 100-player
load test; `board:unseat` and moderation notes; reconnect and crash
drills; the capture set; the first-ten-minutes check; deploy files and
backups; accessibility; the launch checklist.

**Done when.**

- [x] The load test holds 100 bots (four full boards and spectators)
  for 10 simulated minutes with the 99th-percentile tick under 25 ms.
- [x] A bot started as a brand-new character is seated in a match
  within 3 simulated minutes using only what the welcome panel says.
- [x] `board:unseat` turns a named player's piece into a statue and is
  refused for a plain player.
- [x] The capture set (a turn, a capture, a promotion, a checkmate, the
  Long Game) builds without a failed check.
- [x] Every open question in design.md is answered or moved to an
  issue, and design.md matches the game.

**Playtest.** A full evening with as many people as can be found: at
least one 8-a-side match, one small-board duel and one Long Game turn.

**Risks.** Real groups may find 30 seconds too short or too long at 16
a side; the clock is per board, so tune it without touching rules.
Releasing and deploying wait for the owner's yes.

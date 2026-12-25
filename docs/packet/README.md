# Rank & File: development packet

A complete plan for building **Rank & File** with the Flagstone engine.
It was made in the Game Studio project, round 2026-12-v1.2.2-r7, and
targets Flagstone **v1.3.0**. (It was written on v1.2.2 and checked
against v1.3.0 on 2026-12-25.)

> A chess match where each piece is a player, each side has thirty
> seconds to agree on one move, and nobody is in charge.

## How to use this packet

1. Create a GitHub repository for the game and a new Claude Code project
   with that repository attached. The plan uses no paid art: everything
   is drawn and synthesized in the project. If that ever changes, the
   repository must be private first. Use an environment whose network
   allows `registry.npmjs.org`. The project needs the flagstone-studio
   plugin.
2. Drag this packet into the project: the `rank-and-file.zip`, or the single
   file `rank-and-file-packet.md` if zips are awkward. Both hold the same
   thing.
3. Send the first message: **"Start from KICKOFF.md in the packet."** It
   runs the plugin's new-game skill, which sets the game up and has the
   text for the project's instructions. This packet carries none.

## What's inside

Files are listed in reading order; the single-file version keeps this
order.

| File | What it is | Where it ends up in the game repo |
|------|------------|-----------------------------------|
| `README.md` | This page | `docs/packet/README.md` |
| `KICKOFF.md` | Runs the new-game skill, and says what is special to this game | `docs/packet/KICKOFF.md` |
| `design.md` | What the game is: pitch, rules, systems, maps, modules | `docs/design.md` (replaces the scaffold's) |
| `story.md` | World, characters, plot, quests, dialogue beats | `docs/story.md` |
| `content.md` | Every map, board, piece, honour, line set, panel, effect and sound, with ids | `docs/content.md` |
| `milestones.md` | Milestones from first playable to launch | `docs/milestones.md` |
| `backlog.md` | Issues to open, grouped by milestone | GitHub issues |
| `art-and-audio.md` | Style guide and asset list with licensing | `docs/art-and-audio.md` |
| `engine-notes.md` | Engine version, modules, config, gaps | `docs/engine-notes.md` |

## At a glance

- **Genre and tone:** team turn-based tactics; comic and argumentative,
  a village-green game
- **Players per world:** 10 to 100 on one server; 2 to 32 on a board
  (up to 16 a side on the two big boards, up to 12 a side on the two
  small ones); everyone else watches from the stands or votes at the
  Long Game
- **Modules:** chat (from M1), flags (from M3), particles and audio
  (from M6); four game-local modules: `chess`, `board`, `crowd` and
  `longgame`
- **Milestones:** 7, from first playable to launch (70 backlog issues)
- **Scope:** small: one map, five boards, no NPCs, items, combat or
  quests
- **Rules:** 40, numbered R1 to R40 in `design.md`; every one is tested
  by a backlog issue that names it

## Why this game

The rules are chess, so there is nothing to teach and no content to
write before it is fun. What the game adds is a way for a crowd to
decide: offers, backs and a clock. The engine's one-body-per-tile grid
is the board, its exact server tick makes every vote and every move
provable in a test, and its entity transfers carry the pieces. The
first playable is one board and four people.

## What the selection asked for, and where it went

- **Something for idle pieces every turn:** backs (R8), calling the
  other side's move (R33), heckles (R31), one point of order a match
  (R32).
- **A bench vote that matters:** taken players keep offering and
  backing (R24) and can step back in for a statue (R25).
- **Exact answers for ties, no offers and leavers:** R11, R12, R27,
  R28.
- **A short clock and small boards for quiet servers:** a 20 second
  board, and two 6 by 6 Los Alamos boards that start one against one
  (R36).
- **Cuts kept:** no progression beyond honours and three titles, no
  inventory, no ladder; the lore is board names, one-line histories
  and the Umpires' voices.

# Kickoff: start Rank & File from this packet

**Run the Flagstone plugin's new-game skill** with
this packet. It sets up the repository, the project's instructions, the
backlog and the first pull request. If this session doesn't have the
skill, stop and ask the owner to add the Flagstone plugin.

## What the skill needs from this packet

| | |
|---|---|
| **Title** | Rank & File |
| **Game id** (for `flagstone new`) | `rank-and-file`; content ids are `rank-and-file:<name>` |
| **Written for engine** | v1.3.0 (first written on v1.2.2, checked against v1.3.0 on 2026-12-25). The skill picks the version to install. |
| **Backlog** | Open it: 7 milestones from `milestones.md` and 70 issues from `backlog.md` |

## Check early

- **Several moves of entities in one tick (M1).** Every chess move takes
  one piece off a square and puts another on it. The transfer call works
  but is not in the engine's guide, and a piece sent to a taken tile
  lands beside it. M1's proving issue tests the order; the fallback is
  to spread a move over the ticks of its 1.5 seconds.
- **The walking guard (M1).** A seated player must not walk, while chat
  and offers still work. The same proving issue tests it; the fallback
  is putting the player back on their square each tick.
- **Typing to the side channel from a key (M3).** The chat window can
  show a Side tab and take `/side` lines, but a module can't open its
  input on that tab. `engine-notes.md` has the stand-in: a one-line
  input of the game's own. Look first at the engine's issue about
  choosing the open chat tab.
- **A crowd round one board (M3, M7).** The engine's load test spread 100
  players over a field. Nobody has measured 100 players in view of one
  another. M3 measures 32 seated players and M7 the full green.
- **The engine was read, not run, for this packet.** Where a test
  disagrees with `engine-notes.md`, the test is right.

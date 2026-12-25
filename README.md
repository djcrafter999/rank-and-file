# Rank & File

A chess match where each piece is a player, each side has thirty seconds to
agree on one move, and nobody is in charge. Walk onto a board on the village
green, stand on a square, and you are that square's piece. Anyone on your
side may offer a move, everyone backs the one they like, and when the clock
runs out the best-backed move is played.

A multiplayer browser game for 10 to 100 players, made with
[Flagstone](https://github.com/djcrafter999/flagstone-engine).

**Status:** every milestone up to launch (M1 to M7) is built. Nothing has
been released or put on a server yet.

A full turn with an argument: offers, words, a heckle, and a change of mind.

![A full turn](docs/captures/turn.gif)

A capture, and the walk to the bench, where the taken player argues on.

![A capture](docs/captures/bench.gif)

A promotion: the pawn's player becomes the queen.

![A promotion](docs/captures/promotion.gif)

A checkmate, with confetti.

![A checkmate](docs/captures/checkmate.gif)

A move of the Long Game, one a half hour, for as long as it takes.

![A Long Game move](docs/captures/long-game.gif)

- [Design](docs/design.md): the rules (R1 to R40), systems and maps
- [Story](docs/story.md): the world, the Umpires and their voices
- [Content](docs/content.md): every board, piece, panel, effect and sound
- [Milestones](docs/milestones.md): from first playable to launch. The
  backlog is this repository's issues.
- [Running it](docs/operations.md): start, stop, backup and restore; and
  [moderation](docs/moderation.md)
- [Art and audio](docs/art-and-audio.md): style guide and asset list
- [Engine notes](docs/engine-notes.md): how the game sits on the engine
- [The original packet](docs/packet/README.md)

Commands, run in this folder with Node 24.11 or newer, after `npm install`:

```
npx flagstone validate         check everything
npx flagstone test             type-check, then play the scenario tests
npx flagstone build            build the browser client
npx flagstone dev              play it: open the printed URL
npx flagstone capture captures/readme/turn.ts --as ann   record one of the pictures above
npx flagstone docs             reference for config, content and modules
npx flagstone map ascii midsummer_cross   look at the map as text
```

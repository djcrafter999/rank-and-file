# longgame

The Long Game: the board in the middle of the green that the two villages play,
R38 and R39 in `docs/design.md`.

## Villages (R39)

A character's village is the flag `rank-and-file:village`: 1 is Upper Cross,
which plays Chalk, and 2 is Nether Cross, which plays Soot. The intent
`longgame:choose` `{ village }` sets it, once: a second choice is refused with
`village_chosen`, and one from outside the enclosure with
`not_at_the_long_game`. `ctx.use('longgame').village(entity)` gives it.

The panel, from a click on a lectern, asks the question until it is answered.

## The board (R38, R5)

The Long Game stands like a big match board with no gates, benches or players.
Its stone squares block walking, so no way leads in, and anyone who gets inside
the rope all the same is carried to the stands within a second. Every piece is
a statue. The module sets them at boot, from the saved game or on the starting
squares, and moves them by hand: no transfer lands on a blocked tile.

`game.ts` is one game with no world in it: where it began and every move since,
from which the position follows. `longgame:state`, on an unseen entity in the
middle of the board, tells everyone near.

## Placed entity types

- `longgame_anchor` `{ game }`: the Long Game, at its enclosure's local (0,0).
  There is one.
- `longgame_lectern` `{ village }`: one tile of a village's lectern, a plain
  figure that opens the panel when clicked.
- `longgame_tally_stone` `{}`: the Tally Stone, a plain figure.

## Content

`long_games`: the board's name, the line of history on its panel, and the
length of a turn. It is not one of the `boards`, which are gathered at, seated
and played by whoever stands on them.

## Admin commands

| Command | Does |
|---------|------|
| `longgame:village <player> <upper_cross\|nether_cross\|none>` | Changes a character's village; with `none` they may choose again |

## Files

`shared.ts` has the definitions, `game.ts` the game, `run.ts` its board on the
map and `server.ts` the server's part. In the browser, `view.ts` gives the state
to the `board` module's overlay, `panel.ts` is the panel and `client.ts` joins
them. `testing.ts` has helpers for the
scenario tests.

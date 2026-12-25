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

## Placed entity types

- `longgame_anchor` `{ game }`: the Long Game, at its enclosure's local (0,0).
  There is one.
- `longgame_lectern` `{ village }`: one tile of a village's lectern, a plain
  figure that opens the panel when clicked.

## Content

`long_games`: the board's name, the line of history on its panel, and the
length of a turn. It is not one of the `boards`, which are gathered at, seated
and played by whoever stands on them.

## Admin commands

| Command | Does |
|---------|------|
| `longgame:village <player> <upper_cross\|nether_cross\|none>` | Changes a character's village; with `none` they may choose again |

## Files

`shared.ts` has the definitions, `server.ts` the server's part, `panel.ts` the
panel and `client.ts` the browser's part. `testing.ts` has helpers for the
scenario tests.

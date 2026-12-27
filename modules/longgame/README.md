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
`longgame:village`, when it changes a village, withdraws the character's back.

## The turn (R38)

A turn lasts 36,000 ticks (`clockMs` in `long_games`). A player with the village of the side to
move, inside the enclosure, may offer and back. The caps on offers are the
`board` module's, and so are the reasons for refusing a move. Votes are kept by
character, so a back stays when its player walks off or logs out. Every back
counts 1, whoever's piece moves.

When the clock runs out, and never sooner, the most backed offer is played, the
earliest of a tie. A turn with no offer plays a legal move picked by the world's
seeded generator. The statues go to their squares at once, and the other
side's clock starts in the same tick: there is no 1.5 seconds of play as on a match board (R14).

## The end of a game (R20, R21, R38)

Mate, stalemate or an automatic draw ends the game. It goes into the chronicle
with its number, result, moves and how many characters backed at least once for
each village, and into the totals. Its last position stands for one more turn
length, when offers are refused with `between_games`, and then a new game starts.
`ctx.use('longgame').chronicle()` gives the totals and every game, newest first.

The Tally Stone carries the totals and the last 20 games (`longgame:tally`), and a
click on it opens the tally in the `board` module's record panel.

## Saving (R38)

The game is saved in the module's store under `game`, once a second: where it
began, its moves, the ticks left, the offers, the backs and who has backed in
it. The chronicle is under `chronicle`, written with the game when one ends, and
what characters earned while they were away under `owed`. All are read at boot,
so after a crash at most the last second is gone, and time while the server is
down does not count. One that does not read is logged, and a new one starts.

## Intents

- `longgame:choose` `{ village }`: chooses a village, once.
- `longgame:offer` `{ from, to, promotion? }`: offers a move, and backs it. A live
  move offered again is a back.
- `longgame:back` `{ offer }`: moves your back to an offer by its number.

All are refused with a code; `REFUSALS` in `shared.ts` has the words for the
Long Game's own, and `REFUSALS` in the `board` module for the rest.

## Events

- `longgame:movePlayed` `{ side, piece, from, to, taken, check, mate, by,
  promotion?, at }`, broadcast. `by` is the name of whoever offered the move, or null
  when nobody did, and `at` the tile of `to`.
- `longgame:ended` `{ winner, how }`, broadcast: a game ended. How is `checkmate`,
  or a draw with no winner: `stalemate`, `repetition`, `fifty_moves` or `material`.
- `longgame:honoured` `{ player, votes, wins }`, for the server's own modules:
  a move was played while the player held a back, or their village won a game they
  backed in (R35). A character who was away has theirs on their next login. The
  `crowd` module counts them.

## Components

- `longgame:state`, on an unseen entity in the middle of the board: the position,
  when the turn ends, the offers with their counts, the last move and the result.
- `longgame:ballot`, on a player with a village and sent only to them: their
  back, and the offers they have left. Nobody is told who else backs what.
- `longgame:lectern`, on a lectern: its village.
- `longgame:tallykeeper`, on the Tallykeeper's figure.

## In the browser

The overlay, the clicks, the marker and the number keys are the `board` module's, and work in
the enclosure as on a match board. The turn panel shows there too; it gives way
to the Long Game's panel, which a click on a lectern or on Wenna opens and which has the
position, the clock and the offers with a button to back each. Someone with no
village who clicks the board gets that panel and its question.

## The board (R38, R5)

The Long Game stands like a big match board with no gates, benches or players.
Its stone squares block walking, so no way leads in, and anyone who gets inside
the rope all the same is carried to the stands within a second. Every piece is
a statue. The module sets them at boot, from the saved game or on the starting
squares, and moves them by hand: no transfer lands on a blocked tile.

`game.ts` is one game with no world in it: where it began and every move since,
from which the position follows.

## Wenna Shale

The Tallykeeper is a plain figure where a match board has its Umpire, named by
the game's `tallykeeper`. Her lines are the set of `umpire_lines` with that
`figure`, and she speaks as an Umpire does (`speak` in the `board` module):
chat, and the event `board:umpireSays` for the words over her head. A move played
is told to everyone on the map. A move she had to pick, a capture, castling, a
promotion, a check and the end of a game are told to the enclosure only. A click
on her opens the Long Game's panel.

## Placed entity types

- `longgame_anchor` `{ game }`: the Long Game, at its enclosure's local (0,0).
  There is one.
- `longgame_lectern` `{ village }`: one tile of a village's lectern, a plain
  figure that opens the panel when clicked.
- `longgame_tally_stone` `{}`: the Tally Stone, a plain figure that opens the
  tally when clicked.

## Content

`long_games`: the board's name, the line of history on its panel, and the
length of a turn, and its `tallykeeper`. It is not one of the `boards`, which are gathered at, seated
and played by whoever stands on them.

## Admin commands

| Command | Does |
|---------|------|
| `longgame:advance` | Ends the current turn now, as if its clock had run out. Between games, starts the next |
| `longgame:village <player> <upper_cross\|nether_cross\|none>` | Changes a character's village; with `none` they may choose again |

## Files

`shared.ts` has the definitions, `game.ts` the game, `chronicle.ts` the finished games, `run.ts` its board on the
map and `server.ts` the server's part. In the browser, `view.ts` gives the state
to the `board` module's overlay and clicks, `hud.ts` is what the turn panel says,
`panel.ts` is the panel, `tally-panel.ts` the Tally Stone's words and `client.ts` joins them. `testing.ts` has helpers for the
scenario tests.

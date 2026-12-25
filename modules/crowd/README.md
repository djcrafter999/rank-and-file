# crowd

What the people round a board do besides voting on moves: R30 to R35 in
`docs/design.md`. It listens to the events of `board` and uses the engine's
chat and flags modules.

## Side channel (R30)

`crowd:side` is a chat channel. A line reaches the seated players, on the
board and on the bench, of the sender's side in the sender's match. Someone
who is not seated is refused with `not_seated`. In the browser it has a Side
tab and `/side <text>`, and key Y opens a line in the turn panel to type in.

## Heckles (R31)

On F1 to F8, or on a wheel in the turn panel: G, then 1 to 8 (`heckle-wheel.ts`).

`content/heckles/*.json` has the eight calls: `key` (F1 to F8), `text`, and
`smallBoardText` for the boards that have no bishops. The intent
`crowd:heckle` `{ heckle }` says one on the local channel as the player, so
it floats over their head. It is refused outside every board's enclosure
(`not_at_a_board`), within 3 seconds of the player's last (`too_soon`), and
with the chat module's own codes for a muted or flooding player.

## Points of order (R32)

The intent `crowd:pointOfOrder` adds 10 seconds to the running clock, on the
player's own side's turn. It is refused with `order_spent` (one a match for
each character, also after leaving and coming back), `order_taken` (one a
turn), `forced_move` (the only legal move is played after 3 seconds, R13) or
the codes of `board` for the wrong moment. `crowd:orderRaised` `{ board, side,
player }` is broadcast. `crowd:mine`, sent only to its player, says whether
they still have theirs, and the turn panel shows it. Key P raises it.

## Calling (R33)

The intent `crowd:call` `{ square }` names the opposing piece a seated player
thinks will move. It works only on the other side's turn, and a new call
replaces the last. `crowd:mine` holds it, so only the caller sees the mark.
When the move is played, every caller whose piece moved (in castling, the
king) is sent `crowd:calledIt` `{ board, player, piece, from, to }`; it is
also raised for the server's own modules.

## Honours (R35)

Sixteen counters saved with the character by the flags module, named
`rank-and-file:<honour>`; `HONOURS` in `shared.ts` lists them and
`docs/content.md` says when each goes up. `honours.ts` raises them from the
events of `board`, of `longgame` and of this module. "Your own piece" is the player seated as
the piece that moved, whoever offered the move. A mate counts as a check too.
A move the Umpire plays is nobody's offer, and `board:reset` counts nothing.

## Ribbon and titles (R34)

`crowd:standing`, on the board's state entity, tells everyone near who wears
each side's ribbon and which seated players have a title. The ribbon goes to
the seated player of a side with the most offers played in this match, from 2
up; a tie stays with whoever got there first. It is drawn beside the wearer's
badge, or on them on the bench. Titles come from `rank-and-file:offers_played`
at 10, 50 and 250 (`TITLES` in `shared.ts`). Both show in the Players panel,
and key H opens the player's own honours.

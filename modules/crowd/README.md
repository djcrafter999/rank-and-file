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

`content/heckles/*.json` has the eight calls: `key` (F1 to F8), `text`, and
`smallBoardText` for the boards that have no bishops. The intent
`crowd:heckle` `{ heckle }` says one on the local channel as the player, so
it floats over their head. It is refused outside every board's enclosure
(`not_at_a_board`), within 3 seconds of the player's last (`too_soon`), and
with the chat module's own codes for a muted or flooding player.

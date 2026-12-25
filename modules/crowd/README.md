# crowd

What the people round a board do besides voting on moves: R30 to R35 in
`docs/design.md`. It listens to the events of `board` and uses the engine's
chat and flags modules.

## Side channel (R30)

`crowd:side` is a chat channel. A line reaches the seated players, on the
board and on the bench, of the sender's side in the sender's match. Someone
who is not seated is refused with `not_seated`. In the browser it has a Side
tab and `/side <text>`, and key Y opens a line in the turn panel to type in.

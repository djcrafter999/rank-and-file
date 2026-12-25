# chess

The rules of chess, with no world and no network in them. `rules.ts` holds
pure functions over plain values, so the server (the authority), the
browser (lit squares) and tests all use the same code.

- `readPosition(line)` / `writePosition(position)`: a position as one line
  of standard chess notation.
- `pieceMoves(position, from?)`: moves by piece movement alone (R16).
- `applyMove(position, move)`: the next position, what was taken and
  where it stood (not the destination, en passant), and, in castling, the rook's own move. Castling is written as the king's
  two-square move (R17).
- A move that takes a pawn to the last rank has a `promotion` (R19).
  `fullMove(position, move)` puts in the queen where none is named.
- `legalMoves(position, from?)`: those that don't leave the mover's own king
  attacked (R15), with castling and en passant.
- `refusal(position, move)`: why a move is not legal: `not_your_piece`,
  `cannot_go_there`, `blocked`, `king_in_check`, `castling_moved` or
  `castling_attacked`; null if it is legal.
- `statusOf(position)`: check, checkmate and stalemate for the side to move
  (R20).
- `automaticDraw(position, times)`: a draw by repetition, 50 quiet moves a
  side or too few pieces (R21). The caller counts positions by
  `repetitionKey(position)`.
- `material(position, side, points)`: what a side has left (R22).

The small boards come in M4.

## Content

`pieces`: name, letter, points and badge frame of the six kinds. On the server
`ctx.use('chess').points` has the points by kind.

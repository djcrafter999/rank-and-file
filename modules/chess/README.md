# chess

The rules of chess, with no world and no network in them. `rules.ts` holds
pure functions over plain values, so the server (the authority), the
browser (lit squares) and tests all use the same code.

- `readPosition(line)` / `writePosition(position)`: a position as one line
  of standard chess notation.
- `pieceMoves(position, from?)`: moves by piece movement alone (R16).
- `applyMove(position, move)`: the next position and what was taken.
- `legalMoves(position, from?)`: those that don't leave the mover's own king
  attacked (R15).
- `refusal(position, move)`: why a move is not legal: `not_your_piece`,
  `cannot_go_there`, `blocked` or `king_in_check`; null if it is legal.
- `statusOf(position)`: check, checkmate and stalemate for the side to move
  (R20).

Castling, en passant, promotion and the automatic draws come in M2, the
small boards in M4.

## Content

`pieces`: name, letter, points and badge frame of the six kinds.

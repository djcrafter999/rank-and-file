# chess

The rules of chess, with no world and no network in them. `rules.ts` holds
pure functions over plain values, so the server (the authority), the
browser (lit squares) and tests all use the same code.

- `readPosition(line)` / `writePosition(position)`: a position as one line
  of standard chess notation.
- `pieceMoves(position, from?)`: moves by piece movement alone (R16).
- `applyMove(position, move)`: the next position and what was taken.

Castling, en passant, promotion and the automatic draws come in M2, the
small boards in M4.

## Content

`pieces`: name, letter, points and badge frame of the six kinds.

# board

The boards on the green and the matches played on them: phases, seating,
the rope and gates, offers, backs, the clock and playing moves. The rules
it enforces are R1 to R15, R20, R23 to R29 and R40 in `docs/design.md`.

## Tile tags

| Tag | Meaning |
|-----|---------|
| `rope` | The rope round a board: blocks walking, not sight |
| `gate` | A gap in the rope, closed while a match runs |
| `bench_chalk`, `bench_soot` | A side's bench |
| `stands` | Where spectators stand and strays are sent |

## Placed entity types

- `board_anchor` `{ board }`: a board, at its enclosure's local (0,0). The
  map script and the server both take the enclosure's shape from
  `layout.ts`.

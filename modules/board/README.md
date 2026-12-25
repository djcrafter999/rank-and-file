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

## Content

`boards`: name, variant, turn length, minimum and most players a side. The
settings every board shares (countdown, waits, offer caps) are the module's
config; `npx flagstone docs module board` lists both.

## Admin commands

`<board>` is an ID or its name alone (`well_dispute`). All need the admin role.

| Command | Does |
|---------|------|
| `board:state <board>` | Prints the phase, position, clock and seats |
| `board:set <board> <position>` | Sets the position the next match starts from, in chess notation |
| `board:seat <board> <player> <square>` | Between matches, carries a player to the square, where a start seats them; in a match, puts them in a statue's place |
| `board:seat <board> <player> off` | Unseats a player; a statue takes their square |
| `board:start <board>` | Starts a match now, whoever is there |
| `board:reset <board>` | Ends the match with no result and returns to Gathering |

## Files

`layout.ts` is the shape of an enclosure, `run.ts` one board and its match,
`commands.ts` the commands, `testing.ts` helpers for the scenario tests.
`engine.test.ts` tests the engine, not the game.

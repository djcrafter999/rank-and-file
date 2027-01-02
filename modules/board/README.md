# board

The boards on the green and the matches played on them: phases, seating,
the rope and gates, offers, backs, the clock and playing moves. The rules
it enforces are R1 to R15, R17 to R22, R23 to R29, R36, R37 and R40 in `docs/design.md`.

A taken player stays seated on their side's bench (R24): they walk freely,
offer and back like anyone else, and count as a head for early play.

A player who leaves the world or the match leaves a statue behind, and the
match remembers their character: entering the world again while it runs seats
them on their old side's bench, unless that side is full (R26, R27). A side
that has had players and has none at the start of its turn forfeits (R28). A
side that nobody was on when an admin started the match only takes dithers.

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
- `board_signpost` `{ board }`: the board's signpost, a plain figure that opens
  its record when clicked. `layout.ts` says where the map script puts it.
- `board_noticeboard` `{}`: the noticeboard, a plain figure that opens the
  welcome panel when clicked.

## Content

`boards`: name, the history line on its signpost, variant, turn length, minimum and most players a side, and
the moves each side has before dusk. The
settings every board shares (countdown, waits, offer caps) are the module's
config; `npx flagstone docs module board` lists both.

`umpire_lines`: an Umpire (the `figure` a board's `umpire` names), their shown
name and picture, and their lines for each of 21 events (`UMPIRE_EVENTS` in
`umpire.ts`). The Long Game's Tallykeeper has a set too, with two events of her own,
`move_played` and `no_offer`. The world's seeded generator picks among an event's lines. A
line may hold blanks the board fills in, and `validate` refuses any other:

| Blank | In |
|-------|----|
| `{side}` | the side it is about: countdown cancelled, match start, check, capture, promotion, castling, dither, forced move, point of order, early play, last ten seconds |
| `{piece}` | capture, promotion |
| `{seconds}` | countdown start, point of order |
| `{minimum}` | gathering call |
| `{marks}`, `{limit}` | dither |
| `{winner}`, `{loser}` | checkmate, white flag, forfeit, abandoned side, and `dusk.won` |
| `{why}` | automatic draw: the set's own `draws` |
| `{result}` | dusk rule: the set's own `dusk` |
| `{village}`, `{other}`, `{from}`, `{to}` | the Long Game's move played, with `{side}` and `{piece}`; `{village}` and `{side}` also in no offer |
| `{board}` | gathering, the countdown, match start and every ending |

The Umpire is a plain figure at the enclosure's Umpire tile. The module puts it
there at boot, it blocks its tile, and it is never saved. What they say goes to
everyone in the enclosure as a line of chat, and floats over their head. Words
rise as they float, so each new line goes to the lowest place that is free of the
older ones.
Clicking them opens the rules panel.

## Intents

- `board:offer` `{ from, to, promotion? }` (`e2`, `e4`): offers a move at the
  board you are seated at, and backs it. A live move offered again is a back.
  `promotion` is what a pawn on the last rank becomes; without it, a queen.
- `board:back` `{ offer }`: moves your back to an offer by its number.

- `board:stepIn` `{ square }`: takes a statue's place, from your side's bench
  or, if you are in no match, standing on a bench nobody taken is on.

- `board:switch` `{ which, on }`: flips your white flag (`flag`) or your offer
  to shake hands (`shake`).
- `board:leave` `{}`: gives up your seat. A statue takes your square.

All are refused with a code; `REFUSALS` in `shared.ts` has the words.

## Events

Players are given as entity IDs. `at` is a tile, `{ x, y, floor }`: of the square
the event is about, or the middle of the board. Effects and sounds cue on it. All are broadcast except `board:moveBacked`,
`board:umpireSays` and `board:welcome`.

- `board:matchStarted` `{ board, players, at }`: everyone is seated; `players` has
  each one's `entity` and `side`.
- `board:offerMade` `{ board, side, player, number, from, to, promotion?, at }`: a
  new offer. A live one offered again is a back.
- `board:backMoved` `{ board, side, offer }`: a back was put on a live offer. It
  does not say whose: that is for their own side only (R8).
- `board:movePlayed` `{ board, side, piece, from, to, taken, check, mate, by,
  mover, loser, promotion?, at, takenAt, checkAt }`: a move was chosen; its pieces are on their way.
  `by` offered it (null when the Umpire moves), `mover` and `loser` are the
  players who are the piece that moved and the piece taken (null for statues).
  `takenAt` is where the taken piece stood (not `to` in en passant) and `checkAt`
  where the king in check stands; each is null when there is none.
- `board:moveBacked` `{ board, side, players }`: who backed that move. Raised
  right after it, for other server modules, and sent to no client.
- `board:promotion` `{ board, side, square, piece, player, at }`: a pawn became
  another piece.
- `board:steppedIn` `{ board, side, square, player }`: a player took a
  statue's place.
- `board:umpireSays` `{ board, umpire, speaker, about, text }`: an Umpire said a
  line. Sent only to the players in the enclosure. The Long Game sends it too, with
  its own ID as `board`, and tells a played move to the whole map.
- `board:welcome` `{}`: the player is on the green for the first time, so show the
  welcome panel. Sent only to them, once; the flag `rank-and-file:welcomed`
  remembers it.
- `board:dither` `{ board, side, marks, at }`: a turn ended with no offer.
- `board:matchEnded` `{ board, winner, how, players, at }`: how is `checkmate`, or a draw
  with no winner: `stalemate`, `repetition`, `fifty_moves` or
  `material`. At dusk how is `dusk`, with a winner on points or a draw.
  `dithers` is a forfeit for three dither marks, `abandoned` for a side with
  no player left. `resignation` and `handshake` come from the switches (R23).
  `players` is everyone who was seated. `board:reset` raises nothing.

## Components

- `board:state`, on an unseen entity in the middle of each board: what
  everyone near knows (phase, position, clock, dither marks, white
  flags and handshakes, offers and their counts).
- `board:roster`, on the same entity: who is seated, on which side and as
  which piece. A piece with no player is a statue.
- `board:seat`, on a player: their board, side and square (none on the bench).
- `board:umpire`, on an Umpire's figure: their board.
- `board:signpost`, on a signpost: its board and that board's record (R37).
- `board:noticeboard`, on the noticeboard: what every board is doing, and its
  seated players.
- `board:switches`, on a seated player and sent only to them: their own white
  flag and offer to shake hands.
- `board:ballot`, on a seated player and sent only to them: their back,
  the offers they have left, and who on their side backs what.

## In the browser

- The overlay draws the starting squares while Gathering, a letter badge on
  every piece, the last move, the picked piece and where it can go, a
  numbered arrow per offer with a pip for each point of weight, and a ring
  round a king in check.
- The turn panel shows whose turn it is, the clock, the number of the move, the offers and who on
  your side backs them, and whether an offer's maker has moved their back away.
  From 10 moves before dusk it says how many are left and each side's points, and
  a result at dusk has the points. It says in words when a side offers a draw.
  It shows only inside the enclosure.
  With more than four offers each gets less room, so that nine fit in a small window.
- The Players panel (key R) lists both sides with their pieces and dither
  marks. A seated player also has the two switches and Leave match there,
  which asks once more. In a small window the lists scroll and the buttons stay.
- The welcome panel says how to play in three sentences and pictures, lists what
  each board is doing and the keys. It opens on a character's first arrival and
  from the noticeboard, and closes when the noticeboard is out of sight. Another
  module adds its keys with `ctx.use('board').keys([...])`.
- The record panel, from a click on a signpost, has the board's history, variant,
  clock, totals and last 10 results, and changes with each new result. Clicking
  the same signpost again puts it away.
- The rules panel, from the Rules button on the turn panel or a click on the
  Umpire, has the voting
  rules a page at a time, with the numbers of the board you are at. On a small
  board the first page is about Los Alamos chess (R36). `rules(page)` adds a page.
- Click one of your side's pieces, then a dotted square, to offer. With
  nothing picked, clicking a square your own piece can reach offers that
  move. A pawn's move to the last rank first shows the pieces to choose
  from (four, or three on a small board): the queen on the square itself, the others behind it. Keys 1 to 9 back an offer. From
  a bench, click a statue and press B to step in. Clicks off the squares
  still walk.
- With no mouse: the arrows move a marker (`cursor.ts`) and Space clicks on its
  square, through the same `BoardInput`. A piece has it from the first arrow; who
  walks brings it out with Space and puts it away with Escape. Another module's
  board gets it with `cursor(host)`, and draws it where `marked(board)` says.
- E does what a click on the nearest thing does, and Escape closes the window
  opened last (`windows.ts`). A module adds its own with `opens(component, open)`
  and `window(handle)`.
- The turn panel is only as wide as there is room for beside a big board. A
  player in the match who still can't see every square is told to fold the chat,
  to walk to the stands if they are on the bench, or to zoom the page out
  (`sight.ts`).

## Records

When a match ends the board adds the result to its record (R37): its totals
and its last 10 results, each with the winner, how it ended, the moves played
and the players a side had, leavers included. `records.ts` has the shape. It is
in the module's store under `record:<board>`, which the engine writes at once,
and is read at boot. `ctx.use('board').record(board)` gives it. `board:reset`
adds nothing. A saved record that does not read is logged and replaced at the next result.

## Admin commands

`<board>` is an ID or its name alone (`well_dispute`). All need the admin role.

| Command | Does |
|---------|------|
| `board:state <board>` | Prints the phase, position, clock, record and seats |
| `board:set <board> <position>` | Sets the position the next match starts from, in chess notation (6 rows of 6 for a small board) |
| `board:seat <board> <player> <square>` | Between matches, carries a player to the square, where a start seats them; in a match, puts them in a statue's place |
| `board:seat <board> <player> off` | Unseats a player; a statue takes their square |
| `board:start <board>` | Starts a match now, whoever is there |
| `board:reset <board>` | Ends the match with no result and returns to Gathering |

## Files

`layout.ts` is the shape of an enclosure, `records.ts` what a board remembers, `figures.ts` the plain figures, `umpire.ts` the Umpire's lines, `voice.ts` how one is said, `run.ts` one board and its match,
`commands.ts` the commands. In the browser, `view.ts` reads the board's
state, `overlay.ts` lists what to draw, `input.ts` turns clicks and keys into
intents, `cursor.ts` moves the keyboard's marker, `windows.ts` is E and Escape, `names.ts` cuts the names over heads, `hud.ts` is the turn panel and `roster.ts` the Players panel, `record-panel.ts` the signpost's, `welcome-panel.ts` the noticeboard's and
`rules-panel.ts` the rules panel; `client.ts` joins them. `testing.ts` has helpers for the scenario tests.
`engine.test.ts` tests the engine, not the game.

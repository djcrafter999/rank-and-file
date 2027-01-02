# Rank & File: design

What the game is. Read this before changing the game, and keep it
current: when a rule, map or system changes, change it here in the same
commit. Plans and bugs are issues in this repository, not notes here.

## Pitch

Rank & File is a chess match where each piece is a player, each side has
thirty seconds to agree on one move, and nobody is in charge. You walk
onto a board on the village green, stand on a square, and become that
square's piece. On your side's turn anyone on the side may offer a move,
everyone backs the offer they like, and when the clock runs out the
best-backed move is played. The rules are chess, which most people half
know already. The difficulty is people: thirty seconds is enough to see
a good move and not enough to win the argument. It is for groups of
friends and for strangers who enjoy shouting "not the bishop!" at each
other, and it is fun because every turn is a small election with a
deadline.

## Pillars

1. **You are a pawn, and you have opinions.** Every player always has
   something to say and a way to say it: an offer, a back, a call, a
   heckle. Nobody ever waits with nothing to do.
2. **The rules are chess; the game is the argument.** Nothing changes
   how pieces move. Everything the game adds is about how a side decides.
3. **Nobody is in charge.** No captains, no ranks that carry power, no
   kicking. Reputation is earned turn by turn and shown, never enforced.
4. **Walk up and play.** No queue, no lobby screen, no account progress
   needed. A match starts when people stand on squares.

## Players and sessions

- **Players per world:** 10 to 100 on one server. A board seats 2 to 32
  (up to 16 a side on the big boards, up to 12 a side on the small
  ones). The green has four match boards and the Long Game.
- **How players relate:** two sides compete; inside a side players
  cooperate and argue. Nobody can hurt, block or remove anybody.
  Spectators stand in the stands and talk across the board.
- **First 10 minutes:** a new player arrives at the crossroads, reads
  the noticeboard (three sentences and pictures), and walks to the
  first board on its list: the nearest one where somebody waits, or
  else the nearest one showing "Gathering". The list gives the way in
  steps and a button that walks there. Squares show which piece they hold.
  The player stands on one, the countdown runs, the rope closes, and
  within a minute they have backed their first move with one key press.
  By minute ten they have offered a move of their own and had it
  shouted down.
- **A typical session:** one to three matches of 15 to 25 minutes, some
  time in the stands heckling another board, and a vote at the Long
  Game on the way out.
- **Long-term goals:** honours (offers played, calls made right, mates
  delivered), the titles Loud, Caller and Voice of the Green, the
  board records on each signpost, and the village's standing on the
  Tally Stone from the Long Game.

## Core loop

**Minute to minute (one turn).** Your side's clock starts. Look at the
board. Offer a move by clicking a piece and a square, or back somebody
else's offer with a number key. Argue in the side channel. Change your
back when someone makes a better case. The clock runs out, the
best-backed move is played, and the piece (perhaps you) is carried to
its new square. On the other side's turn, call which of their pieces
will move, and heckle.

**Session (one match).** Stand on a square to take a piece. Play 25 to
50 turns a side. Get taken and move to the bench, where you still offer
and back. Step in for a statue if a piece has no player. Win, lose or
draw, then walk to another board.

**Long (weeks).** Build honours and a title. Add a vote to the Long
Game, the one board that never resets with the server, where the two
villages play one move every half hour of server time.

## Rules

Every rule is enforced by a game-local module and proved by a scenario
test. Rule ids are used in `backlog.md`.

**The board and taking a piece**

- **R1 Board layout.** One square is one tile. File a is the west
  column, rank 1 the south row. Chalk (the white side) starts on the
  two south ranks, Soot (the black side) on the two north ranks. Chalk
  moves first.
- **R2 Gathering.** A board with no match is Gathering: its four gates
  are open and anyone may walk on it. When each side has at least the
  board's minimum (2 a side on big boards, 1 a side on small boards)
  standing on its starting squares, a 20 second countdown runs. If a
  side drops below the minimum, the countdown is cancelled.
- **R3 Seating.** When the countdown ends, each player standing on a
  starting square is seated as that square's piece. Every other player
  inside the rope is moved to the stands. Every empty starting square
  gets a statue (a piece with no player). The four gates close.
- **R4 Pieces do not walk.** A seated player on the board cannot move
  by walking, by click or by key, for the whole match. Pieces change
  square only when a move is played.
- **R5 Nobody wanders in.** During a match a player who is not a piece
  and is found inside the rope (after logging in there, or an admin
  move) is moved to the stands within 1 second.
- **R40 One seat.** A character is seated in at most one match. A
  seated character cannot be seated on another board until the match
  ends or they leave it.

**The turn**

- **R6 Clock.** Each board has one turn length: 20, 30 or 60 seconds
  (30 on the standard board). The clock restarts for each side's turn.
- **R7 Offers.** Any seated player of the side to move, on the board or
  on the bench, may offer any legal move of any of the side's pieces.
  A player may make at most 2 offers a turn. A turn holds at most 9
  different offers. Offering a move that is already offered backs it
  and does not count as a new offer. Offers are not withdrawn.
- **R8 Backs.** Each seated player of the side to move has one back.
  They place it on one offer and may move it as often as they like
  until the move is played. Making an offer moves your back to it.
- **R9 It's my neck.** A back counts 1. It counts 2 when the offer
  moves the backer's own piece.
- **R10 Early play.** As soon as more than half of the side's seated
  players (counted by head, not by weight) back the same offer, it is
  played at once, but never in the first 3 seconds of the turn.
- **R11 Clock end.** When the clock runs out, the offer with the
  highest total weight is played. A tie goes to the offer backed by
  the player of the piece it moves, and then to the earliest offer.
- **R12 Dithering.** If the clock runs out with no offer, the Umpire
  plays a legal move chosen by the board's seeded generator and the
  side takes a dither mark. A side's third dither mark in a match
  forfeits the match.
- **R13 Forced move.** When the side to move has exactly one legal
  move, it is played after 3 seconds with no vote and no dither mark.
- **R14 Playing a move.** A played move takes 1.5 seconds, during
  which no offers or backs are accepted on that board. A taken piece
  leaves its square first, then the moving piece is carried to its
  square. In castling the king is carried first, then the rook. Then
  the other side's clock starts.
- **R15 Legal offers only.** The server checks every offer against the
  full rules of the board's variant. An offer that is not a legal move,
  including one that leaves the side's own king in check, is refused
  with a reason and counts for nothing.

**Chess**

- **R16 Movement.** Pawn, knight, bishop, rook, queen and king move and
  capture as in chess, including the pawn's two-square first step on
  big boards. Pieces other than the knight cannot pass through pieces.
- **R17 Castling.** King side and queen side castling are legal under
  the standard conditions: neither piece has moved, the squares between
  are empty, and the king is not in check, does not pass through an
  attacked square and does not land on one.
- **R18 En passant.** A pawn that has just made a two-square step may
  be taken en passant on the very next move only.
- **R19 Promotion.** An offer that moves a pawn to the last rank names
  the new piece: queen, rook, bishop or knight (queen if not named).
  Different choices are different offers. The pawn's player becomes
  the new piece.
- **R20 Check, mate and stalemate.** Check is announced to both sides.
  Checkmate ends the match and the side that moved wins. Stalemate
  ends the match as a draw.
- **R21 Automatic draws.** The match is drawn at once on the third
  repetition of a position, after 50 moves by each side with no
  capture and no pawn move, or when neither side has the pieces to
  give mate.
- **R22 Dusk rule.** After 50 moves by each side (40 on small boards)
  the Umpire counts what is left on the board: queen 9, rook 5, bishop
  3, knight 3, pawn 1. The higher count wins "on points". Equal counts
  are a draw.
- **R23 White flag and shaking hands.** Every seated player has two
  switches they may flip at any time: white flag and shake hands. The
  moment more than half of a side's seated players fly the white flag,
  that side resigns. The moment more than half of each side's seated
  players offer to shake hands, the match is drawn.

**The bench and the people**

- **R24 The bench.** A taken player is carried to their side's bench.
  They stay seated: they may walk, they keep their offers and their
  back, and their back always counts 1.
- **R25 Stepping in.** A benched player may take over one of their
  side's statues at any time outside the 1.5 seconds of a played move.
  The statue is removed and the player is carried to its square. The
  first request the server receives wins.
- **R26 Late arrivals.** A player who is not seated may join a match in
  progress only by stepping in for a statue, from that side's bench
  tiles, and only while that side has nobody on its bench. A side never
  has more seated players than the pieces it started with.
- **R27 Leaving.** When a seated player's character leaves the world,
  or the player chooses Leave match and confirms, their piece becomes a
  statue at once and they are no longer seated. If they return while
  the same match is running, they are seated on their old side's bench.
- **R28 Abandoned side.** A side with no seated player in the world at
  the start of its turn forfeits the match.
- **R29 Match end.** When a match ends the result is announced, the
  gates open, every player is unseated and free to walk, and honours
  are written. The last position stays on the board: its statues no
  longer block, a statue stands in for each player who walks off their
  square, and the last move and a king in check stay marked. 15 seconds
  later the statues are removed and the board returns to Gathering with
  the starting squares marked again.

**The crowd**

- **R30 Side channel.** Each match has a private chat channel per side.
  A line sent to the side channel reaches only the seated players of
  the sender's side in the sender's match. A player who is not seated
  cannot write to it.
- **R31 Heckles.** Eight canned calls are bound to keys. A heckle shows
  over the caller's head and in local chat for everyone within local
  range. One heckle every 3 seconds per player. Anyone inside a board's
  enclosure may heckle.
- **R32 Point of order.** Each seated player has one point of order per
  match. Raising it during their own side's turn adds 10 seconds to
  the running clock. A turn accepts at most one point of order.
- **R33 Calling.** During the other side's turn, each seated player may
  call one opposing piece, and may change the call until the move is
  played. If the called piece is the one that moves, the caller called
  it.
- **R34 Caller's ribbon.** On each side, the seated player with the
  most offers played in this match, with at least 2, wears the caller's
  ribbon. A tie is held by whoever reached the number first.
- **R35 Honours.** The honours in `content.md` (Honours) are counted
  per character exactly as their table says and saved with the
  character.

**Boards and the world**

- **R36 Small boards.** Small boards play Los Alamos chess: 6 by 6
  squares, back rank rook, knight, queen, king, knight, rook, no
  bishops, pawns step one square only, no en passant, no castling,
  promotion to queen, rook or knight.
- **R37 Board records.** Each board keeps its totals (Chalk wins, Soot
  wins, draws) and its last 10 results, shown on its signpost. Records
  survive a server restart. A match in progress does not: after a
  restart every match board is Gathering.
- **R38 The Long Game.** One big board is played by the two villages
  and never by standing on it: all its pieces are statues and its rope
  never opens. One turn lasts 30 minutes of server running time. A
  player with a village, standing inside the Long Game's enclosure,
  may offer and back for their village's side under R7, R8 and R15.
  Every back counts 1, there is no early play, ties go to the earliest
  offer, and a turn with no offer is played by the Tallykeeper's seeded
  choice with no penalty. R16 to R21 apply. The position, the clock,
  the offers and the backs are saved on every change and survive a
  restart. When a game ends the Tally Stone records it and a new game
  starts one turn length later.
- **R39 Villages.** A character chooses a village once, at a Long Game
  lectern: Upper Cross plays Chalk, Nether Cross plays Soot. The choice
  is saved with the character and only an admin can change it.

## Systems

### Chess rules (game-local module `chess`)

A rules library with no world in it: given a variant (standard or Los
Alamos) and a position, it lists legal moves, applies a move, and
reports check, checkmate, stalemate, the three automatic draws and the
material count. It runs on the server (the authority, R15) and in the
browser (to light up the squares a selected piece can reach). Positions
are written and read as one line of text in standard chess notation so
tests and admin commands can set any position. It enforces R16 to R22
and R36.

### Boards and matches (game-local module `board`)

Each board on the map is one placed anchor naming a board definition
(size, variant, clock, minimum a side). The module keeps each board's
phase and all match state in memory:

| Phase | What is true | Leaves when |
|-------|--------------|-------------|
| Gathering | Gates open, starting squares marked | Both sides reach the minimum (R2) |
| Countdown | 20 s shown to everyone near | Ends (R3) or a side drops below the minimum |
| Turn (Chalk or Soot) | Clock running, offers and backs open | Early play, clock end, forced move, or a match-ending rule |
| Playing | 1.5 s, pieces carried (R14) | The move is done |
| Finished | Result and last position shown, everyone free | 15 s later (R29) |

Pieces are moved by writing their position. The rope is ordinary
blocking tiles; the four gates are opened and closed with run-time tile
changes. A statue is a plain entity the module spawns and removes, not
saved with the map. A guard refuses the walking intents for seated
players who are on the board (R4). The browser asks for no step of theirs
either, so a piece does not shake, and the walking keys move the marker. A key
that is still down when the match ends walks only once it is pressed again. This
module enforces R1 to R15, R23 to R29 and R40, and owns the admin commands used by tests.

### Offers, backs and the clock (inside `board`)

Offers are numbered 1 to 9 in the order made and keep their number for
the turn, so the key that backs an offer never changes under a player's
finger. The HUD lists each offer as piece, from-square, to-square, the
offerer's name, and the backs it holds. Everyone near the board,
including the other side and the stands, sees the offers and counts.
Who backed what is shown only to the backer's own side, which is also
told when whoever made an offer has their back elsewhere now. The rules
panel says who sees what.

### The crowd (game-local module `crowd`)

The side channel, heckles, points of order, calling, the caller's
ribbon, honours and titles (R30 to R35). It listens to the events the
`board` module raises and uses the engine's chat and flags modules.

| Title | Needs |
|-------|-------|
| Loud | 10 offers played |
| Caller | 50 offers played |
| Voice of the Green | 250 offers played |

Titles show in the roster panel next to the name. They give no power.

### The Long Game (game-local module `longgame`)

R38 and R39: the persistent board, village choice, the lecterns, the
Tally Stone and the chronicle of finished games. It uses `chess` for
rules and its own saved state in the module's key-value store.

### Umpires

Each match board has an Umpire figure beside the rope. The Umpire is
the voice of the `board` module: announcements (countdown, check, a
dither, the result) appear as that Umpire's lines to everyone in the
enclosure. Clicking an Umpire opens the rules panel; so
does the Rules button on the turn HUD. Umpires are plain
figures placed by the module, not engine NPCs.

## Progression and economy

There is no XP, no level, no currency and no items. Progress is honours
and three titles. Pacing targets: a first match within 3 minutes of
arriving; Loud within about 3 matches; Caller within about 15; Voice of
the Green is a long-haul badge. A standard match targets 15 to 25
minutes: with early play most turns end in 10 to 20 seconds, and the
dusk rule caps the worst case at about 55 minutes on the 30 second board.

## Multiplayer

- **Sides** are a match's own business: Chalk or Soot for one match,
  chosen by where a player stands. Parties and guilds are not used.
- **Chat:** local speech reaches across a board (range 14), a side
  channel per match (R30), global and whisper as the engine gives them.
- **No PvP, no trade, no instances.** The green is one shared map so
  every match has an audience.
- **Griefing protections.** A player cannot hold a side hostage: any
  side member may offer any piece's move (R7), an idle side still moves
  (R12), a leaver's piece becomes a statue (R27), and one player's bad
  back is one vote. Heckles are canned text. Offers are capped (R7).
  Moderators have the engine's mute, kick and ban, and `board:unseat`,
  which takes a player out of one match (`docs/moderation.md`).
- **Logging out mid-match** is R27. A restart mid-match is R37.
- **A backup** holds all of the above; `docs/operations.md` restores one.

## Maps

| Map | Floors | What it is | Instance policy | Connects to |
|-----|--------|------------|-----------------|-------------|
| `rank-and-file:midsummer_cross` | 1 | The green: a crossroads, four match boards with ropes, benches and stands, the Long Game in the middle, a pond and the Scold's Oak | Shared | Nothing; the two village lanes end at the map edge |

Board enclosures, in local tiles from each board's anchor:

| Part | Big board (8 by 8) | Small board (6 by 6) |
|------|--------------------|----------------------|
| Squares | columns 1-8, rows 1-8; file f, rank r is column f, row 9 minus r | columns 1-6, rows 1-6; file f, rank r is column f, row 7 minus r |
| Rope | the ring at columns and rows 0 and 9 | the ring at columns and rows 0 and 7 |
| Gates | (4,0), (5,0), (4,9), (5,9) | (3,0), (4,0), (3,7), (4,7) |
| Chalk bench | columns 1-8, rows 11-12 | columns 1-6, rows 9-10 |
| Soot bench | columns 1-8, rows -3 to -2 | columns 1-6, rows -3 to -2 |
| Stands | columns -4 to -2 and 11 to 13, rows 0-9 | columns -4 to -2 and 9 to 11, rows 0-7 |
| Umpire | (10,4) | (8,3) |
| Signpost | (-1,10) | (-1,8) |
| Enclosure | (-5,-4) to (14,13) | (-5,-4) to (12,11) |

## Modules

Engine modules on: **chat**, **flags**, **particles**, **audio**. The
game lists these four and does not use the kit-rpg preset. Game-local
modules: **chess**, **board**, **crowd**, **longgame**. Config is in
`docs/engine-notes.md`.

## UI and controls

| Input | Does |
|-------|------|
| Click one of your side's pieces, then a lit square | Offer that move (R7). Clicking a lit square with nothing selected offers your own piece's move there. |
| Click one of the pieces shown when a pawn goes to the last rank (four, or three on a small board) | Offer that promotion (R19): the queen is on the last rank itself, the others on the squares behind it |
| Arrows, or W A S D | Walk, or move the marker while it is out. A piece in a match does not walk (R4), so there they always move it |
| Space | A click on the marker's square, by the same rules: offer, promote, call or pick a statue. For somebody who walks (on a bench, or at the Long Game) the first press brings the marker out |
| E | Open what stands nearest, within 12 tiles, as a click on it does; again to close it |
| Esc | Close the window that was opened last. With none open, put the marker away, so that the arrows walk again |
| Keys 1 to 9 | Back the offer with that number (R8) |
| Click an opposing piece on their turn | Call it (R33) |
| P | Point of order (R32) |
| F1 to F8 | Heckles (R31) |
| G, then 1 to 8 | The same heckles, from a small wheel in the turn HUD, for keyboards without function keys. While it is open the numbers don't back offers; any other key puts it away |
| Y | Type to the side channel (R30) |
| B, with a statue selected | Step in (R25, R26) |
| R | Roster panel: both sides, pieces, titles, ribbon, white flag and shake hands switches, Leave match |
| H | Honours panel |
| C | Fold the chat away, or open it. While it is folded, Enter opens it for one line |
| Enter | Type in the chat |
| Click an Umpire, signpost, noticeboard, lectern, Wenna or the Tally Stone | Rules, board record, welcome panel, Long Game (lectern and Wenna), village tally |

On screen: a board overlay (a badge on every piece, low on a player's left
and on a statue's robe, always on the piece's own square, last move, lit squares, offer arrows with numbers and counts, the
ribbon, check on the king's square) and a turn HUD (whose turn, the
clock, the number of the move and how many there are before dusk, the offer
list, dither marks, flag and handshake counts, buttons for the roster and rules
panels). From 10 moves before dusk it counts them down and shows each side's
points (R22), and the result of a match that dusk decides gives the points. Once
more than half of one side offers to shake hands it says that the side offers a
draw, and tells the other side how to agree (R23).
Movement uses the engine's defaults off the board.
The view is centred on the player and shows at least 15 tiles down and 23 across,
enough for a big board from any of its squares with the turn panel beside it. A
window too small for that at the art's own size can cut off part of the board. The turn HUD narrows to stay beside a big board: in a window of 960 by
540 a seated player sees every square from any square, with the chat folded.
With more than four offers the panel gives each less room, so that nine of them
and the buttons fit: names are cut short, and in a window under 640 pixels high
only the leading offer and the player's own say who offered them.
The roster scrolls in a small window; its buttons stay in sight, and so do the
turn panel's and those that turn the pages of the rules.
Every window fits the page down to 360 pixels wide, and a window that is opened
lies over the turn panel. One in the corner ends above the chat. Words on the page are 13 pixels or more.
On the map, names are 13 pixels and the words that float over a head 14, at
every zoom. Names side by side in a row are cut short so that they never cover
each other: four letters each on a full rank in a small window, eight in one
that is drawn at twice the size, and more beside an empty square or a short
name. Names that would come out the same end with their own last letters
(Player1 and Player2 are Pla1 and Pla2), and every second one is a little lower.
The mouse or the marker on a square shows the whole name of who stands there, and
leaves out the ones it would cover. The Players panel always has them in full.
The marker is four light corners on a dark edge round one square, a shape no
other mark has. Only its own player sees it. It comes out on their own square,
or on the nearest one, stops at the edges of the board, and goes when their
place in the match changes, when the match ends, or when they click with the
mouse. A line in the turn HUD says what its keys are when it comes out. The
whole game can be played with no mouse: Tab reaches the buttons and Space
or Enter presses them.
Before a match the panel names the piece the player stands on, how many each
side needs and how many it has; during it, which piece they are. A click that offers nothing,
or that would walk a piece, gets a line that says why.
When something is still out of sight, the HUD says what to do: fold the chat,
walk to the stands (for a player on the bench) or zoom the page out.
On a page held upright with no room beside a big board, such as a phone's, the
turn HUD lies along the top instead, above the board for a player on any square
of it (on a page 844 pixels high; a lower one covers a rank or two).
Whose turn it is, the clock and the offers come first there, a line each, with
the player's own and the leading one on top, and the rest scrolls. The chat is
lower too.
It says nothing about squares out of sight, since a phone can't do any of that.
Away from a board a touch screen has a row of buttons at the top for the sound
settings, the players and the honours. It goes while the turn HUD is there.

Nothing is told by colour alone. A Chalk badge is a light piece with a dark
outline and a Soot badge a dark piece with a light one; the HUD has a C in
a light round or an S in a dark square for the side to move and for the
player's own. The offer in front says "leads" beside its weight and has a
broader arrow and a ring round its number; offers with the same weight say
"level". The offer a player backs says "your back", also on the
Long Game's panel. A square the picked piece can reach has a dot, and a switch
that is on has a tick. Every key above is on
the welcome panel's list.

The default UI lacks nothing this game must have; the engine's bag,
target frame and hotbar are simply absent because their modules are off.

## Out of scope

- Any change to how chess pieces move, power-ups, or items.
- Ratings, ladders, matchmaking, tournaments and seasons.
- Captains, kicking, or any vote to remove a player from a side.
- Combat, levels, currency, shops, quests, parties and guilds.
- A computer opponent. A side with no players forfeits (R28).
- Touch and gamepad play.
- Free-text piece names, custom boards made by players.

## Settled questions

Answered in M7 with 50 bot matches (`tools/balance.ts`). The bots are a
model of casual players, so the first evening with people may reopen them.

- **30 seconds is right for 16 a side.** The clock does not grow with the
  side. With early play the median turn is about 11 seconds at 2, 8 and 16 a
  side alike, and 9 turns in 10 are over within 22: a bigger side needs more
  heads to agree, but has more offers sooner.
- **The 3 second floor stays.** Almost no turn comes near it.
- **Three dither marks stay.** No side that was there lost a match to them.
- **Dusk comes after 50 moves each on the big boards, not 60.** At 60 half
  of the matches ran until dusk and 2 a side took 28 minutes. At 50 the
  medians are 18 to 21 minutes. The small boards keep 40: 15 to 17 minutes.
- **The other side sees offers as they are made.** Calling and heckling
  feed on them.
- **A Long Game turn stays half an hour.** On a quiet server the
  Tallykeeper keeps it moving. It is one value, `clockMs` in
  `content/long_games/long_game.json`.

# Rank & File: content list

Every piece of content the game ships, with its id. Ids are
`rank-and-file:<name>`. The game has no engine NPCs, items, loot,
skills, quests, dialogues or shops, because those modules are off; the
sections below say so and list what stands in their place. The M column
is the milestone that adds the row.

## Maps

| Id | Name | Size (tiles) | Floors | Contents | Milestone |
|----|------|--------------|--------|----------|-----------|
| `rank-and-file:midsummer_cross` | Midsummer Cross | 112 x 80 | 1 | The crossroads and start point (56,72), the noticeboard (58,68), five board enclosures (below), the Scold's Oak (56,58), the pond (96,36 to 104,44), the crossroads itself where the lanes meet at (56,67), a lane from it to the south of each match board, the lane to Upper Cross, which goes round the Scold's Oak and then east of the Long Game and leaves north at column 56, the lane to Nether Cross leaving south at column 56, hedges two deep along the edges | M1 builds the Well Dispute corner and the crossroads; M4 the rest; M5 the Long Game |

Board anchors on the map (the anchor is the enclosure's local (0,0);
see design.md, Maps, for the local layout):

| Board | Anchor (x,y) | Enclosure on the map | Milestone |
|-------|--------------|----------------------|-----------|
| `rank-and-file:well_dispute` | (20,16) | (15,12) to (34,29) | M1 |
| `rank-and-file:hedge_dispute` | (78,16) | (73,12) to (92,29) | M4 |
| `rank-and-file:goose_dispute` | (22,52) | (17,48) to (34,63) | M4 |
| `rank-and-file:bridge_toll` | (82,52) | (77,48) to (94,63) | M4 |
| `rank-and-file:long_game` | (50,34) | (45,30) to (64,47) | M5 |

## Tilesets and sprites

| Id | Kind | What is in it | Milestone |
|----|------|---------------|-----------|
| `rank-and-file:green_tiles` | tileset | grass (3 kinds), a light and a dark stone square that block walking (the Long Game's), lane, light square, dark square, rope (blocks walking, not sight), gate open (walkable), bench plank (one with a Chalk trim, one with a Soot trim, so each carries its own bench tag), stands plank, hedge (blocks walking and sight), pond water (blocks walking), oak trunk (blocks both), oak canopy (overhead, 3 by 3 tiles), starting-square mark, bunting post. Placeholder cells in M1, drawn art in M6 | M1, M6 |
| `rank-and-file:badges` | sprite | 12 frames: pawn, knight, bishop, rook, queen, king in Chalk and in Soot. Drawn over each piece by the overlay | M1, M6 |
| `rank-and-file:statue_chalk` | sprite | 6 frames, one per piece kind: the body of a Chalk statue | M1, M6 |
| `rank-and-file:statue_soot` | sprite | 6 frames: the body of a Soot statue | M1, M6 |
| `rank-and-file:villager` | sprite | The player character, four facings, walk frames | M1, M6 |
| `rank-and-file:umpire` | sprite | 5 frames, one per Umpire and the Tallykeeper | M3, M6 |
| `rank-and-file:furniture` | sprite | signpost, noticeboard, lectern, Tally Stone | M4, M6 |
| `rank-and-file:markers` | sprite | offer arrow head (16 ways), number discs 1-9, last-move corners, lit-square dot, call mark, caller's ribbon, check ring, white flag, handshake | M1, M6 |

## NPCs and monsters

None. The npc module is off. The five figures below are plain entities
placed by the `board` and `longgame` modules: they stand still, have a
sprite and a name, and open a panel when clicked.

| Id | Name | Stands at | Opens | Line set | Milestone |
|----|------|-----------|-------|----------|-----------|
| `rank-and-file:umpire_hob` | Hob Quillon | Well Dispute, local (10,4) | Rules panel | `rank-and-file:lines_hob` | M3 |
| `rank-and-file:umpire_ottoline` | Dame Ottoline Farthing | Hedge Dispute, local (10,4) | Rules panel | `rank-and-file:lines_ottoline` | M4 |
| `rank-and-file:umpire_pip` | Pip Tansy | Goose Dispute, local (8,3) | Rules panel (small-board page first) | `rank-and-file:lines_pip` | M4 |
| `rank-and-file:umpire_marrow` | Old Marrow | Bridge Toll, local (8,3) | Rules panel (small-board page first) | `rank-and-file:lines_marrow` | M4 |
| `rank-and-file:tallykeeper_wenna` | Wenna Shale | Long Game, local (10,4) | Long Game panel | `rank-and-file:lines_wenna` | M5 |

## Items

None. The inventory module is off. Nothing is carried, dropped or owned.

## Loot tables

None.

## Skills and status effects

None. The skills, combat and stats modules are off.

## Quests

None. The quests module is off. What a player works toward is the
honours and titles below.

## Dialogues

None. The dialogue module is off. Text a player reads comes from the
panels and line sets below.

## Shops

None.

## Other content types

### Boards (content type `boards`, module `board`)

| Id | Name | Variant | Squares | Clock | Minimum a side | Most a side | Dusk rule at | Umpire | Milestone |
|----|------|---------|---------|-------|----------------|-------------|--------------|--------|-----------|
| `rank-and-file:well_dispute` | The Well Dispute | standard | 8 x 8 | 30 s | 2 | 16 | 50 moves each | `rank-and-file:umpire_hob` | M1 |
| `rank-and-file:hedge_dispute` | The Hedge Dispute | standard | 8 x 8 | 60 s | 2 | 16 | 50 moves each | `rank-and-file:umpire_ottoline` | M4 |
| `rank-and-file:goose_dispute` | The Goose Dispute | Los Alamos | 6 x 6 | 20 s | 1 | 12 | 40 moves each | `rank-and-file:umpire_pip` | M4 |
| `rank-and-file:bridge_toll` | The Bridge Toll | Los Alamos | 6 x 6 | 30 s | 1 | 12 | 40 moves each | `rank-and-file:umpire_marrow` | M4 |

Shared board settings (config of the `board` module, one value each):
countdown 20 s, early-play floor 3 s, forced-move wait 3 s, play time
1.5 s, reset 15 s, offers per player per turn 2, offers per turn 9,
dither marks to forfeit 3, point of order 10 s, heckle gap 3 s.

### The Long Game (content type `long_games`, module `longgame`)

It is a content type of its own, because nobody stands on it: it has no minimum,
no most and no dusk.

| Id | Name | Variant | Squares | Clock | Figure | Milestone |
|----|------|---------|---------|-------|--------|-----------|
| `rank-and-file:long_game` | The Long Game | standard | 8 x 8 | 30 min of server time | `rank-and-file:tallykeeper_wenna` | M5 |

### Pieces (content type `pieces`, module `chess`)

| Id | Name | Letter | Points (R22) | Badge frame | Milestone |
|----|------|--------|--------------|-------------|-----------|
| `rank-and-file:pawn` | Pawn | P | 1 | 0 | M1 |
| `rank-and-file:knight` | Knight | N | 3 | 1 | M1 |
| `rank-and-file:bishop` | Bishop | B | 3 | 2 | M1 |
| `rank-and-file:rook` | Rook | R | 5 | 3 | M1 |
| `rank-and-file:queen` | Queen | Q | 9 | 4 | M1 |
| `rank-and-file:king` | King | K | none | 5 | M1 |

### Placed entity types (game-local)

| Type | Module | What it marks | Milestone |
|------|--------|---------------|-----------|
| `board_anchor` | `board` | A board's local (0,0), naming its board id | M1 |
| `board_signpost` | `board` | A board's signpost; opens the board record panel | M4 |
| `board_noticeboard` | `board` | The noticeboard at the crossroads; opens the welcome panel | M4 |
| `longgame_anchor` | `longgame` | The Long Game's local (0,0), naming its id | M5 |
| `longgame_lectern` | `longgame` | A village's lectern (Chalk at local (4,11) and (5,11), Soot at local (4,-2) and (5,-2)); opens the Long Game panel | M5 |
| `longgame_tally_stone` | `longgame` | The Tally Stone at local (10,6); opens the village tally | M5 |

Tile tags claimed by `board`: `rope`, `gate`, `bench_chalk`,
`bench_soot`, `stands`.

### Heckles (content type `heckles`, module `crowd`)

| Id | Key | Text over the head | Milestone |
|----|-----|--------------------|-----------|
| `rank-and-file:heckle_push` | F1 | "Push!" | M3 |
| `rank-and-file:heckle_hold` | F2 | "Hold the line!" | M3 |
| `rank-and-file:heckle_not_me` | F3 | "Not me!" | M3 |
| `rank-and-file:heckle_take_it` | F4 | "Take it! Take it!" | M3 |
| `rank-and-file:heckle_mind_out` | F5 | "Mind the bishop!" (on small boards: "Mind the knight!") | M3 |
| `rank-and-file:heckle_shame` | F6 | "Shame!" | M3 |
| `rank-and-file:heckle_huzzah` | F7 | "Huzzah!" | M3 |
| `rank-and-file:heckle_whose_idea` | F8 | "Whose idea was that?" | M3 |

### Honours (flags, module `crowd`; R35)

All are counters saved with the character by the flags module.

| Flag | Counts | Goes up by 1 when | Milestone |
|------|--------|-------------------|-----------|
| `rank-and-file:games_played` | Matches finished while seated | a match you are seated in ends | M3 |
| `rank-and-file:games_won` | Wins | it ends and your side won | M3 |
| `rank-and-file:games_drawn` | Draws | it ends drawn | M3 |
| `rank-and-file:offers_made` | Offers | you make a new offer (not a repeat of a live one) | M3 |
| `rank-and-file:offers_played` | Offers played | an offer you made is the move played | M3 |
| `rank-and-file:backed_right` | Good backs | your back is on the move played | M3 |
| `rank-and-file:captures` | Captures | your own piece takes a piece | M3 |
| `rank-and-file:times_taken` | Times taken | your piece is taken | M3 |
| `rank-and-file:promotions` | Promotions | your pawn promotes | M3 |
| `rank-and-file:checks_given` | Checks | your own piece's move gives check | M3 |
| `rank-and-file:mates_delivered` | Mates | your own piece's move is checkmate | M3 |
| `rank-and-file:called_it` | Calls made right | the opposing piece you called moves | M3 |
| `rank-and-file:points_of_order` | Points of order | you raise one | M3 |
| `rank-and-file:stepped_in` | Statues replaced | you step in | M3 |
| `rank-and-file:longgame_votes` | Long Game turns | a Long Game move is played in a turn where you held a back | M5 |
| `rank-and-file:longgame_wins` | Long Game wins | a Long Game ends, your village won, and you backed in it at least once | M5 |
| `rank-and-file:village` | Village | set once: 1 Upper Cross, 2 Nether Cross (R39) | M5 |
| `rank-and-file:welcomed` | Not an honour: the welcome panel has been shown | set once on first arrival (module `board`) | M4 |

### Titles (module `crowd`)

| Id | Name | Needs | Milestone |
|----|------|-------|-----------|
| `rank-and-file:title_loud` | Loud | `rank-and-file:offers_played` at 10 | M3 |
| `rank-and-file:title_caller` | Caller | `rank-and-file:offers_played` at 50 | M3 |
| `rank-and-file:title_voice` | Voice of the Green | `rank-and-file:offers_played` at 250 | M3 |

### Umpire line sets (content type `umpire_lines`, module `board`)

Each set has one or more lines per event; the board's seeded generator
picks among them. Events: gathering call, countdown start, countdown
cancelled, match start, check, capture, promotion, castling, dither,
forced move, point of order, early play, last ten seconds, white flag,
handshake, checkmate, stalemate, automatic draw, dusk rule, forfeit,
abandoned side. The Long Game adds two: move played, and a move nobody
offered. Sample lines are in story.md. A set also names its figure (as a
board's `umpire` does), speaker and picture, says why each automatic draw is
one and how the count at dusk came out. Lines leave blanks such as `{side}`,
which the board fills in; `modules/board/README.md` lists them. The gathering call goes to whoever comes first after a board opens.

| Id | Speaker | Voice | Lines to write | Milestone |
|----|---------|-------|----------------|-----------|
| `rank-and-file:lines_hob` | Hob Quillon | brisk, fair, tired of the well | 21 events x 2, written | M3 |
| `rank-and-file:lines_ottoline` | Dame Ottoline Farthing | grand, slow, quotes precedent | 21 events x 2 | M4 |
| `rank-and-file:lines_pip` | Pip Tansy | fast, keen, loses count | 21 events x 2 | M4 |
| `rank-and-file:lines_marrow` | Old Marrow | gruff, charges for everything | 21 events x 2 | M4 |
| `rank-and-file:lines_wenna` | Wenna Shale | dry, patient, thinks in decades | 9 events x 2 (Long Game events only), written | M5 |

### Panels and their text (modules `board`, `crowd`, `longgame`)

| Id | Opened by | Shows | Milestone |
|----|-----------|-------|-----------|
| `rank-and-file:panel_welcome` | Noticeboard; first login | How to play in three sentences, the keys, what each board is doing and who waits there, the way to it and a button to walk there | M4 |
| heckle wheel | G, or its button on the turn HUD | The eight heckles round a middle, each with its number (R31) | M7 |
| `rank-and-file:panel_rules` | Any Umpire, or the Rules button on the turn HUD | The voting rules (R6 to R14, R23 to R27, R32, R33) in plain words, a small-board page (R36) | M2 |
| `rank-and-file:panel_roster` | R | Both sides: player, piece, title, ribbon, dither marks, the two switches, Leave match | M2 (switches), M3 (titles) |
| `rank-and-file:panel_honours` | H | The player's honours and title | M3 |
| `rank-and-file:panel_record` | A signpost | The board's one-line history, totals and last 10 results (R37) | M4 |
| `rank-and-file:panel_longgame` | A lectern, Wenna Shale | Position, clock, offers and backs, village choice on first use (R38, R39) | M5 |
| `rank-and-file:panel_tally` | The Tally Stone | Village totals and the chronicle of finished Long Games | M5 |

### Particles

| Id | Look | Played | Milestone |
|----|------|--------|-----------|
| `rank-and-file:offer_glow` | A soft slow glow in Chalk's blue | Steady on each square a Chalk offer goes to, while the offer lives | M6 |
| `rank-and-file:offer_glow_soot` | The same in Soot's rust | Steady on each square a Soot offer goes to | M6 |
| `rank-and-file:capture_puff` | A puff of chalk dust, 14 specks | On the square where a Chalk piece is taken | M6 |
| `rank-and-file:capture_puff_soot` | A puff of soot, 14 specks | On the square where a Soot piece is taken | M6 |
| `rank-and-file:check_ring` | A red ring pulsing outward once | On the checked king's square | M6 |
| `rank-and-file:promotion_sparks` | Gold sparks rising | On the promotion square | M6 |
| `rank-and-file:mate_confetti` | Paper scraps in Chalk's colours falling | Over the whole board at checkmate | M6 |
| `rank-and-file:mate_confetti_soot` | Paper scraps in Soot's colours falling | With `mate_confetti` | M6 |

### Sounds

| Id | Kind | Played | Milestone |
|----|------|--------|-----------|
| `rank-and-file:knock` | effect, positional | Each move played, at the destination | M6 |
| `rank-and-file:capture_thud` | effect, positional | Each capture | M6 |
| `rank-and-file:tick` | effect, to the side to move only | Each of the last 10 seconds | M6 |
| `rank-and-file:bell_check` | effect, positional | Check | M6 |
| `rank-and-file:gavel` | effect, positional | Match start and each result | M6 |
| `rank-and-file:cheer` | effect, positional | Checkmate, win on points | M6 |
| `rank-and-file:groan` | effect, positional | A dither mark | M6 |
| `rank-and-file:chime_called` | effect, to the caller only | A call made right | M6 |
| `rank-and-file:horn_promotion` | effect, positional | A promotion | M6 |
| `rank-and-file:cough` | effect, positional | A point of order | M6 |
| `rank-and-file:rope_creak` | effect, positional | Gates closing and opening | M6 |
| `rank-and-file:long_bell` | effect, whole map | A Long Game move is played | M6 |
| `rank-and-file:green_afternoon` | music | The map's music | M6 |
| `rank-and-file:birdsong` | ambient loop | The whole green | M6 |

### Chat channels and commands

| Id | Kind | Who | Milestone |
|----|------|-----|-----------|
| `crowd:side` | chat channel (R30), `/side` in the chat box | Seated players of one side of one match | M3 |
| `board:state` | admin command | Prints a board's phase, position, clock, seats | M1 |
| `board:set` | admin command | Sets a board's position from one line of chess notation, and whose turn | M1 |
| `board:seat` | admin command | Seats or unseats a named player on a board and square | M1 |
| `board:start` | admin command | Starts a match now, skipping the countdown | M1 |
| `board:reset` | admin command | Ends the match with no result and returns to Gathering | M1 |
| `board:unseat` | moderator command | Takes a named player out of their match: their piece becomes a statue, and they get no seat in it again (`docs/moderation.md`) | M7 |
| `longgame:advance` | admin command | Ends the current Long Game turn now | M5 |
| `longgame:village` | admin command | Changes a character's village, or with `none` lets them choose again (R39) | M5 |

## Scripts the game needs

All behaviour lives in four game-local modules; there are no content
scripts.

| Script / module | Trigger | Does | Rule |
|-----------------|---------|------|------|
| `chess`: legal moves | Called with a variant and a position | Lists every legal move for the side to move | R15, R16, R17, R18, R19, R36 |
| `chess`: apply move | Called with a legal move | Returns the next position, what was taken, and which extra piece moved (castling) | R14, R16 to R19 |
| `chess`: position status | Called with a position and its history | Check, checkmate, stalemate, repetition, 50 moves, insufficient material, material count | R20, R21, R22 |
| `board`: gathering watcher | Every 5 ticks per Gathering board | Counts players on starting squares, starts and cancels the countdown | R2 |
| `board`: seating | Countdown end, or `board:start` | Seats players, clears the board, spawns statues, closes gates | R1, R3, R40 |
| `board`: walking guard | Every walking intent | Refuses it for a seated player standing inside the rope | R4 |
| `board`: stray sweep | Every 20 ticks per board in a match; each player arrival | Moves unseated players found inside the rope to the stands | R5 |
| `board`: offer intent | A player offers | Checks seat, side, phase, caps and legality; records or refuses | R7, R15 |
| `board`: back intent | A player backs | Moves the player's back; checks early play | R8, R9, R10 |
| `board`: turn clock | Every tick per board in a turn | Counts down; at zero picks the move; handles forced moves and dithers | R6, R11, R12, R13 |
| `board`: play a move | A move is chosen | Runs the 1.5 s step: removes the taken piece, transfers the mover (and rook), updates seats, raises events, checks for the end | R14, R19, R20, R21, R22, R24 |
| `board`: switches | A player flips white flag or shake hands | Recounts; resigns or draws the match | R23 |
| `board`: step in | A player asks to take a statue | Checks bench or late-arrival conditions; swaps statue for player | R25, R26 |
| `board`: leave and return | A character leaves the world, chooses Leave match, or arrives | Makes the piece a statue; reseats a returner on the bench; forfeits an empty side | R27, R28 |
| `board`: match end | Any ending | Announces, opens gates, unseats, writes the record, keeps the last position in sight; after 15 s removes its statues and resets | R29, R37 |
| `board`: overlay and HUD | Each frame in the browser | Draws badges, lit squares, offers, last move, check, the clock and the offer list | pillar 1 |
| `crowd`: side channel | A line on `crowd:side` | Sends it to the sender's side in the sender's match, or refuses | R30 |
| `crowd`: heckle intent | F1 to F8 | Checks the gap and the enclosure; says the line locally | R31 |
| `crowd`: point of order | P | Checks the player's one use and the turn's one use; adds 10 s | R32 |
| `crowd`: call intent | Click on an opposing piece | Records the call; on the move, credits right calls | R33 |
| `crowd`: ribbon | Each played move | Recounts offers played per side; moves the ribbon | R34 |
| `crowd`: honours | Events from `board` and `longgame` | Adds to the flags in the Honours table | R35 |
| `longgame`: village choice | First use of a lectern | Asks once, saves the flag | R39 |
| `longgame`: turn | Every tick | Counts the 30 minute turn in ticks; at zero plays the best-backed offer or the seeded choice | R38 |
| `longgame`: save and load | Every change; boot | Writes position, history, clock, offers and backs to the module store; restores at boot | R38 |
| `longgame`: game end | Mate, stalemate or automatic draw | Writes the chronicle and tally, starts a new game one turn later | R38 |

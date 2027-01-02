# Rank & File: art and audio

The engine takes art as PNG sheets, imported with `npx flagstone art`.
Everything in the game is drawn and synthesized in this project, and M6
replaced the last placeholder. Every asset is listed with how it was made in
`CREDITS.md`.

## Style

- **Look:** a sunny village green in flat, friendly pixel art. Grass
  in two warm greens, cream and slate board squares, red and white
  rope, faded bunting. Chalk is off-white with a pale blue trim; Soot
  is charcoal with a rust trim. Both read clearly on both square
  colours and for colour-blind players, because every badge also has
  its own outline shape.
- **Tile size and scale:** 32 x 32, integer zoom. A board is 8 or 6
  tiles across, so the default zoom shows a whole enclosure.
- **Character style:** small round villagers, four facings, a two-frame
  walk. A player on a square wears the piece as a badge low on
  their left, never over the next square, where it would pass for a piece (a hat silhouette: pawn's cap, knight's horse-head hood,
  bishop's mitre, rook's tower hat, queen's coronet, king's crown).
  Statues are the same silhouettes in stone on a plinth, with the badge
  on the robe, so that it covers nobody in the rank behind.
- **UI feel:** parchment panels, ink text, a sandglass for the clock,
  numbered wooden discs for offers.

## Sourcing plan

Draw everything in the project with the Flagstone plugin's pixel-art
skill and synthesize every sound with its sound skill, so the
repository can stay free of third-party assets. The asset list is
about 20 pieces, which is small enough for that. Third-party packs
need the owner's yes; if the owner prefers one, only CC0 or CC-BY packs are
acceptable, credited in `CREDITS.md`, and a repository holding paid art
stays private. The scripts in `art-scripts/` are the source of the art:
change one, run it with `node art-scripts/<name>.mjs`, and commit the
picture it writes with it.

## Asset list

| Asset | Kind | Frames or tiles | Used by | Milestone |
|-------|------|-----------------|---------|-----------|
| `rank-and-file:green_tiles` | tileset | 27 tiles: 3 grass, lane, light square, dark square, rope, gate open, 2 bench planks (Chalk and Soot), stands plank, hedge, pond water, oak trunk, oak canopy (9, one picture), 2 stones (the Long Game's squares), starting-square mark, bunting post | The map | M6 |
| `rank-and-file:badges` | sprite | 12 frames (6 pieces x 2 sides), 16 x 16 each | Overlay, HUD, roster | M6 |
| `rank-and-file:statue_chalk` | sprite | 6 frames | Statues | M6 |
| `rank-and-file:statue_soot` | sprite | 6 frames | Statues | M6 |
| `rank-and-file:villager` | sprite | 4 facings x 2 walk frames plus idle | Players | M6 |
| `rank-and-file:umpire` | sprite | 5 frames (Hob, Ottoline, Pip, Marrow, Wenna) | Umpire figures | M6 |
| `rank-and-file:furniture` | sprite | 4 frames: signpost, noticeboard, lectern, Tally Stone | Placed figures | M6 |
| `rank-and-file:markers` | sprite | 32 frames: arrow head pointing east, discs 1-9, last-move corners, lit dot, call mark, ribbon, check ring, white flag, handshake, then the arrow head's 15 other ways, clockwise | Overlay and HUD | M6 |
| Parchment theme | UI theme | colours, one border image and the sandglass, drawn in `modules/board/theme.ts` and `sandglass.ts` | All panels, the chat and the HUD | M6 |

## Lighting, particles and weather

Lighting and weather are off: it is always a fair afternoon. Particles
are on from M6. An effect in a side's colour is two files, `<name>` for
Chalk and `<name>_soot` for Soot:

| Effect | Notes |
|--------|-------|
| `rank-and-file:offer_glow` | 6 particles a second, soft, in the side's trim colour, from the offer until the turn ends |
| `rank-and-file:capture_puff` | Burst of 14, pale for a Chalk piece taken and dark for a Soot piece, half a second |
| `rank-and-file:check_ring` | One soft red ring, 0.6 s |
| `rank-and-file:promotion_sparks` | Burst of 20 gold sparks rising for 1 s |
| `rank-and-file:mate_confetti` | 3 s of falling scraps over the board's squares, both colours |

A player whose system asks for reduced motion sees neither the glow nor the
confetti. The arrows and the result say the same. The other four files have
`essential: true`, so that player still sees a capture, a check and a promotion.

## Audio

Every sound is made in code by the scripts in `sound-scripts/`, with no
recordings. `sh sound-scripts/build.sh` makes them all again and writes
`content/sounds/*.ogg`; the JSON beside each file (level, reach and the
events it plays on) is kept by hand. The pitched sounds share the key of
the music, G major.

| Sound / music | Use | Map or event | Milestone |
|---------------|-----|--------------|-----------|
| `rank-and-file:knock` | A wooden knock | Move played | M6 |
| `rank-and-file:capture_thud` | A heavier knock and a scuff | Capture | M6 |
| `rank-and-file:tick` | A dry clock tick | Last 10 seconds, side to move only | M6 |
| `rank-and-file:bell_check` | One hand bell | Check | M6 |
| `rank-and-file:gavel` | Two raps | Match start, result | M6 |
| `rank-and-file:cheer` | A small crowd, 2 s | Checkmate, win on points | M6 |
| `rank-and-file:groan` | A small crowd groaning | Dither | M6 |
| `rank-and-file:chime_called` | Two rising notes | A right call, caller only | M6 |
| `rank-and-file:horn_promotion` | A short toy fanfare | Promotion | M6 |
| `rank-and-file:cough` | A pointed cough | Point of order | M6 |
| `rank-and-file:rope_creak` | Rope pulled taut | Gates close and open | M6 |
| `rank-and-file:long_bell` | A deep, far bell | Long Game move, whole map | M6 |
| `rank-and-file:green_afternoon` | Music: a slow folk tune, 90 s loop, fiddle and pipe timbres | The map | M6 |
| `rank-and-file:birdsong` | Ambient loop, 30 s | The map | M6 |

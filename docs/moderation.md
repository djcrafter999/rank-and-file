# Moderation

How to run the server is in `docs/operations.md`.

What the game does by itself, and what a moderator can do. A moderator
types a command in the chat box with a `/` in front, such as
`/board:unseat bea`. An admin can do everything a moderator can.

## What the game does by itself

| Trouble | What happens |
|---------|--------------|
| Someone refuses to move their piece | Any player of the side may offer any piece's move (R7), and the side votes |
| Someone floods the vote | 2 offers each and 9 in all a turn (R7). A back is one vote |
| Someone leaves, or their line drops | Their piece becomes a statue that the side still moves, at once or after the 10 seconds a dropped line is held (R27) |
| A whole side goes | It forfeits at the start of its turn (R28) |
| A side says nothing | The Umpire plays a move and gives a dither mark; the third loses the match (R12) |
| Someone walks onto a match | They are carried to the stands within a second (R5) |
| Someone shouts | Heckles are canned and 3 seconds apart (R31). Chat takes 5 lines in 5 seconds and 200 letters a line |

Nobody can hurt, block or remove another player, and there is no vote to
kick. That is the design. A bad move is not a reason to step in.

## What a moderator can do

Take the smallest step that stops the trouble.

| Command | Use it when | What it does |
|---------|-------------|--------------|
| `chat:mute <player> <minutes> [reason]` | The trouble is what they write | No chat on any channel for that long. They still play and vote. It lasts through a restart. `chat:unmute <player>` lifts it |
| `board:unseat <player>` | The trouble is how they play, such as flying the white flag to spoil a match | Their piece becomes a statue and they stand outside the rope. They get no seat in that match again, not by stepping in and not by logging in anew. The next match is open to them. They are told a moderator did it |
| `kick <player> [reason]` | They need to stop now | Disconnects them. They may log in again |
| `ban <account> [30m, 12h, 7d or perm] [reason]` | It goes on after the rest | Keeps the account out. `unban <account>` lifts it |

Every line of chat is in the server's log with its channel and speaker, so
an admin can look up what was said.

Unseating can end a match. If the player was the last of their side, the
side forfeits at its next turn. If one head fewer makes a majority of the
white flags, the side resigns.

## Making a moderator

An admin types `setrole <account> moderator`, and `setrole <account>
player` to take it back. The commands that set up boards (`board:set`,
`board:start` and the rest, in `docs/content.md`) are for admins only.

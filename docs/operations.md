# Running the game

For whoever looks after the server. The files are in `deploy/`; the
engine's own guide, `docs/deploy.md` in the Flagstone repository, explains
each part and has a table of troubles. A server with 2 cores and 1 GB of
memory carries 100 players (`docs/engine-notes.md`, Performance budget).

All commands are typed in the game's folder on the server. `$DC` stands
for `docker compose -f deploy/compose.yaml`: type `DC="docker compose -f
deploy/compose.yaml"` once.

## Start

1. Point the domain name at the server and open ports 80 and 443.
2. `cp deploy/.env.example deploy/.env`, and put the domain name in it.
3. `$DC up -d --build`. Caddy gets the certificate by itself.
4. `$DC ps` shows `caddy`, `game` (healthy) and `backup`.
5. Register in the game, then make that account an admin:
   `$DC exec game npx flagstone admin setrole <account> admin`.

The world is called Rank & File (`name` in `flagstone.config.ts`). Logs:
`$DC logs -f game`.

## Stop, restart and update

`$DC stop` stops everything, `$DC up -d` starts it again, and after a `git
pull`, `$DC up -d --build` runs the new version. **Back up before an update
that brings a new engine version** (see Backup): the server may change the
database when it starts, and the version before then refuses it. 1.5.0 does. **Never use `down -v`: it
deletes the database.**

A stop saves first and takes a few seconds. Then:

- **Matches in progress end** with no result, and their boards are
  Gathering again.
- **The Long Game goes on** from the same position with the same offers,
  backs and time left (R38). The clock stands still while the server is down.
- Accounts, honours, villages and board records are kept (R35, R37).
- **Players come back by themselves,** with the character they played. Their
  page says "The server is restarting" until then. After an update it loads
  again first, and they choose their character.

So say it a few minutes ahead (`$DC exec game npx flagstone admin
chat:announce "The server restarts at nine"`),
and pick a moment when no big match is on. After a crash the server starts again by itself,
players' pages reconnect, and at most 10 seconds are lost.

## Backup

The database is one file, `data/rank-and-file.db` in the `game_data`
volume. It holds the accounts, honours, board records and the Long Game.
The `backup` service copies it when it starts and every 24 hours, while
the game runs, and keeps 14 days.

- One now, such as before an update:
  `$DC exec backup npx flagstone db backup`
- The list: `$DC exec backup ls data/backups`
- **Off the server, every week or so:** `$DC cp backup:/game/data/backups
  ./backups`, then copy that folder elsewhere. A backup on the same disk
  is lost with the disk. It holds account names and password hashes, so
  keep it private.

## Restore

Everything after the backup is lost, so take a copy of the present first.

```sh
$DC exec backup npx flagstone db backup
$DC stop game
$DC run --rm --no-deps backup sh -c 'cd data &&
  cp backups/<the backup>.db restore.db &&
  rm -f rank-and-file.db-wal rank-and-file.db-shm &&
  mv restore.db rank-and-file.db'
$DC start game
```

Don't leave out two parts. `--no-deps` keeps the game from being started
again in the middle. The `-wal` and `-shm` files are the newest writes of
the old database: after a crash they are still there, and would be played
back over the restored one. The copy comes first, so a mistyped name stops
the command before it deletes anything.

A backup that is only off the server goes into the volume first:
`$DC cp backups/<the backup>.db backup:/game/data/backups/`. Don't use `cp`
straight onto `rank-and-file.db`: the file then belongs to root, and the
game can't write to it and doesn't start.

Then log in and look: a signpost's record, your honours (H) and the Long
Game's position.

## Moderation

`docs/moderation.md` has what to do about each kind of trouble. From the
server, any command goes through `$DC exec game npx flagstone admin`, such
as `... admin kick bea "until tomorrow"`. `... admin help` lists them all.

## Without Docker

The units in `deploy/` run the game with systemd from
`/srv/rank-and-file`, as the user `flagstone`; the engine's guide has the
installation. `systemctl start|stop|restart rank-and-file` runs it,
`journalctl -u rank-and-file -f` shows the logs, and
`rank-and-file-backup.timer` makes the daily backup in `data/backups/`.
Restore with the same steps: stop the service, run the same `cp`, `rm` and
`mv` in `data/` as the user `flagstone`, start it.

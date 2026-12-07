# Lag audit, 2026-12-06

What can still cost the DayZ server frame time now that dupe detection is gone (v0.1.80). Three code audits
(bridge script, DRP_Admin server scripts, the app's own polling on the server box), the diagnostics bundle of
2026-12-05 (health history, RPT tail, tool log, audit log, settings) and five controlled runs on the test server.

## What the diagnostics show

- **One real stall.** Server FPS sat at 20 to 24 for five minutes (20:25 to 20:30 local) with two players on and
  the box at 13 % CPU. From 20:27 on, the RPT carries slow-frame dumps naming AI player bodies (SurvivorM_Elias and
  a dozen other survivor names, "Simulate networked players", "Start Weapon command", "[DRPAI] hand event sent").
  DRP_AI squads S2 to S15 with up to 5 men each were in combat against an admin in god mode ("not scored: a player
  who cannot be hurt"). The CE errors "Can't kill player with id -1" are those AI bodies too. The slow-frame dumps
  continue at 10 to 200 per minute for the next half hour. The admin tool is not in that picture; DRP_AI is.
- **Constant log spam.** 250 to 450 RPT lines a minute while idle: "Unknown object class 'pond'" (and 'building'
  for airfield and tunnel models) at 200 to 400 a minute, plus a DRP_AI learning dump of ~1500 lines in one second
  and its perf lines every 11 s. Every one of those is a synchronous file write on the server's main thread, and
  the "Unknown object class" line means the engine instantiated a map object that has no config class.
- **Launch flags.** Production runs `-dologs -adminlog -netlog -freezecheck`. `-netlog` writes network traffic
  logs and `-freezecheck` writes a dump on every slow frame (that is where the dumps above come from), so both add
  disk writes exactly when the server is already struggling. `-adminlog` is needed (kill feed, death log).
- **Hardware.** Xeon E3-1230 v6, 4 cores / 8 threads, 32 GB, one disk, with the server, the app, Discord bot,
  DRP_AI and backups all on it.

## Test-server runs (through the app, 3 minutes after the ready stage)

| run | bridge | pond warnings after ready |
|---|---|---|
| sweep every 1.5 s then every 6 s (v9 as shipped) | yes | 50 to 170 per 10 s, sustained |
| fast startup sweep skipped, 6 s sweep kept | yes | 11 to 137 per 10 s, sustained |
| no bridge in init.c | no | 10 in three minutes (all map loading) |
| sweep removed entirely | yes | not measured: the server was stopped 2 s after start (see below) |

So the bridge's world sweep is what keeps the engine instantiating map objects after loading: one
`GetObjectsAtPosition` call with a 2880 m radius (a quarter of a 15360 m map, three quarters overlap) every six
seconds for the life of the server, only to find vehicles and base flags. The last confirming run is still owed.

## Ranked list

1. **Bridge world sweep** (bridge.c ScanCell): shrink the cells to ~720 m radius and scan one per tick after the
   first full sweep, or stop sweeping after the first pass and register vehicles from the driver seat / on demand.
   In the DRP_Admin PBO form, hook CarScript and TerritoryFlag creation instead and drop the call entirely.
2. **DRP_AI player-body soldiers** are the only measured stall. Each is a full player simulation; squads of five
   against a god-mode admin ran for half an hour. Fewer bodies per squad, despawn when no player is near, and cut
   the per-hand-event logging. Not this tool's code.
3. **Launch flags**: drop `-netlog` and `-freezecheck` on production. Keep `-adminlog`; `-dologs` is what feeds
   the RPT view and the server-error alerts, so keep it unless the RPT volume itself becomes the problem.
4. **Gear snapshots** (bridge.c Snapshot): the gear signature includes quantity and health, so a running battery,
   radio or flashlight changes it every 3 s and rebuilds the full JSON (quadratic string concatenation, one file
   append) for that player every round. Quantise quantity, drop health, and add a 60 s minimum per player.
5. **All inventory walks on one frame** every 3 s: round-robin a quarter of the players per tick instead.
6. **DRP_Admin server scripts**: anticheat state (up to 3000 flags, ~1 MB JSON) saved synchronously every 30 s while
   dirty and on every dismiss; tickets tick opens one file per online player every 20 s; six config files re-parsed
   every 30 s; `ac_cmd.jsonl` / `editor_cmd.jsonl` read whole every 10 s and never rotated; editor sets spawn every
   object in one frame with path-graph updates. Fixes: per-player flag index and slower saves, one aggregated
   notices file, change-stamp gating, rotate the command files, batch spawns.
7. **The app on the same box**: full directory scans of the profiles folder every 10 s (players.js) and every 2 s
   when a Discord live-log channel is on (discord.js), every 1.5 s during start (server.js newestRpt); a PowerShell
   process every 5 s for health and WMI every 60 s while untracked; four separate RCon player queries per 20 s;
   JSON stores rewritten on every ingest; backups (robocopy + tar, uncapped) while the server runs. Fixes: cache the
   newest-file lookups, one shared RCon players cache, longer save debounces, backups outside play hours or at low
   priority.
8. **Small leaks over days**: bridge s_Sig / s_Dead / s_Corpses never pruned; DRP_Admin position trails per Steam id
   never dropped. Harmless for a week, worth a prune on disconnect.

## Oddities seen while testing (not lag, but worth knowing)

- The app ran "Update run started" at 05:37 UTC and stopped the test server although auto-update was off in the
  settings; the run then failed with "Server update did not report success" even though steamcmd said the app was
  already up to date.
- The test server was stopped by a plain "Stopping server (pid): asking it to save and shut down" with no logged
  reason three times (43 s, 8 s and 2 s after a start). If that was a click in the app window, fine; if not, the
  stop path needs a logged reason.
- The remembered Steam password could not be decrypted on this machine (safeStorage), so the app asked for the
  Steam login again.

## Done since (bridge v11, DRP_Admin server mod only)

- The bridge lives only in the DRP_Admin server PBO (`@DayZAdminTools`, `-serverMod`); the init.c form is gone and an
  old copy is stripped at the next start. The death log turns the mod on by itself unless the bridge switch is off.
- No world sweep: every `CarScript`, `BoatScript` and `TerritoryFlag` registers with the bridge in `EEInit` (storage load, CE,
  admin spawns). Items 1 and 8 of the list above are closed.
- No periodic gear walks: the snapshot is written in `PlayerBase.EEKilled` (the corpse snapshot a refund uses) and
  when a living player disconnects. Items 4 and 5 are closed.
- Cadence: the app stamps `watch.txt` every 1.5 s while a live map is open (app or portal); the bridge writes
  positions every 1.5 s and vehicles every 3 s only while that stamp is fresh (20 s), else both once a minute.
  Commands are still picked up within 1.5 s. Steady state with nobody watching: two file checks per 1.5 s, two small
  writes per minute. Health and the movement watch read without waking the fast cadence.
- Still open: 2 (DRP_AI), 3 (launch flags: the user's own setting), 6 (DRP_Admin scripts), 7 (the app's own polling).

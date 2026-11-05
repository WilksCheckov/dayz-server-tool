# Anticheat migration: Admin Tool → DRP_Admin

Goal: the detection moves into the game (DRP_Admin, server side), where every hit, shot, position, teleport and
inventory change is known exactly and at once. The Admin Tool stays the archive and the outside world: history,
Discord, Steam checks, BattlEye, the website. Today the app guesses from ADM log lines and 1.5 s position snapshots,
and has to hold and match flags against DRP_Admin teleport events; in game none of that guessing is needed.

Nothing in the app punishes automatically today (flags, score, watchlist, alerts only). The migration keeps that as
the default; automatic actions are an opt-in at the end.

## Where each feature goes

| # | Feature (today) | Today's source | Goes to | Why |
|---|---|---|---|---|
| 1 | Headshot rate | ADM hit lines | **DRP_Admin** | EEHitBy has the zone, weapon, distance exactly |
| 2 | Long-range headshot | ADM hit lines | **DRP_Admin** | same |
| 3 | Multi-target burst | ADM hit lines | **DRP_Admin** | same; timing is exact in game |
| 4 | Kill burst | ADM kill lines | **DRP_Admin** | EEKilled |
| 5 | Extreme-range kill | ADM kill lines | **DRP_Admin** | EEKilled |
| 6 | Fight-only movement fallback | ADM `pos=` | dropped | replaced by 10 |
| 7 | Rapid relogs | ADM connect | **DRP_Admin** | connect/disconnect events in mission |
| 8 | Combat logging | ADM disconnect + last hit | **DRP_Admin** | knows the last hit and the logout timer |
| 9 | BattlEye kick | RPT / console | stays in app | BattlEye is outside the script |
| 10 | Speed hack, impossible movement, teleport without admin action | bridge players.txt every 1.5 s, 20 s hold | **DRP_Admin** | exact positions every second; DRP_Admin knows its own teleports, so no hold and no matching |
| 11 | Lag switch | movement + RCon ping | **DRP_Admin** | `PlayerIdentity.GetPingAct/Avg/Max` exist in script |
| 12 | High ping | RCon | **DRP_Admin** | same |
| 13 | Ping spikes | RCon | **DRP_Admin** | same |
| 14 | Anti-dupe hidden item ID (dzat_anticheat.pbo) | own server PBO | **DRP_Admin** | one mod instead of two; needs one persistence wipe |
| 15 | Engine persistent-ID dupe check | bridge.c | **DRP_Admin** | already game code, moves as is |
| 16 | Melee reach, beyond weapon range, admin effects | DRP_Admin | DRP_Admin (already) | becomes part of the new flag core |
| 17 | Steam bans (VAC, game, trade) | Steam Web API | stays in app | the API key stays off the game server |
| 18 | Alt-account score | Steam API + IP/GUID | stays in app | same; the score is sent to the game for display |
| 19 | Watchlist | app + DRP_Admin reads the file | shared | the game adds to it automatically; the app keeps the file |
| – | Flag weights, score, alert threshold | combat.js | **DRP_Admin** | the score must exist where flags are made |
| – | Suspicious-activity history, charts, Discord alerts | app | stays in app | fed by events.jsonl as today |

## Must have

1. **One flag core in DRP_Admin.** Every check calls one `Flag(player, reason, detail, weight)`. It keeps:
   - per-player flag counts by reason, the last flags (ring of 50) and a score with today's formula (weight × min(count, 5) per reason in a time window);
   - the same once-per-minute-per-reason throttle the hit checks use now;
   - the weights from today's `FLAG_WEIGHT` as defaults, so scores mean the same thing.
2. **Settings file** `$profile:DRP_Admin/anticheat.json` with every threshold the app has today (headshotRate 0.55 after 25 hits, longHeadshotM 400, burst 4 hits / 2 victims / 1.5 s, killBurst 3 in 10 s, extremeKillM 900, footMps 9, vehicleMps 55, teleportM 100 / 400, relogs 4 in 10 min, combatLogSec 20, highPingMs 300, spikeMs 500 x3 in 10 min), each check on/off, registered in the Mod config window with descriptions.
3. **Movement check in game** (replaces netwatch movement):
   - every second, each player's position against the last;
   - on foot faster than footMps on 2 samples in a row → "impossible movement"; one jump of teleportM or more → "teleport without admin action";
   - in a vehicle the vehicle limits; passengers judged by the vehicle;
   - skipped: dead, unconscious, admin effects (god, freecam, invisible, frozen), the first seconds after spawn, respawn, any DRP_Admin teleport (exempt at the moment it happens, not by a 30 s match), being carried or dragged, falling (vertical speed);
   - a 30 s position trail (one point a second) is attached to each movement flag as evidence.
4. **Combat checks in game** from `EEHitBy` and `EEKilled`: features 1–5 with the same rules, plus the three that already exist (melee reach, beyond weapon range, admin effects).
5. **Session checks in game:** rapid relogs and combat logging (last player hit within combatLogSec before the logout timer started).
6. **Ping checks in game:** high ping (median over 2 minutes), ping spikes, and lag switch (impossible movement within 30 s of a spike).
7. **Dupe checks in game:** the hidden item ID from dzat_dupe.c and the engine-ID check from bridge.c moved into DRP_Admin, with the same 600 s report throttle; `dupes.log` lines replaced by `flag` / `dupe` events. Needs one persistence wipe (OnStoreSave changes); until then the old PBO keeps running.
8. **Same event format for the app.** Flags keep going to `events.jsonl` as `{"ev":"flag",...}` with the weight and the score added, so the app's history, watchlist, alerts and Discord keep working unchanged. `mod_start` lists the checks that are on (`"ac":["move","combat","session","ping","dupe"]`), and the app switches off its own copy of each listed check, so nothing is flagged twice.
9. **In-game Anticheat window** (permission `admin.anticheat`):
   - live feed of flags (player, reason, detail, time, score), newest first;
   - per-player: flag history, score, the movement trail drawn on the map, Steam/alt score from the app;
   - buttons: spectate, teleport to, open player info, add to watchlist, clear flags;
   - a notice to online admins when a player crosses the alert score (today's 3) and when a watched player gets a new flag.
10. **Watchlist auto-add in game** at alertScore (medium) and 2× alertScore (high), never overwriting a staff entry — today's `watchlist.autoFromFlags` rule, written to the same watchlist.json.

## Nice to have

- **Line of sight on hits:** a raycast from the shooter's eyes to the victim on each firearm hit; a hit through solid geometry flags "shot through wall". (Raycasts ignore the object passed as `with`; see the raycast notes.)
- **Rate of fire:** shots per second against the weapon's `reloadTime` per fire mode; faster flags "rate of fire".
- **No-reload / ammo cheat:** shots fired from a magazine against its count, skipped when the admin unlimited ammo is on.
- **Under the map / inside objects:** a position under the terrain or inside a building's geometry for several seconds.
- **Vehicle checks:** a vehicle above its top speed, or high above the ground with no ramp.
- **Aim snap:** large aim changes in one frame right before a headshot (needs the aim angles DRPA_Look reads; noisy, needs testing on real players).
- **Wallhack suspicion:** time spent aiming at players who are behind cover; a weak signal only, low weight.
- **Raid checks:** base damage per minute far above what the player's tools could do.
- **Opt-in automatic actions** per score level: notice only (default), freeze and notify admins, kick, temporary ban. Off by default, every action logged.
- **Evidence pack:** on a flag, save the last 30 s of position, shots, hits and inventory changes to `$profile:DRP_Admin/evidence/` for the app to show.
- **Steam and alt score in game:** the app writes the scores to a file the game reads, so the Anticheat window shows them without the app UI.

## Phases

| Phase | Work | Result | Depends on |
|---|---|---|---|
| A | Flag core, anticheat.json, Mod config entries, event format with weight and score, existing 3 hit checks moved onto it | same flags as today, but scored in game | – |
| B | Movement check in game, `ac` capability list in `mod_start`, app switches off netwatch movement when listed | movement flags without the 20 s hold | A |
| C | Combat checks 1–5 in game, app switches off its ADM-based checks when listed | combat flags from exact hits | A |
| D | Session and ping checks in game | relog, combat log, ping, lag switch in game | A, B |
| E | Anticheat window, admin notices, watchlist auto-add in game | admins see and act on flags in game | A |
| F | Dupe checks into DRP_Admin, one persistence wipe, retire dzat_anticheat.pbo | one mod | A, a planned wipe |
| G | Nice-to-have detections, one at a time, each behind its own setting | – | A |
| H | Opt-in automatic actions | – | A–E running on real players for a while |

Each phase ships on its own; the app keeps doing whatever the game does not yet list in `ac`.

**Progress.** Phase A built 2026-11-05 (mod 8a0ee8c): `DRPA_Anticheat.Flag` core, `anticheat.json` (enabled, alertScore, scoreHours 24, repeatSec 60, the three hit checks' limits, weights), flag events carry `weight` and `score`, the app uses the game's weight (`combat.weightOf`) and keeps `gameScore`. Compiles and loads on the test server; no flag seen in game yet (needs a second player).

## App side changes

- `drpadmin.ingest`: read the weight and score from flag events instead of assuming weight 1; read the `ac` list from `mod_start`.
- `combat.js` and `netwatch.js`: each check skips players while the game reports that check (per check, not all at once).
- Keep: BattlEye kicks, Steam bans, alt score, history, charts, Discord, website, watchlist file.
- Tests: the existing combat, netwatch, drpadmin and watchlist tests stay; new ones for "switched off when the game reports it".

## Testing

Every check needs a second player, as most admin features do (see the untested-areas notes). DDT_TestChar can stand in
for movement and hit checks on the test server. Each check is tested for: trips when it should, does not trip on an
admin teleport, respawn, vehicle, fall, or admin effects, and appears in the app's history and Discord exactly once.

**Progress 2026-11-05 (mod da0d627, app 24e9799).** Phases B–F built at once after the research in `reports/DayZ anticheat detection methods.md`: modular checks with buffers, exemption bus, flag store with dismiss / clear / exempt (in game and in the app), movement, combat (line of sight, rate of fire, hits without shots), session, ping, dupe (hidden item id on fresh storage only, engine-id registry), forbidden items, ESP bait (wandering invisible decoys, bait stashes), Anticheat window. The app skips each check the game lists in `ac`. Not yet seen in game.

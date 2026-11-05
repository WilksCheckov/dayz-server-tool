# Flag, review, then punish: anticheat for DRP_Admin

CFTools does not catch DayZ cheaters with clever in-game heuristics. It catches them with identity facts and with an opaque cloud risk model. At join it validates Steam and BattlEye identity, syncs global bans and checks for VPNs. A machine-learned "Player Risk" label is computed from connection history and gameplay statistics, and that label is shown to humans. The only gameplay checks in its GameLabs mod are a 2D speed check and a client-side "magic bullet" check. Both are off by default and both carry the warning "do not ban on this alone". Every mature system studied converges on the same three ideas. The first is **cheap deterministic server checks** for physically impossible events: reach, range, line of sight, teleport, rate of fire. The second is **slow statistical signals** that only send a player to a human, as VACnet, FairFight and AimDetect do. The third is a **two-level accumulator with decay** (buffer, then violation level) that soaks up lag before anything escalates. For DRP_Admin this means the existing flag core (weight × min(count, 5) over 24 h) is the right spine. It needs four things added: a per-check buffer in front of it, a split into "deterministic" and "statistical" certainty classes that decides what may ever be automated, a persisted dismiss/clear log so admins can undo false flags, and an exemption bus that every legitimate teleport or effect in every DRP mod writes to. On dupes, the key finding is structural. **A side file keyed by the engine persistent ID can detect nothing that the engine ID cannot already detect on its own**, because the lookup key is the thing being tested. Only a field written into the item's own save stream is guaranteed to be cloned along with a rolled-back item. The recommended path is therefore to ship the engine-ID registry now (no wipe), run the experiment that shows whether rollback copies share engine IDs, and add a self-describing stream field at the next planned wipe.

## CFTools flags risk in the cloud and kicks only on identity facts

CFTools publishes very little about how it detects cheating, and says it withholds details "due to security concerns" ([CFTools Help: Security](https://cftools.com/help/platform/security)). What it does describe falls into three layers.

The first layer is **join-time identity verification**: Steam profile and account validation, a "BattlEye extended ban check", BattlEye GUID validation, and global bans synced from linked games. A failure kicks the player with a coded "CFCloud:" reason. This layer fails closed: if BattlEye, Steam or EAC cannot confirm a player, the player is kicked ([CFTools Help: Security](https://cftools.com/help/platform/security)).

The second layer is **Radar Player Risk**. It is "a statistical analysis for each unique game title", run "live during each game session start". Its inputs are previous activity, current connection information and gameplay statistics, processed by "Radar specific machine learning models" ([CFTools Help: Player Risk](https://cftools.com/help/platform/player-risk)). It deliberately "operates on a false negative baseline" and prefers a lower risk category unless definite risk factors exist. It names "prolonged anonymization" and "unusual gameplay statistics" as example factors. The one automatic consequence is a kick for players Radar classes as "highly dangerous", and it applies regardless of the server's own settings ([CFTools Help: Security](https://cftools.com/help/platform/security)).

The third layer is **ban lists**: identity-level or IP-range bans, shareable by code, with automated banning through Triggers and chat/name filters on a primary list ([CFTools Help: Ban List Basics](https://cftools.com/help/platform/ban-list)). VPN Protection exists on paid plans, but no current CFTools page explains how it works.

The GameLabs mod is the sensor feeding all of this. It POSTs connect, disconnect, death, damage, chat, item-interaction and placement events to `/v1/...` routes. It keeps per-player counters: shots fired and hit, headshot kills, longest kill, damage dealt and taken, and distance travelled ([GameLabs source: API definitions](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/API/definitions.c); [classes.c](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/classes.c)). Two details are worth copying as technique. Shots fired are counted per pellet, by reading `CfgAmmo <ammo> projectilesCount` in the server-side `Weapon_Base.EEFired` ([WeaponBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!WeaponBase.c)). Item and kill events come from cheap central taps on `PluginAdminLog` and `AnalyticsManagerServer.OnEntityKilled` ([PluginAdminLog hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PluginAdminLog.c)).

The only in-mod detections are modest. The **speed check** samples every 2.5 s and measures XZ distance over time against **8 m/s on foot and 100 m/s in a vehicle**. A hit only increments a counter and logs "THIS MAY BE A FALSE POSITIVE; DO NOT BLANKET BAN". Admin teleports reset the reference position so they do not trigger it ([PlayerBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PlayerBase.c); [configuration.c](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/configuration.c)). The **magic-bullet check** runs on the client. It tracks bullets near the muzzle and flags trajectory deviation of **10% or more** from straight-line extrapolation. It can delete the bullet and RPC the server, which logs "DO NOT ISSUE A BAN SOLELY BASED ON THIS MESSAGE" ([rpc.c](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/5_Mission/rpc.c)). The same file keeps a commented-out client hit-cache cross-check, marked as one that "doesnt work in a real environment".

A client-side check is trivially defeated by a cheat client, so neither of these heuristics is a model for DRP_Admin. The lessons are the event taps, the pellet-aware counters and the reset-on-teleport rule. The GameLabs source is public on GitHub but "All rights reserved" ([LICENSE.md](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/LICENSE.md)), so it can be studied for ideas but not copied. What CFTools does for alt accounts is undocumented. The available signals (Steam64, CFTools ID, BattlEye GUID, IP) suggest linking by IP and identity, and the Admin Tool already does that with its alt score.

## DayZ mods detect through server state, with exemptions doing most of the work

No widely used, open-source, general-purpose server-side DayZ anticheat exists. The most detailed published design is **SACW (Saga Anti Cheat Workstation)**, which is closed source. Its feature list covers:

- **Movement:** speed with tolerance, impossible position jumps, fly "with ground detection, ladders, buildings and climbing as exceptions", and freecam detected as standing still while the camera rotates at extreme speed.
- **Combat:** aim-angle analysis, headshot ratio, kill rate, burst-pattern no-recoil, kills without line of sight, snap-aim, kill distance, and silent aim from "suspiciously uniform hit distribution".
- **ESP honeypots:** buried bait items and buried bait crates, plus an invisible admin watching whether a suspect's aim follows him through walls.
- **Scoring and alerts:** a "Heat score" where "every anomaly adds heat points that decay over time", **multi-confirmation** before alerting, and a per-minute webhook limit.
- **Account checks:** VAC and game-ban checks run through "a small separate check service so your API keys never end up in the mod package".

Source: [SACW Workshop page](https://steamcommunity.com/sharedfiles/filedetails/?id=3814499335).

SACW's predecessor shows where these designs break. Spawn-select mods produce "teleport/jump" warnings on respawn, a player reported teleport flags while driving a car, and admin teleports spammed Discord unless the admin was whitelisted ([Saga Anti Cheat](https://steamcommunity.com/sharedfiles/filedetails/?id=3573323416)). These failures are about **exemptions, not detection**, and they map one-to-one onto the exemption bus recommended below.

The only DayZ detection logic readable at code level comes from Zenarchist. ZenAntiCombatLogout shows how to use client data safely. It always takes the shooter from `sender.GetPlayer()`, never from the payload. It rejects self-targeting, throttles raycasts per UID at 250 ms, and rejects a client aim line whose start is more than **3.5 m** from the server's own Neck-bone position. It tells a player who pressed Exit apart from one who actually left, using the two `ClientDisconnectedEventTypeID` events. It also flags "potential alt-account PVP" when a player with more than 500 playtime attacks within about 5 minutes of login ([ZenAntiCombatLogout](https://github.com/ZenarchistCode/ZenAntiCombatLogout)). ZenLootCyclingDetection hooks `OnItemLocationChanged`. It counts Central Economy items dropped within **10 s** of first touch, resets the count after **30 min**, and warns at **10**. It never kicks ([ZenLootCyclingDetection](https://github.com/ZenarchistCode/ZenLootCyclingDetection)).

The rest of the field is admin tooling (LBmaster, VPP, COT) whose anti-cheat value is permission checks on admin RPCs, plus evidence services such as Sentinel Enforcer. Sentinel says plainly that "your staff decides what the evidence supports" ([dayz.fyi](https://dayz.fyi/)). Two history lessons matter. Jacob_Mango's Community-Anti-Cheat broke hit registration so that guns "shoot blanks" ([Community-Anti-Cheat](https://steamcommunity.com/sharedfiles/filedetails/?id=2723473426)), which shows a check that blocks hits can do more harm than the cheat. LBmaster's own page warns that "Cheats are still able to see you!" when an admin is invisible ([LBmaster](https://lbmaster.de/product.php?id=41)). Memory-reading ESP sees every networked entity, so a honeypot must be networked to work, and if it is networked, honest clients receive it too.

Two engine-level claims did not hold up. BattlEye `scripts.txt` filters are an Arma (SQF) feature, and no BI or BattlEye documentation shows DayZ SA supports them ([Supercraft wiki](https://supercraft.host/wiki/dayz/battleye_script_restriction_fix/) claims it does, unverified). The semantics of `serverDZ.cfg speedhackDetection` could not be confirmed either. Neither should be relied on.

## Mature anticheats separate "impossible" from "unlikely"

Minecraft's server-side anticheats share a skeleton that ports directly to Enforce. **GrimAC** gives each check a `violations` counter. A flag adds 1, a clean pass subtracts a per-check `decay` (floored at 0), and `setbackvl` is configured separately from alerting, where -1 means "never set back". Flags carry a lazily built verbose evidence payload ([GrimAC Check.java](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/java/ac/grim/grimac/checks/Check.java)). For continuous signals it uses an "advantage" pool: offset tolerance `0.001`, immediate setback above `0.1`, `max-advantage 1`, `max-ceiling 4`, and multiplicative decay `0.999` ([GrimAC en.yml](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/resources/config/en.yml)). That is a budget that cannot bank unlimited allowance, which is exactly what a DayZ speed check needs.

**Vulcan** puts a **buffer** in front of the VL with three settings: `max` (how many failures before VL rises), `multiple` (what fraction of the buffer survives an alert, so repeat offenders re-flag faster) and `decay` per pass. Speed A uses buffer 5/0.35/0.125 with max-vl 12. Reach A allows 3.03 against a vanilla 3.0, i.e. **1% tolerance**. Checks are skipped below `minimum-tps` or above `maximum-ping`, and all VLs reset every 8 minutes ([Vulcan config gist](https://gist.github.com/freppp/6f669d666835011f3661025c2d9533e2)). Vulcan's own config advises against banning on autoclicker checks, because certainty is impossible for them.

**NoCheatPlus** expresses punishment as a ladder keyed by VL, such as `cancel vl>20`, `log vl>30`, then kick and ban. Its rule is to "always make sure to cancel first before you kick" ([NCP-Fork actions docs](https://quickfire-corp.gitbook.io/ncpf/guides/getting-started/configuration/checks/general/actions)).

**Rust's** built-in antihack uses a single score. Each detection adds a penalty, such as `speedhack_penalty` 50, and crossing `maxviolation` 100 applies the enforcement level ([Valve Dev Wiki](https://developer.valvesoftware.com/wiki/Rust_Dedicated_Server)). `admincheat 1` exempts admins. Melee and projectile protection are layered: distance, then line of sight, then trajectory, then **tickhistory** rewind of the target ([Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)). Its known flyhack false positives come from crashing or dismounting vehicles at speed ([uMod forum](https://umod.org/community/rust/14296-lots-of-flyhack-violations-on-my-server)). The `terrain_check_geometry` inside-rock killer is off by default because it misfires in monuments. Sources disagree on Rust's exact defaults, such as whether enforcement level 2 (ban) still exists, so treat those numbers as illustrative.

**BattlEye filters** from the Arma era add two useful conventions. A single digit per rule encodes the action (1–3 log, 4–7 kick plus log). Every kick cites `#N`, the matching rule's index, as an evidence pointer ([EpochMod BE filters guide](https://epochmod.com/forum/topic/29736-all-you-need-to-know-about-be-filters-but-were-too-lazy-to-google/)). Their economy model is to whitelist legitimate creation paths and log the rest, and it carried a known cost: default filters flagged legitimate mods until admins iterated on exceptions ([WASP BattlEye taxonomy](https://github.com/rayswaynl/a2waspwarfare/wiki/BattlEye-Filter-Setup-And-OA-Taxonomy)).

The statistical systems show why aim detection must stay a review signal. **VACnet** scores single shots: weapon, outcome, distance, and pitch/yaw deltas from **0.5 s before to 0.25 s after** each shot, over sequences of 140 shots. It never bans on its own. It submits cases to human Overwatch jurors, whose ~99.8%-confidence verdicts retrain the model. VACnet-submitted cases convicted at **80–95%** against **15–30%** for player reports ([Edgegap deep dive](https://edgegap.com/blog/anti-cheat-deep-dive-counter-strike-global-offensive)). **FairFight** "takes action when both approaches correlate": a population-outlier statistic and a server-side event check ([i3D FairFight](https://www.i3d.net/anti-cheat-software)). **AimDetect** found that aimbots look like *excellent players* on headline statistics such as headshot rate and K/D. Separating them needs behaviour features: first-hit headshot index, time-to-kill from first sight, hits while moving, and kills behind obstacles. Kills behind obstacles are a *negative* cheat signal: 45% of excellent players have one, against 14.9% of aimbots. With a minimum of 10 kills and 5 deaths it reached a **0.7% false-positive rate** ([AimDetect, DSN 2017](https://www.eecis.udel.edu/~hnw/paper/dsn17a.pdf)). Newer work agrees that temporal aim sequences, not single numbers, are what keep false accusations down ([XGuardian, USENIX Sec 2026](https://www.usenix.org/conference/usenixsecurity26/presentation/zhang-jiayi); [arXiv 2607.04336](https://arxiv.org/pdf/2607.04336)).

This has a direct consequence for DRP_Admin. Today's headshotRate 0.55 rule will catch good players as readily as aimbots. It belongs in the review class, and it should never count toward an automated action.

## Dupes come from two stores disagreeing, so IDs must travel inside the save

Every documented DayZ dupe class reduces to two authoritative copies existing at once. In one kind, the character (players.db) and world (storage) saves are written at different moments, so a crash, restart or logout-window disconnect restores an older character while the world keeps the newer copy ([BI Tracker T102377](https://feedback.bistudio.com/T102377)). The other kind is a hands/inventory desync, which a dupe-seller guide names as the current-era method ([zsoftware guide](https://zsoftware-guide.gitbook.io/guide/frequently-asked-questions/dayz-how-does-dupe-work), low reliability). CF's measured disconnect order shows the window: `OnClientDisconnectedEvent` → logout countdown → `PlayerDisconnected` → `PlayerBase.OnStoreSave` → each item's `OnStoreSave` ([CF_ModStorageModule.c](https://github.com/Arkensor/DayZ-CommunityFramework/blob/production/JM/CF/Scripts/4_World/CommunityFramework/ModStorage/CF_ModStorageModule.c)). Bohemia shipped mitigations in 1.25 and 1.26.1 and a named dupe fix in 1.27 Patch 3, with no details ([MP1st](https://mp1st.com/title-updates-and-patches/dayz-update-1-77-stable-1-27-patch-3-fixes-duplication-exploit)). Nothing public describes the 1.28–1.30 state.

The ID question follows from the mechanism. A rollback dupe restores *saved bytes*, so any field written in `OnStoreSave` is cloned with the item. Two live entities with the same script ID is then exactly the dupe signal, and this project's `dzat_dupe.c` exploits it. It tracked 22,735 items on the real server with no errors (project note `dayz-anti-dupe-mod.md`). The engine's `GetPersistentID` is documented only as "stays the same even after server restart" ([entityai.c](https://github.com/BohemiaInteractive/DayZ-Script-Diff/blob/master/scripts/3_game/entities/entityai.c)). CF's comment that "a new entity won't take the ID of an old entity if it is in circulation" ([CF_ModStorageObject.c](https://github.com/Arkensor/DayZ-CommunityFramework/blob/production/JM/CF/Scripts/4_World/CommunityFramework/ModStorage/CF_ModStorageObject.c)) hints that the engine may *reassign* an ID on conflict. If it does, a rollback copy gets a fresh engine ID and engine-ID checks go blind. No source settles this.

That is why the side-file option is weaker than it looks. A side file maps engine ID to our UID. If the two dupe copies share an engine ID, the side file hands both the same UID, but the engine ID alone already proved the dupe. If the copy got a new engine ID, the side file finds no entry and treats it as a brand-new item. In both cases the side file adds **provenance** (first-seen time, origin, holder history), not detection power. Desync dupes and split-stack or hologram races create fresh entities that get fresh IDs under *any* scheme, so only economy accounting catches those.

Adding a raw field to the stream has a known cost. One extra `ctx.Write` produced 21,776 "Scripted variables corrupted" warnings on old saves and needs a wipe to enable *and* to remove (project note; the version-gating pattern is in [itembase.c](https://github.com/BohemiaInteractive/DayZ-Script-Diff/blob/master/scripts/4_world/entities/itembase.c)). CF ModStorage solves removal by writing length-prefixed per-mod blocks and preserving unloaded mods' blocks ([CF ModStorage docs](https://github.com/Arkensor/DayZ-CommunityFramework/blob/production/docs/ModStorage/index.md)), but DRP is CF-free by design. Expansion's `ExpansionGlobalID` is a cleaner generator than random hex: a server-issued 128-bit counter pushed past every loaded ID before the mission starts ([ExpansionGlobalID.c](https://github.com/salutesh/DayZ-Expansion-Scripts/blob/experimental/DayZExpansion/Core/Scripts/3_Game/DayZExpansion_Core/ExpansionGlobalID.c)). It is CC BY-NC-ND, so it can be studied but not copied. Finally, SIX-DupeDetection's author warns that "People accidentally dupe ALL THE TIME" ([SIX-DupeDetection](https://steamcommunity.com/sharedfiles/filedetails/?id=2446130937)). That argues for log-and-review, keeping the first-registered copy, and filtering to high-value classes.

## Recommended design for DRP_Admin

### Architecture: checks, buffers, one flag core, one exemption bus

Each check is a class `DRPA_ACCheck` with an id (`move.speed`), a `certainty` (`hard` = physically impossible, `soft` = statistical), a config block loaded from `anticheat.json` by id, and per-player state. Its `Fail(severity, evidence)` adds to a Vulcan-style buffer, and its `Pass()` decays the buffer. Only when the buffer exceeds `buffer.max` does the check call the existing `DRPA_Anticheat.Flag(player, reason, detail, weight)`. After a flag the buffer is multiplied by `buffer.multiple`, so a repeat offender re-flags sooner. This keeps the Phase A score meaning unchanged (one Flag call is still "one flag"), while lag spikes die in the buffer.

A central `DRPA_ACRegistry` lists the checks. `mod_start` publishes the ids in `ac`, as the plan already specifies.

Every check is gated before it runs. It does nothing when server FPS is below `minServerFps` (default 15), when the player's ping is above `maxPingForChecks` (default 600 ms; movement and hit checks only), or when the player is on the admin whitelist. The whitelist exempts a player from effects checks but **still logs** what he does.

**The exemption bus is the single most important component.** It is a static `DRPA_ACExempt.Grant(player, scope, seconds, reason)`, where scope is `move`, `combat`, `inventory` or `all`. DRP_Admin teleports, respawn and spawn-select, DRP_Medical incap and ragdoll, DRP_Factions respawn, DRP_Sit, vehicle enter and exit, and admin effects (god, freecam, invisible, frozen, unlimited ammo) all call it at the moment they act. This replaces the app's 20 s hold-and-match. Every exemption is itself logged at debug level, so a cheater cannot hide behind a fake exemption without leaving a record. Movement checks also reset their reference position when an exemption is granted, as GameLabs does on `SetPositionEx`.

Per player, keep a 30 s ring buffer at 1 Hz: position, stance, vehicle, fall/ladder/swim state, ping, and aim yaw and pitch. Keep a 60 s ring of shots, hits and inventory changes beside it. Flags snapshot these rings as evidence.

### Module list

| Check id | Class | Signal | Defaults | Exemptions | False-positive sources |
|---|---|---|---|---|---|
| `move.speed` | hard | 1 s samples; horizontal distance against a budget `vmax·dt + forgiveness`, capped (Grim ceiling) | footMps 9, forgiveness 2 m, ceiling 4 s of allowance, buffer max 2 / decay 0.25 | bus `move`; vehicle; falling (`GetCommand_Fall`); swim current; carried/dragged; first 10 s after spawn | desync after server FPS drops; vehicle hit knockback; explosions; modded sprint perks (DRP_Skills) |
| `move.vehicle` | hard | vehicle speed against `vehicleMps`; passengers judged by the vehicle | vehicleMps 55; per-class override table | bus; vehicle just spawned or towed; admin vbring | modded fast vehicles; physics launches off terrain |
| `move.teleport` | hard | single-sample jump | teleportM 100 (flag), 400 (high weight) | bus `move` granted *before* SetPosition; respawn; reconnect | spawn-select mods; Expansion teleporters; Namalsk-type anomalies; first sample after connect |
| `move.fly` | hard | height above `SurfaceY` and above a downward `RaycastRV` hit, while not falling, not on a ladder, not in a vehicle, for N samples | 4 m clearance, 4 consecutive samples | ladders, climb/vault, roofs and building floors (raycast), parachute/heli mods | raycast misses on proxy or thin geometry; ragdoll on slopes |
| `move.underMap` | hard | position below terrain by more than X m, or inside building GEOM, for N s | 1.5 m below, 5 s | bus; underground bunkers (Livonia), modded basements | map interiors under terrain level |
| `combat.meleeReach` | hard | existing | existing | existing | lag, lunging attacks |
| `combat.beyondRange` | hard | existing (hit distance > weapon range) | existing | existing | ammo with longer range than weapon config |
| `combat.adminEffects` | hard | existing | existing | — | — |
| `combat.los` | hard | on firearm hit, raycast eye→hit position, target rewound by ping using the ring buffer | 2 confirmations in 10 min before flag | bullet-penetrable materials (wood, glass, foliage); vehicles | **RaycastRV `with` ignores that object** (project note), so exclude both shooter and victim; destructible walls; desync of the victim's position |
| `combat.rof` | hard | interval between `EEFired` shots against `60/RPM` from the fire mode, pellet-aware | 0.8× the minimum interval, 3 in a burst | admin unlimited ammo; modded weapons with odd config | server tick granularity at low FPS |
| `combat.ammo` | hard | shots from a magazine above its loaded count, or hits above shots fired | 2 excess rounds | admin unlimited ammo | chambered round counted twice; mag swap during a burst |
| `combat.headshotRate` | soft | headshot share of hits | 0.55 after 25 hits | — | genuinely skilled players (AimDetect) |
| `combat.longHeadshot` | soft | headshot at long distance | 400 m | — | skilled snipers |
| `combat.burst` | soft | multi-target hits | 4 hits / 2 victims / 1.5 s | — | shotgun pellets on grouped players; explosions |
| `combat.killBurst` | soft | kills in window | 3 in 10 s | — | grenades on groups, base raids |
| `combat.extremeKill` | soft | kill distance | 900 m | — | modded long-range weapons |
| `combat.aimSnap` | soft, weight 0 | VACnet window: yaw/pitch velocity from −0.5 s to +0.25 s around each hit; "snap then stop" on a headshot | review only | freelook | 1 Hz ring too coarse; needs higher sampling around shots |
| `session.relog` | soft | reconnects | 4 in 10 min | server restart, crash, kicked by script | unstable connections |
| `session.combatLog` | hard (fact) | left while hit by a player within N s, via the Zen two-event Exit-vs-leave pattern | combatLogSec 20 | server shutdown, kick | network drops (fact, not intent) |
| `net.highPing` / `net.spike` / `net.lagSwitch` | soft | median ping over 2 min; spikes; impossible movement within 30 s of a spike | 300 ms; 500 ms ×3 in 10 min | — | real bad connections |
| `econ.lootCycle` | soft | Zen pattern: CE items dropped within 10 s of first touch | 10 in 30 min | trader areas | sorting loot at a stash |
| `econ.provenance` | hard for blacklist, soft otherwise | admin/dev class seen in a non-admin inventory; high-value item with no CE, craft, split, trader or admin origin | class blacklist list; high-value list | admin spawns tag the item | modded traders or quest rewards that don't tag origin |
| `econ.rpc` | hard | malformed or over-rate DRP RPCs; actor resolved from `sender` only | per-RPC rate in config | — | client lag bursts (keep the rates generous) |
| `dupe.engine` | hard | two live entities with one engine persistent ID | 600 s re-report | ignore items whose ID is all zeros | unverified engine reassign behaviour (see below) |
| `dupe.uid` | hard | two live entities with one script UID | 600 s re-report; high-value class filter for weight | split, craft, CopyScriptProperties paths never copy the UID | mods that clone items through the save stream |
| `esp.honeypot` | soft, experimental, off | buried bait item or crate, interaction or repeated aim at it | off | — | honest clients also receive the entity; diggers, fishermen; LBmaster's note that cheats see "invisible" entities cuts both ways |

Weights carry over from today's `FLAG_WEIGHT`. Soft checks should default to weight ≤ 1, hard checks to 2–3, and `aimSnap` and `esp.honeypot` to 0 (evidence only) until real-player data justifies more.

### Score model with decay

Keep the Phase A score, weight × min(count, 5) per reason over `scoreHours` 24, because the app already relies on it. Add three refinements:

1. **Decay inside each check** via the buffer, as above. The Vulcan Speed A shape (max 5, decay 0.125) is a sensible starting point for 1 Hz movement checks.
2. **Optional smooth decay of the score.** Replace the hard 24 h window with an exponential half-life (`scoreHalfLifeHours`, default 8) so old flags fade instead of falling off a cliff. Keep the window formula available as `scoreMode: "window"` for app compatibility.
3. **A certainty gate.** Compute `hardScore` and `softScore` separately and publish both. FairFight's correlation rule becomes: any action above "notice" needs `hardScore ≥ hardMin` (default 2). A soft-only score can never move a player past the watchlist.

The app's alertScore 3 and watchlist thresholds (3 medium, 6 high) apply to the total.

### Punishment ladder

| Level | Trigger (defaults) | Action | Automation |
|---|---|---|---|
| 0 | any flag | event to events.jsonl, ring snapshot to evidence | always |
| 1 | score ≥ 3 | in-game notice to online admins, Discord via the app (rate-limited per minute) | always |
| 2 | score ≥ 3 / ≥ 6 | watchlist auto-add medium / high, never overwriting a staff entry | always |
| 3 | hard check, per event | **cancel or setback**: drop the damage of an impossible hit (Grim `block-impossible-hits`), `SetPosition` to the last verified point for teleport/noclip | opt-in per check; off by default (lesson from Community-Anti-Cheat's "blanks") |
| 4 | hardScore ≥ 6 | freeze + notify admins | opt-in |
| 5 | hardScore ≥ 9 | kick with a coded reason citing the check id and evidence id (BE `#N` style) | opt-in |
| 6 | hardScore ≥ 12, or one blacklisted-class item | temporary ban (hours) | opt-in; Phase H only |
| — | any | permanent ban | human only, never automatic |

Follow NCP's ordering: cancel before kick, and run kicks through `CallLater` so they execute outside the hit or tick handler.

### Evidence and review

Each flag gets an `evidenceId` and an events.jsonl record with these fields: `{ev:"flag", id, t, player, check, certainty, weight, addedBuffer, score, hardScore, cfgRev, detail, ping, serverFps, vehicle, stance}`. The `cfgRev` field is a hash of the `anticheat.json` block in force, so it is clear which thresholds a flag was raised under. The ring snapshot (30 s of positions and aim, 60 s of shots, hits and inventory changes) goes to `$profile:DRP_Admin/evidence/<evidenceId>.json`, size-capped and pruned after N days.

The in-game Anticheat window and the app both draw the trail on the map, with the aim trace beside it. Every review ends in a verdict, **confirm** or **dismiss (false positive)**. Verdicts are counted per check and per `cfgRev`, which gives a small-scale version of VACnet's Overwatch loop: a check whose dismiss rate stays high is the one to retune.

### Resetting and removing false flags

Flags must be undoable without editing files by hand, and an undo must survive a restart and the app's re-ingest. Recommended operations, behind permission `admin.anticheat.clear`:

- **Dismiss one flag** by flag id. It is marked false-positive and excluded from score and hardScore.
- **Clear a player**, either for one check or for all checks. All of that player's current flags become dismissed.
- **Exempt a player** from a check for a set time (for example a streamer on a bad connection). This is a timed entry on the exemption bus, logged.
- **Re-baseline a check.** After a threshold change, an admin bumps the check's epoch so flags raised under the old `cfgRev` stop counting.

Each operation writes an event (`flag_dismiss`, `flag_clear`, `ac_exempt`, `ac_rebaseline`) with the admin id, a required reason and the target. It is also appended to `$profile:DRP_Admin/anticheat_state.json`, which DRP_Admin reloads at start so scores do not come back after a restart. The app applies the same events when ingesting, so its history shows the flag as dismissed (kept, not deleted, for audit) and its own score agrees with the game's. A clear also removes **auto-added** watchlist entries for that player, but never staff-written ones. A dismissed flag is also never reported to Discord again.

### Anti-dupe ID scheme

Recommendation: **ship the engine-ID registry now (no wipe), then add a self-describing stream field at the next planned wipe**, rather than building the side file as the detector.

**Step 1, no wipe: a live engine-ID registry.** Move bridge.c's `CheckEngineIds` into DRP_Admin. Today it compares only items on online players. Extend it to a live `map<engineId, array<EntityAI>>` filled from `AfterStoreLoad` and from a lazy first scan, so tents, barrels, stashes and vehicle cargo (the usual "other half" of a rollback dupe) are covered. Report the moment a second entity registers an existing key, with a 600 s throttle.

Where `dzat_dupe.pbo` is still running, log the engine ID alongside the script UID on every dupe line. Then deliberately reproduce a save-timing dupe on the test server (crash or hard kill between a container move and a save) to learn the one unknown that decides everything: **do rollback copies share an engine ID?**

**Step 2, optional, no wipe: a provenance side file.** If provenance is wanted, keep `$profile:DRP_Admin/itemids.bin` (FileSerializer, not JSON, for size) mapping engine ID to `{uid, class, firstSeen, origin}`. Fill it on `EEOnCECreate`, craft, split and admin spawn. Its value is in answering "where did this item come from", and in `econ.provenance` catching high-value items that appear with no known origin. It does not detect dupes.

Pitfalls of the side file:

- Entities that have never been saved have no stable persistent ID. Treat all zeros as "unknown", never as a key.
- Whether `GetPersistentID` is valid inside `EEInit` is unconfirmed, so read it in `AfterStoreLoad` and on first scan.
- The file and storage drift apart on a crash, the same split-brain that dupes exploit. After a crash, missing entries are expected and must not be flagged.
- The file grows with item count. Prune keys not seen for N restarts.
- It has to be flushed on a timer and at mission finish, never per event.

**Step 3, at a planned wipe: the stream field.** Move the `dzat_dupe.c` UID into DRP_Admin's `ItemBase.OnStoreSave`, but make the block self-describing so it can grow later without another wipe:

```
write int MAGIC (e.g. 0x44525041 "DRPA")
write int blockVersion
write string uid
(future fields gated on blockVersion)
```

On load, if the first int is not MAGIC, treat the item as a pre-wipe item: assign a fresh UID and do not read further. Generate UIDs from a counter, in the style of Expansion but written fresh. Use a server-start nonce plus a monotonic counter (for example a 32-bit restart nonce and a 64-bit counter, or the existing 16 random hex), and validate on load.

Pitfalls of the stream field:

- **Removing DRP_Admin, or this block, still needs a wipe.** The magic number protects only against loading *old* saves, not against unread trailing bytes.
- `Weapon_Base` is an ItemBase (project note), so weapons carry the field too, and every subclass's `OnStoreSave` runs after ours.
- **Never copy the UID** in `CopyScriptPropertiesFrom`, `TransferItemProperties`, split or craft paths. Those must mint a fresh UID, or every split stack becomes a false dupe.
- Audit installed mods that clone items by replaying the save stream (repack or swap mods). They clone our UID too and will raise false dupes.
- Desync dupes and split-stack or hologram races create fresh entities with fresh UIDs, which this scheme cannot see. Pair it with `econ` count deltas on high-value classes.

**On detection:** keep the first-registered copy (the one loaded first), flag the holder of the newer copy with both holders and positions as evidence, weight high-value classes only, and **never auto-delete**. Innocent players who looted or traded a duped item would lose it, and accidental dupes are common.

## Conclusion

The research shifts the main engineering question from "which clever detections" to "which events are impossible, and who says so". Every DayZ anticheat that failed in public failed on exemptions (spawn select, vehicles, admin teleports) or on blocking legitimate hits, not on missing a cheat. A single exemption bus that every DRP mod writes to at the moment it moves or empowers a player is worth more than any statistical check, and DRP_Admin is uniquely placed to build it because it owns its own teleports and effects. Splitting flags into hard and soft certainty, and letting only hard flags ever reach an automated action, also turns the headshot and burst checks into what the literature says they really are: pointers that send a player to an admin's review queue.

On dupes, the work to do next is an experiment. Whether a rolled-back copy keeps its engine persistent ID decides whether the no-wipe engine-ID registry is a full detector or only a partial one. That experiment costs one test-server crash, while committing to a scheme blind costs a persistence wipe. Run the experiment before the Phase F wipe is scheduled, and make the stream field self-describing when it lands, so that the wipe is the last one anticheat ever needs.

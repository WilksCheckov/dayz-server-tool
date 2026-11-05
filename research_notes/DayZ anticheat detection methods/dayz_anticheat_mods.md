# DayZ server-side anticheat mods and tools (besides CFTools): what they detect and how

Research date 2026-11-05. Game version is DayZ 1.30, the version the newest tools say they target. Sentinel Enforcer v0.40.1 says it was "validated against DayZ 1.30 (build 25963285)".

Scope note: only a few DayZ anticheat projects publish their source. In this round, the only code-level detection logic I could read came from Zenarchist's repos (ZenAntiCombatLogout, ZenLootCyclingDetection). Everything else is from Workshop or vendor descriptions. Those are marked "claimed" and are not verified.

Sources were limited. GitHub code search hit its rate limit after a few queries. The BI wiki (community.bistudio.com) returned a Cloudflare 403. One cheat-vendor page could not be summarised by the fetch tool. Steam pages were read through the browser pane because WebFetch got HTTP 429.

## 1. Which DayZ anticheat mods/tools exist, and what each detects and how

### Takeaway
There is no widely used, open-source, general-purpose server-side DayZ anticheat. The field has four kinds of tool:
- Closed Workshop mods that publish feature lists (Saga Anti Cheat / SACW, K_AdminAntiCheatTools, Guardian).
- Admin-tool suites with anti-abuse hardening rather than detection (LBmaster, VPP, COT).
- Narrow open-source single-purpose mods (Zen anti-combat-logout, Zen loot-cycling detection, obscura LOD-bias blocker).
- Hosted telemetry and investigation services (Sentinel Enforcer / dayz.fyi). These collect evidence and leave the verdict to staff.

### Cited Findings

**Saga Anti Cheat (old version, Workshop 3573323416, author hummigummi, free, closed source)**
- Claimed detections:
  - speed hack
  - aimbot
  - freecam (needs the PBO loaded client-side)
  - teleport ("takes spawn select into account")
  - fly/levitation
  - no clip
  - "Kill rate & headshot check"
  - "Silent aim/angle check"
  - "Heat score"
  - a "ghost item spawner" alarm
- Output and setup:
  - Detections go to a log file or a Discord webhook.
  - The config is created in `profiles/SagaAntiCheat`.
  - Admins on a SteamID64 whitelist are skipped.
  - It also reports when a player on a CFTools ban list joins.
- Known false positive: the author warns that servers with spawn-select mods get "teleport/jump" warnings on respawn, and tells admins to tune the config to avoid "so many incorrect log entries". Users reported teleport flags while driving cars, in a discussion thread from 2025-10-17. Another user's Discord fired whenever an admin teleported. — [Saga Anti Cheat](https://steamcommunity.com/sharedfiles/filedetails/?id=3573323416)
- Superseded by the new mod below, per the author's comment of 6 Oct 2026. — [Saga Anti Cheat](https://steamcommunity.com/sharedfiles/filedetails/?id=3573323416)

**SACW, Saga Anti Cheat Workstation (Workshop 3814499335, hummigummi; repacking not allowed)**
These are the most detailed published mechanisms of any DayZ anticheat found:
- **Movement**
  - Speed check "with adjustable tolerance".
  - Teleport check for "impossible position jumps".
  - Fly/levitation check "with ground detection, ladders, buildings and climbing as exceptions".
  - Freecam detection: spots "players standing still while rotating the camera at extreme speed".
- **Combat**
  - Aimbot and aim-angle analysis "at longer distances".
  - Headshot ratio and long-range headshots.
  - Kill rate (kills per time window).
  - No-recoil: "analyses the shot pattern of bursts".
  - Magic bullet / wall-shot: "kills without a clear line of sight".
  - Snap-aim: "lightning-fast lock-on".
  - Kill distance beyond realistic ranges.
  - Silent aim via hit-zone analysis: "suspiciously uniform hit distribution".
- **ESP**
  - "Honeypot baits – hidden bait items below ground that only an ESP cheater can see".
  - "Container honeypots – buried crates holding a bait item" against container ESP.
  - "Admin ESP bait test": an invisible, silent admin watches a suspect, and if "the suspect's aim follows the admin through walls, it counts as evidence".
  - Radar mode that watches all players in a radius.
  - "Multi-confirmation – several independent observations are required".
- **Heat score**: "Every anomaly adds heat points that decay over time", with separate thresholds for log entries and webhook alerts.
- **Suspicious keys**: optionally reports keys used to open cheat menus (numpad, Insert). This needs client code.
- **Account check**: Steam VAC and game bans plus optional CFTools bans on join. Results are cached. It runs through "a small separate check service so your API keys never end up in the mod package", and can add heat, notify admins or auto-kick.
- **Output**: Discord webhook "with an adjustable per-minute limit", daily log files, and a live broadcast to online admins.
- **Config**: over 100 parameters. The server validates every value changed from the menu. Config lives at `profiles/SACW/config.json` with an AdminWhitelist.
- **Admin side**: tools include freeze, spectate, inventory inspect, teleport history, and a "case file with evidence timeline". The admin menu needs the mod on the admin clients.

Source: [SACW Workshop page](https://steamcommunity.com/sharedfiles/filedetails/?id=3814499335)

**K_AdminAntiCheatTools (Workshop 3743179711, Ku4er.off; Russian; repack allowed with credit)**
- Purpose: "helps administrators" find ESP/WallHack users, watch suspicious aiming, show a player's look direction, and send in-game and Discord alerts.
- Modular adapters for VPP Admin Tools, COT and LB.
- Config at `$profile:K_AdminAntiCheatTools\Config.json`.
- It says it "is not an automatic ban system" and warns against banning on one trigger.
- The author says it is a client-side mod. A user reported it broken on 1.30 with COT (Oct 2026), and the author promised an update.

Source: [K_AdminAntiCheatTools](https://steamcommunity.com/sharedfiles/filedetails/?id=3743179711)

**Community-Anti-Cheat (Workshop 2723473426, Jacob_Mango, the COT/CF author)**
- "An open source, rudimentry anticheat system for DayZ" whose aim is "to prevent known exploits within DayZ that could be executed on the server".
- Its policy is responsible disclosure: report privately on the BI feedback tracker and wait one stable update or 2 months.
- Users reported in Jan 2022 that it broke hit registration ("gun will shoot blanks ... unload 200 rounds into a player and nothing will happen").
- The linked GitHub repo no longer resolves: `Jacob-Mango/DayZ-Community-Anti-Cheat` returns 404, and it is not in Jacob-Mango's repo list. It appears abandoned since 2022.

Source: [Community-Anti-Cheat](https://steamcommunity.com/sharedfiles/filedetails/?id=2723473426)

**Guardian (Workshop 3007531167, JB-6)**
- The description only says it targets "gameplay-level cheats", "bridging the divide between traditional anti-cheats and server-side Enforce solutions".
- No detections are listed. — [Guardian](https://steamcommunity.com/sharedfiles/filedetails/?id=3007531167)

**Sentinel Enforcer / dayz.fyi (hosted service, v0.40.1)**
- A server-side component records "supported activity and performance measurements" and links to an account with a token.
- Staff get:
  - server timelines
  - player tracks on a map
  - an investigation panel
  - watchlists, staff notes, and Discord notifications
- Optional context integrations: LBmaster, CodeLock, BreachingCharge, VPPAdminTools, Expansion (groups, territories, lock access, raids, admin activity).
- No automatic kick or ban: "Your staff decides what the evidence supports."
- Specific cheat signals are not named on the landing page.

Source: [dayz.fyi](https://dayz.fyi/)

**ZenAntiCombatLogout (GitHub ZenarchistCode/ZenAntiCombatLogout; no license file on GitHub; config version "1.29.1"; needs ZenModCore; optional ZenDiscordAPI)**

Source for this whole entry: [ZenAntiCombatLogout repo](https://github.com/ZenarchistCode/ZenAntiCombatLogout).

- **Config defaults**
  - `CombatLogoutSecs = 300`
  - `DisableExitButtonSecs = 5`
  - `TriggerOnGunshot = false`
  - `TriggerForExpansionAI = true`
  - `TriggerOnBulletImpactRadius = 0` (marked experimental)
  - `TriggerOnExplosiveRadius = 30`
  - `DropFlareOnPlayer` (0, 1 or 2)
  - `KillPlayer` (0, 1 or 2)
  - `DiscordWebhooks`
- **How combat is flagged**
  - A combat timer is set to `GetTime() + secs*1000` whenever the player shoots at, melees or grenades another player.
  - The shooter's client sends an RPC naming the victim's network ID (`ANTI_COMBAT_LOG_RPC`, `Param1<int>`).
  - The server checks the RPC: it resolves `sender.GetPlayer()` as the shooter (never trusting a client-supplied shooter), looks up the victim by `GetID()`, and rejects self-targeting.
  - It then sets timers on both players and records who shot first in a `map<steamID,bool>`.
- **Server-side shot path (Weapon_Base)**
  - `OnFire` runs on both sides. The client sends an aim-line RPC (`Param2<vector,vector>`) from the Neck bone along the camera direction, or `m_DirectionToCursor` in freelook, over 250 m. The client throttles this to 150 ms.
  - The server throttles its raycasts per UID to 250 ms and uses a 5 m raycast radius.
  - Sanity constants on the server:
    - `ZEN_CLIENT_START_MAX_ERROR = 3.5` m: the client's claimed start must be within 3.5 m of the server's view.
    - `ZEN_CLIENT_AIM_MAX_EXTRA_DISTANCE = 25`
    - `ZEN_CLIENT_AIM_MIN_DOT = -0.20`
    - `ZEN_DIRECTION_DUPE_DOT_THRESHOLD = 0.98`
  - This is a worked example of validating client aim data against server state before trusting it.
- **Explosions and bullet impacts**: an invisible `Zen_CombatLogTrigger` item is spawned at the impact and deletes itself after 1 ms. On `EEDelete` it scans `GetPlayerList` for players within the radius, measured at ground height, and flags them.
- **Logout handling**
  - In `MissionServer.OnClientDisconnectedEvent` it raises `logoutTime` to the remaining combat time.
  - In `OnEvent` it tells the first `ClientDisconnectedEventTypeID` (player pressed Exit) apart from the second (actual leave) using a queue map. This is how it detects an Alt+F4 or early disconnect.
- **Penalties** on an early disconnect while alive:
  - spawn a `Zen_CombatLogFlare` at the player
  - or `SetHealth(0)` (KillPlayer = 2)
  - log "MAY have attempted to combat log", with HP, remaining seconds and position
  - optional Discord webhook
- **Alt-account PvP heuristic**: if the attacker has playtime stat > 500 but `GetSimulationTimeStamp() < 10000` (about the first 5–6 minutes after login), it posts a Discord warning about "potential alt-account PVP".

**ZenLootCyclingDetection (GitHub ZenarchistCode/ZenLootCyclingDetection; uses CF_Date, so it depends on CF)**

Source: [ZenLootCyclingDetection repo](https://github.com/ZenarchistCode/ZenLootCyclingDetection).

- Hook: `modded ItemBase.OnItemLocationChanged(old_owner, new_owner)`, dedicated server only.
- It only counts items that came from the Central Economy (`WasZenCECreated()`, a Zen helper).
- An event counts when an item leaves a player's hierarchy to the ground (`new_owner == null`, root player of `old_owner`) less than `SecondsBetweenPickupAndDrop = 10` seconds after it was first touched.
- Counters per player:
  - Reset after `SecondsTilResetCounter = 1800`.
  - At `LootCycleCountForWarning = 10` the player gets a 30 s on-screen warning ("an admin will investigate"), an `Error()` log line goes out, and a persistent per-SteamID offender total is saved to JSON on shutdown.
- No kick or ban. The action is a warning and a log entry.

**obscura (GitHub adelasia/obscura, CC BY-NC 4.0, created 2026-07)**
- Blocks NVIDIA Inspector texture LOD-bias abuse, a "see through foliage"-type visual advantage, with a client-side trick. A full-screen overlay texture's mips 0–2 are transparent and mips 3 and up are white.
- At normal LOD bias the overlay stays invisible. At raised bias, around +1.5 or more, the screen turns white.
- Threshold formula: `x = log2(max(2048/width, 2048/height))`, which stays below 3 on common resolutions, so the author claims no false positives at default settings.
- Needs `verifySignatures = 2`.
- Companion repo `adelasia/captcha` blocks bots and LOD-bias abuse at connect.

Source: [obscura](https://github.com/adelasia/obscura)

**SIX-DupeDetection (Workshop 2446130937, 2021)**
- Gives every item a unique ID when it is created from any source (loot, traders, admin spawn).
- Logs items to the script log. An external exe scans the log for duplicate IDs.
- It detects rather than prevents, must be installed at a wipe, and is said not to work with Expansion.
- The author warns that "People accidentally dupe ALL THE TIME" and asks admins not to punish trivial dupes. The author later released a dupe-prevention mod.

Source: [SIX-DupeDetection](https://steamcommunity.com/sharedfiles/filedetails/?id=2446130937)

**LBmaster Admin Tools (paid, closed)**
- This is admin tooling: ESP, freecam, godmode, invisible, unlimited ammo, an action speedhack for admins, bans, watchlists, global watchlist and banlist handlers on LB's license servers, and "80 different webhooks ... be notified about possible cheaters and see what your admins are doing".
- Its anti-cheat value is hardening: "a lot of systems setup to prevent cheaters for exploiting the admin tool". Another search summary said v5.8.0 "added more validation to prevent some exploits used by cheats". I did not re-read that changelog line myself.
- The product page says its "Invisible" mode leaves the admin visible to cheats ("Cheats are still able to see you!").

Source: [LBmaster Admin Tools](https://lbmaster.de/product.php?id=41)

**VPPAdminTools (GitHub VanillaPlusPlus/VPP-Admin-Tools, last push 2026-10-29)**
- A 731-path tree with no anticheat, exploit or detection modules: only bans, teleport, permissions and chat commands.
- Its protection is per-action permission checks on admin RPCs.
- The "no detections" conclusion comes from the file listing, not from reading every file. — [VPP-Admin-Tools repo](https://github.com/VanillaPlusPlus/VPP-Admin-Tools)

**COT, Community Online Tools (GitHub Jacob-Mango/DayZ-CommunityOnlineTools, CC BY-SA 4.0)**
- No anticheat modules in the tree.
- It has a permissions framework (roles, per-player JSON, `JMPermissionManager`) and its own `RPC.c`.
- Its protection is server-side permission checks before admin RPCs run. This is inferred from the structure. — [COT repo](https://github.com/Jacob-Mango/DayZ-CommunityOnlineTools)

**DayZ Expansion (GitHub salutesh/DayZ-Expansion-Scripts)**
- Grepping the 4,698-path tree for cheat, exploit, combatlog, dupe, godmode, ratelimit or validate found no dedicated anti-cheat or anti-exploit module paths. The only hit was a Namalsk `LogoutMenu.c`.
- Any anti-exploit logic is spread across feature code, not packaged as a module. I did not verify this further. — [Expansion scripts repo](https://github.com/salutesh/DayZ-Expansion-Scripts)

**BattlEye filters for DayZ**
- A hosting wiki says DayZ servers use `BattlEye/scripts.txt` and `scripts.log` with `!` exclusions and `#beserver reload`. — [Supercraft wiki](https://supercraft.host/wiki/dayz/battleye_script_restriction_fix/)
- This is doubtful. scripts.txt filters are an Arma (SQF) feature, and I found no BI or BattlEye documentation that DayZ SA supports them. Treat it as unverified.

### Inferences
- SACW is the closest "feature reference" for a full server-side anticheat. Its design choices fit a robust approach:
  - heat score with decay
  - multi-confirmation before alerting
  - per-minute webhook rate limit
  - admin whitelist
  - context exceptions for ladders, buildings, climbing and spawn select
  - honeypots for ESP
  - an external service for API keys
- Mature tools avoid auto-bans. K_Admin and Sentinel say so outright, and Zen only warns and logs. Our DRP_Admin should default to log + Discord + admin review, with kick or ban only for hard, low-FP signals.
- Zen's Weapon_Base shows the pattern for using client hints safely. Take the client's aim line but bound it against the server's bone positions (3.5 m start error), throttle per UID, and resolve the shooter from `sender` rather than from the payload.
- The `OnItemLocationChanged` plus CE-origin pattern doubles as an item-provenance hook. Items with no CE, crafting, trader or admin origin that show up in a player's inventory are an item-spawn signal. This is inferred, not used by any tool I read.

### Gaps
- I found no public source code for Saga/SACW, Guardian, K_Admin, Sentinel or LBmaster. Their thresholds, hooks and API calls are unknown.
- I could not check "ZenAntiCheat", "DZ-AntiCheat", "AA_AntiCheat" (Workshop 1629653949, 2019-era), "DayZ Anti-Cheat Toolkit" or trader anti-exploit mods because of time and fetch limits.
- I did not check whether Expansion has combat-log or anti-exploit code inside feature files, because code search was rate-limited.

## 2. Concrete detection techniques in DayZ script

### Takeaway
Only combat-log and loot-cycling detection could be confirmed at code level. For everything else, the techniques come from SACW's published method descriptions plus engine APIs seen in the Zen code. Thresholds are mostly tool-specific and not public.

### Cited Findings

**Seen in code (Zen)**
Source for all of these: [ZenAntiCombatLogout](https://github.com/ZenarchistCode/ZenAntiCombatLogout) and [ZenLootCyclingDetection](https://github.com/ZenarchistCode/ZenLootCyclingDetection).
- **RPC validation**: resolve the actor from `PlayerIdentity sender` (`sender.GetPlayer()`), check `ctx.Read` succeeds, null-check the target, and reject self-targeting.
- **Rate limiting**:
  - 150 ms throttle on the client.
  - 250 ms per-UID throttle on the server, using `map<string,int>` with `GetGame().GetTime()`.
- **Server hit context**: `GetBoneIndexByName("Neck")` plus `GetBonePositionWS` as the shot origin, with a fallback of position + 1.5 m.
- **Proximity scans**: `GetWorld().GetPlayerList()` with `vector.Distance`, and `SurfaceY` to put the impact on the ground.
- **Disconnect timing**: `MissionServer.OnClientDisconnectedEvent(identity, player, logoutTime, authFailed)` and `OnEvent(ClientDisconnectedEventTypeID / LogoutCancelEventTypeID)`.
- **Item movement**: `ItemBase.OnItemLocationChanged(old_owner, new_owner)` with `GetHierarchyRootPlayer()`.
- **Player notice**: `NotificationSystem.SendNotificationToPlayerIdentityExtended`.
- **Session age**: `GetSimulationTimeStamp()` and `StatGet(AnalyticsManagerServer.STAT_PLAYTIME)` for "just logged in" heuristics.

**Described but not seen in code (SACW)**
Source for all of these: [SACW](https://steamcommunity.com/sharedfiles/filedetails/?id=3814499335).
- **Speed**: tolerance-based.
- **Teleport**: impossible jumps, with spawn-select awareness.
- **Fly**: ground detection with ladder, building and climb exceptions.
- **Freecam**: standing still while the view turns at extreme speed.
- **Aimbot**: aim angle at long range.
- **Snap-aim**: speed of the lock-on.
- **No-recoil**: burst shot-pattern analysis.
- **Magic bullet**: kills without line of sight.
- **Kill distance and kill rate**.
- **Headshot ratio**.
- **Silent aim**: hit-zone uniformity.
- **ESP honeypots**: buried items and buried crates with baits, plus watching whether the suspect aims at an invisible admin through walls.
- **Heat accumulation with decay**.

**Engine-level option**
- serverDZ.cfg `speedhackDetection` (values 1–10, 1 = strict) exists in vanilla, but this is from memory. The BI wiki page returned 403, so I could not verify it. Listed under Gaps.

### Inferences
These are DayZ APIs suitable for each check. I know them from DayZ script, not from a cited tool.
- **Teleport and speed**: sample `GetPosition()` on a 1–2 s timer and compare distance over time against the maximum sprint speed (about 7 m/s on foot, inferred). Skip the check:
  - while `IsInVehicle()` or `GetCommand_Vehicle()` is active, or the player is attached to a vehicle (Saga's car false positives show this matters)
  - for a grace window after `OnClientRespawnEvent`, `OnClientNewEvent` or `OnClientReadyEvent`
  - after any admin teleport (a flag set by our own TP code)
  - while falling (`GetCommand_Fall`)
  - during unconsciousness or ragdoll
- **Fly**: `position[1] - GetGame().SurfaceY(x,z)` above a threshold while not falling, not on a ladder (`GetCommand_Ladder`), not in a vehicle, and with no geometry below. Check with a downward `DayZPhysics.RaycastRV` to catch building floors and roofs.
- **No-clip or inside geometry**: a raycast from the previous to the current position hits a building's GEOM while the player did not use a door. Or the player is inside a base's walls without passing a door or gate.
- **God mode**: pair server-side `EEHitBy` damage events with health deltas.
  - Vanilla health is server-authoritative, so script god mode is mostly only possible via admin tools or server-side exploits.
  - Client god-mode cheats more often show up as damage never applied because hits never register. That is better caught by "shots that hit with no damage".
- **Rate of fire and unlimited ammo**: count `Weapon_Base.OnFire` on the server per weapon against the weapon config's `reloadTime`, and compare against the server-side magazine ammo count (`Magazine.GetAmmoCount`).
- **Magic bullet**: on a kill or hit, raycast from the shooter's eye or neck to the victim's hit bone and look for intervening static geometry.

### Gaps
- No published numeric thresholds from any tool for speed, teleport or fly.
- `speedhackDetection` semantics are unverified.

## 3. What DayZ cheats do today, and which are server-detectable

### Takeaway
Primary cheat-feature lists could not be retrieved. The fetch tool refused to summarise a vendor page. Indirect evidence confirms that ESP, aimbot and teleport are the main cheats. ESP is invisible to server state, which is why SACW uses honeypots and aim-tracking.

### Cited Findings
- Cheat-vendor marketing pages advertise ESP, aimbot and teleport. Some loaders tell buyers to disable OS exploit protection. — [web search summary of vendor pages](https://front.zsoft.store/dayz-hacks); [fellas gitbook](https://fellas.gitbook.io/fellas-guides/guides-and-loaders/dayz/lc-dayz)
- Vendor pages were not read directly. These are search snippets only.
- A BI feedback tracker report from May 2025 concerns suspected wallhack and teleport hacks. — [BI Feedback T191674](https://feedback.bistudio.com/T191674)
- Memory-reading cheats see script-"invisible" entities. LBmaster: "Cheats are still able to see you!" about admin invisibility. — [LBmaster](https://lbmaster.de/product.php?id=41)
- The ESP counter-measures (honeypot baits below ground, buried crates, aim following an invisible admin through walls) imply ESP detection has to be behavioural. — [SACW](https://steamcommunity.com/sharedfiles/filedetails/?id=3814499335)
- Visual exploits that need no injection, such as NVIDIA LOD bias, are client-only and are handled by client-side content tricks. — [obscura](https://github.com/adelasia/obscura)

### Inferences
- **Server-detectable** (effects show up in server state):
  - teleport and speed
  - fly and no-clip
  - abnormal rate of fire and unlimited ammo
  - item spawning and duplication
  - impossible hits (no line of sight, impossible range)
  - kill and headshot statistics
  - combat logging
  - RPC abuse
- **Statistical only**: aimbot, silent aim, no-recoil.
- **BattlEye or client only**: ESP and radar themselves, memory reading, and visual tweaks. The server can only infer these from behaviour, via honeypots and aim-at-unseen statistics.

### Gaps
- I have no verified 2026 list of DayZ cheat features from a primary source.
- I have no public data on which features BattlEye currently catches.

## 4. Known false-positive sources

### Takeaway
The documented FPs are respawn or spawn-select teleports, vehicles, admin teleports, legitimate climbing and ladders, accidental dupes, and old bullet-registration breakage from an over-eager anticheat. Everything else listed is inferred.

### Cited Findings
- Respawn with spawn-select mods triggers "teleport/jump" warnings. — [Saga](https://steamcommunity.com/sharedfiles/filedetails/?id=3573323416)
- A teleport false positive while a player drives a car was reported in Saga's discussion "Probleme mit Teleport aber der Spieler fährt ein Auto" (Oct 2025). — [Saga](https://steamcommunity.com/sharedfiles/filedetails/?id=3573323416)
- Admin teleports spam Discord unless the admin is whitelisted. — [Saga comments](https://steamcommunity.com/sharedfiles/filedetails/?id=3573323416)
- Ladders, buildings and climbing need exceptions in the fly check. — [SACW](https://steamcommunity.com/sharedfiles/filedetails/?id=3814499335)
- Accidental dupes happen "ALL THE TIME" and should not be punished. — [SIX-DupeDetection](https://steamcommunity.com/sharedfiles/filedetails/?id=2446130937)
- Community-Anti-Cheat broke hit registration: guns shooting "blanks". — [Community-Anti-Cheat](https://steamcommunity.com/sharedfiles/filedetails/?id=2723473426)
- Single triggers are unreliable ("do not ban on one trigger"). — [K_AdminAntiCheatTools](https://steamcommunity.com/sharedfiles/filedetails/?id=3743179711)
- Zen guards against just-logged-in edge cases with session-age checks, and resets its counters on a timer. — [ZenAntiCombatLogout](https://github.com/ZenarchistCode/ZenAntiCombatLogout)

### Inferences
These are likely false-positive sources not documented by any tool:
- desync and rubber-banding after server FPS drops (correlate with server FPS and the player's ping)
- falling and fall damage
- being pushed or launched by vehicles
- ragdoll and unconsciousness
- boats and helicopters (if modded)
- in-game teleporter mods (Expansion teleporters, Namalsk anomalies)
- our own DRP mods that move players (medical incap, factions respawn, sit)

Every legitimate teleport path should set a short "authorised move" grace flag on the player.

### Gaps
- No quantitative FP rates from any tool.

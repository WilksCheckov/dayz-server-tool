# CFTools (CFTools Cloud, GameLabs, OmegaManager): cheat and abuse detection on DayZ

Research date: 2026-11-05. Primary sources: cftools.com help center (the old docs.cftools.cloud and help.cftools.com URLs now 301-redirect there), the GameLabs Steam Workshop page, and the GameLabs source on GitHub (CFToolsGameLabs/game-plugin-dayz, `development` branch, last push 2026-10-15). Reddit and Discord content was not reachable through search. Community discussion of CFTools in particular is thin in what search turned up.

## 1. Which detection and anti-abuse features does CFTools Cloud list for DayZ, and how does each work?

### Takeaway
CFTools publishes only a small, vague set of anti-abuse features: Radar "Player Risk" indicators (a per-title statistical/ML risk model scored at each session start), extra identity checks at join (Steam profile/account validation, a BattlEye "extended ban check", BattlEye GUID validation, global-ban sync), VPN Protection (paid plans), ban lists with Triggers and chat/name filters, and in-game player reporting. It does not document thresholds or methods, and the security page says it withholds details on purpose. The only concrete gameplay heuristics found are in the GameLabs mod source: a speed check and an experimental client-side "magic bullet" check, both off by default and both labelled "do not ban on this alone".

### Cited Findings
**Radar / Player Risk Indicators**
- Player Risk Indicators are part of "CFTools Radar" and come with the Pro, Community and Advanced plans. — [CFTools Help: Player Risk](https://cftools.com/help/platform/player-risk)
- Inputs, as described: "previous activity, current connection information, as well as game play statistics and more". The risk model is "a statistical analysis for each unique game title" and runs "live during each game session start". — [CFTools Help: Player Risk](https://cftools.com/help/platform/player-risk)
- Data comes from attached servers plus gameplay statistics via GameLabs, processed by "Radar specific machine learning models". — [CFTools Help: Player Risk](https://cftools.com/help/platform/player-risk)
- The design leans towards false negatives: it "operates on a false negative baseline" and "will always prefer a lower category unless definite risk factors have been identified". — [CFTools Help: Player Risk](https://cftools.com/help/platform/player-risk)
- Categories: No/Low Risk, "Risk Player" (moderate; example factors "prolonged anonymization" and "unusual gameplay statistics"), and "High Risk Player" (shown in red). The page describes dashboard labels only and no automatic action. — [CFTools Help: Player Risk](https://cftools.com/help/platform/player-risk)
- There is one automatic action tied to Radar. The security page lists a coded kick for players Radar classes as "highly dangerous", applied whatever the server's own Radar subscription or settings. — [CFTools Help: Security](https://cftools.com/help/platform/security)

**Join-time verification ("Security")**
- CFTools runs checks on top of the game's own: Steam profile validation, Steam account validation, a "BattlEye extended ban check", and BattlEye GUID validation and synchronisation. It says it does not explain how these work "due to security concerns". — [CFTools Help: Security](https://cftools.com/help/platform/security)
- When a check fails, the player is kicked automatically with a coded reason prefixed "CFCloud:" / "CFTools Cloud:". Listed reasons include an invalid game licence, not eligible for CFTools services, a reserved or forbidden username, BattlEye/Steam/EAC unreachable (fail-closed: the player is kicked when a service can't confirm them), a Global Ban synchronised from a linked game, a Radar "highly dangerous" classification, a legal obligation, Global Hive states, and internal session errors. — [CFTools Help: Security](https://cftools.com/help/platform/security)

**VPN Protection**
- Third-party feature tables list "VPN Protection" as needing the Basic plan or higher. — [search summary citing docs.cftools.cloud/en/features (now redirects)](https://docs.cftools.cloud/en/features); I found no current CFTools page that describes how it works.
- Players report being kicked with a "VPN Detected" message. Forum replies say community tools such as CFTools "automatically block IP's that they deem suspicious" using "a combination of factors". This is user commentary, not documentation. — [Steam forum thread](https://steamcommunity.com/app/221100/discussions/0/4032473196484858257); [vpncentral (commercial VPN site, low reliability)](https://vpncentral.com/dayz-vpn-detected-fix-so-umgehen-sie-die-vpn-erkennung/)

**Ban lists, Triggers, Chat/Name filters**
- Making a ban list a server's *primary* ban list "unlocks automated banning through Triggers and Chat/Name Filters". — [CFTools Help: Ban List Basics](https://cftools.com/help/platform/ban-list)

**In-game reporting (GameLabs)**
- An opt-in module (`reportingEnabled`) adds a "report player" button to the death screen (PvP kills only) and/or the Escape menu. Reports go to a Discord or generic webhook. GameLabs has to run on the client as well. — [GameLabs Workshop page](https://steamcommunity.com/sharedfiles/filedetails/?id=2464526692)
- In the source, the killer gets a pseudonymous ID for the report, with an optional anonymous mode for the death screen (`RegisterReportPseudo`, `GetReportingDeathScreenAnonymous`). — [GameLabs source: PlayerBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PlayerBase.c)

**Other platform features (not detection as such)**
- The DayZ integration gives logging (deaths, kills, base building, world interactions), a live map, character control (teleport, heal, kill), item spawning, API, and mod licensing. Data is pushed in bulk: metrics and actions every 5 s (60 s on Free), map every 10 s (not on Free). — [CFTools Help: Game Integration](https://cftools.com/help/platform/game-integration); [CFTools Help: DayZ](https://cftools.com/help/platform/day-z)
- Queue Priority requires OmegaManager and the Basic plan. — [search summary of docs.cftools.cloud features table](https://docs.cftools.cloud/en/features)

### Inferences
- I found no evidence that CFTools offers dedicated kill-feed aimbot analysis, ESP detection, dupe detection or combat-log detection as named features. Where gameplay data counts at all, it goes into Radar's opaque "unusual gameplay statistics". The GameLabs per-player counters (shots fired/hit, headshot kills, longest kill, damage dealt/taken, distance travelled) are the likely inputs, for example hit ratio, headshot ratio and kill distance compared with the population of that game title.
- "Prolonged anonymization" most likely means repeated or long-term joins from VPN, proxy or hosting IPs, which is the "current connection information" input.
- The CFTools philosophy is to flag, not ban. Heuristics feed a risk label for humans. Automatic kicks happen only on identity or ban-list facts (global ban, invalid licence, Radar's highest class).

### Gaps
- No public thresholds, feature lists or model descriptions for Radar. No public method for VPN Protection (IP reputation provider unknown).
- No public CFTools blog or changelog posts on anticheat surfaced in search. The Discord (discord.cftools.cloud) is not indexed.

## 2. What does GameLabs report from inside the game, and what checks run on it?

### Takeaway
GameLabs is a server mod (partly also client-side) that POSTs JSON events to CFTools' GameAPI (`/v1/player/connect|disconnect|death|damage|chat|kick|ban`, `/v1/item/interact|place|list`, `/v1/server/players|vehicles|events|poll`, `/v1/kv/server`). It keeps per-player combat counters. It contains two anticheat heuristics: a server-side 2D speed check (off by default, log-only) and an experimental client-side bullet-trajectory "magic bullet" check that can delete the bullet and tells the server by RPC, which logs it and can post to a webhook. Detection otherwise happens in the cloud on the event stream.

### Cited Findings
**What it transmits**
- The Workshop page says GameLabs "will automatically transmit relevant events as well as player and environment information" and also acts as a library for other mods. — [GameLabs Workshop page](https://steamcommunity.com/sharedfiles/filedetails/?id=2464526692)
- API routes in the source: `/v1/auth/register`, `/v1/auth/verify`, `/v1/server/poll`, `/v1/server/players`, `/v1/server/vehicles`, `/v1/server/events`, `/v1/player/connect`, `/v1/player/disconnect`, `/v1/player/death`, `/v1/player/damage`, `/v1/player/chat`, `/v1/player/kick`, `/v1/player/ban`, `/v1/item/interact`, `/v1/item/place`, `/v1/item/list`, `/v1/kv/server`. — [GameLabs source: API definitions](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/API/definitions.c)
- The player snapshot (`_LogPlayer`) carries id, position, water, blood, health, energy and bleeding sources. The periodic `_ServerPlayer` record carries id, name, game session id, loggingOut, insideVehicle, health, item in hands, position and unconscious. — [GameLabs source: API definitions](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/API/definitions.c)
- The death payload has weapon class, weapon display name, reason, killer-victim distance, and the victim and murderer snapshots. Reasons cover PvP, suicide (with the weapon), explosion, fall damage, environment, infected, animal and object. The damage payload has weapon, zone, damage amount, distance and both snapshots. — [GameLabs source: API definitions](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/API/definitions.c); [PlayerBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PlayerBase.c)
- Per-player statistics (`GLPlayerStatistics`): shotsFired, shotsHit, shotsHitPlayers/BaseObjects/Infected/Animals/Vehicles, killsInfected, killsAnimals, killsAI, deathsAI, deaths, pvpKills, headshotKills, damageDealt, damageTaken, longestKillDistanceMeters, distance travelled. — [GameLabs source: classes.c](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/classes.c)
- shotsFired counts every pellet: it adds `CfgAmmo <ammo> projectilesCount` (minimum 1) in `Weapon_Base.EEFired` on the server, which replaced an older hard-coded "+8 for 12-gauge". — [GameLabs source: WeaponBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!WeaponBase.c)
- Item interactions come from hooking `PluginAdminLog.OnContinouousAction` and `OnPlacementComplete`, which piggybacks on the vanilla ADM-log hooks. Kills come from `AnalyticsManagerServer.OnEntityKilled`. Items get a persistent UUID from `GetPersistentID`, with a warning on "Illegal UUID change", and pickups are tracked through `EEItemLocationChanged`. Constructors and destructors keep entity counts. — [PluginAdminLog hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PluginAdminLog.c); [AnalyticsManagerServer hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/3_Hooking/!AnalyticsManagerServer.c); [ItemBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/Core/!ItemBase.c)
- Further hooks in the file tree: base building (ActionAttachToConstruction, BaseBuildingBase, CombinationLock, DigitalCodeLock, kits), dynamic events (heli crash, convoys, contaminated areas, locked containers, train wrecks), vehicle/boat/motorbike/territory-flag tracking, and player bandage/consume/grenade-pin. — [GameLabs repo tree](https://github.com/CFToolsGameLabs/game-plugin-dayz/tree/development/Scripts/4_World/4_Hooking)
- The Workshop changelog mentions later additions such as player-to-AI kill tracking, shots-fired tracking and server performance tracking. — [GameLabs changelog (search summary)](https://steamcommunity.com/sharedfiles/filedetails/changelog/2464526692)
- Optional client FPS metrics are gated behind a consent define (`GAMELABSCLIENTCONSENT`). — [GameLabs Workshop page](https://steamcommunity.com/sharedfiles/filedetails/?id=2464526692)

**Speed check (server-side)**
- `PlayerBase.OnScheduledTick` runs `_Tick` every `playerTickInterval` (default 2.5 s, minimum 1). It takes the 2D (XZ) distance since the last tick divided by the elapsed time. If units per second ≥ threshold (foot default 8.0 m/s, vehicle default 100.0 m/s), it increments a trigger counter and logs `[SPEED-HACK] Potential speed-hack ...` plus "THIS MAY BE A FALSE POSITIVE; DO NOT BLANKET BAN". It takes no action. The check is off by default (`speedCheckEnabled = false`). Admin teleports call `OverridePosition`/`SetPositionEx` to reset the reference position so they don't trigger it. — [PlayerBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PlayerBase.c); [configuration.c](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/configuration.c)

**"Magic bullet" check (client-side, experimental)**
- On the client, `Weapon_Base.EEFired` collects objects whose type contains "Bullet" within 1 m of the weapon (`GetObjectsAtPosition3D`) and starts a busy loop through `GameScript.Call` that samples each bullet's position. For each new sample it compares the actual position with a straight-line extrapolation of the previous segment and sums the deviation. If total deviation / total distance ≥ 10 %, it calls `SendInvalidBulletNotification`, which can `ObjectDelete` the bullets (when `enableMagicBulletInvalidation` is on) and sends RPC `RQ_INVALIDBULLET` to the server. — [WeaponBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!WeaponBase.c)
- The server logs the RPC with "This is an experimental system ... DO NOT ISSUE A BAN SOLELY BASED ON THIS MESSAGE" and can post a "Magic Bullet Detection Triggered" Discord embed to `reportingEndpointMagicBullet`. Both flags default to false and are pushed from the cloud in the client sync. — [rpc.c](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/5_Mission/rpc.c); [configuration.c](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/3_Game/configuration.c)
- A commented-out speed-increase check ("Doesnt really make sense") and a `GAMELABSBPMAGIC` debug block that *simulates* a magic bullet (it moves the bullet next to the nearest living creature) are left in the code as test tooling. — [WeaponBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!WeaponBase.c)
- A commented-out client hit-cache cross-check (keep client-reported hits and accept a server hit only if a matching client hit exists within ±1 s of tick time) is kept "as reference, however doesnt work in a real environment". — [PlayerBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PlayerBase.c)

**Enforcement hooks**
- GameLabs exposes kick, permanent ban and temporary ban (hours) per game session, through `/v1/player/kick` and `/v1/player/ban`. Other mods are meant to override a provided method rather than hook the workflow. — [PlayerBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PlayerBase.c)
- `connectionVerification` shuts the server down if the API is unreachable or the credentials are invalid. `lockServerOnStart` keeps the server locked until it is unlocked. — [GameLabs Workshop page](https://steamcommunity.com/sharedfiles/filedetails/?id=2464526692)

### Inferences
- These are useful ideas for our anticheat: (a) a tick-sampled 2D speed check with separate foot and vehicle limits, plus a position reset on legitimate teleports. It needs a trigger counter or strike window rather than single-sample action, and should also exempt falls, ladders, respawn and unconscious ragdoll. (b) Per-player hit ratio, headshot-kill ratio and longest-kill counters as Radar-style anomaly inputs. (c) Pellet-aware shot counting through `projectilesCount`. (d) Hooking `PluginAdminLog` and `AnalyticsManagerServer` as cheap central event taps.
- The magic-bullet check runs on the *client*, so a cheat client can trivially defeat it. Its code calls the hit-cache approach unreliable. For a server-side mod, a better route is server-side bullet and hit geometry checks, such as a line-of-sight raycast from shooter to victim at hit time, or impossible-angle and through-wall hits.
- CFTools keeps the decision in the cloud, comparing against a population baseline per game title. An in-mod equivalent would need per-server baselines (percentiles over the player base) instead of fixed thresholds.

### Gaps
- Which server-side cloud checks run on `/v1/player/damage` and `/death` (for example hit-zone ratios or distance outliers) is not public.
- Whether the speed or magic-bullet checks are switched on by default for paying servers through cloud sync is unknown. The code defaults are off.

## 3. How does CFTools identify alt accounts and ban evasion, and what is the global ban list based on?

### Takeaway
Bans are identity-level (per CFTools player identity, reached from the player profile) or IP-level (an address or range). Ban lists are private by default and can be shared by share code or publicly listed. A "Global Ban synchronized from a linked game" exists as a kick reason. CFTools publishes nothing on alt-account linking. Hardware IDs are not available to a DayZ server mod (inference), so linking is probably IP, Steam and BattlEye-GUID based.

### Cited Findings
- Ban enforcement is "identity level" (single player, issued from the profile) or "IP level" (address or range, through the ban list database). — [CFTools Help: Ban List Basics](https://cftools.com/help/platform/ban-list)
- Ban lists are "inherently private". Other servers subscribe through a share code. A list can become "listed" automatically when it meets criteria for outreach, activity and substantiality (no thresholds given), and "verified" is a separate status. — [CFTools Help: Ban List Basics](https://cftools.com/help/platform/ban-list)
- Owners of public lists should keep entries objective and politely worded. "All ban entries should stand up to general scrutiny". Public lists can be reported and delisted. — [CFTools Help: Public Listing](https://cftools.com/help/platform/public)
- Kick reasons include a Global Ban synchronised from a linked game and BattlEye GUID validation and synchronisation, which point to cross-title identity linking through Steam and BattlEye. — [CFTools Help: Security](https://cftools.com/help/platform/security)
- GameLabs identifies players by Steam64, a CFTools ID ("upstream identity") and a per-session game session ID. — [PlayerBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PlayerBase.c)
- CFTools offers Steam64 to BattlEye GUID conversion. — [search summary of docs.cftools.cloud features table](https://docs.cftools.cloud/en/features)
- Hosting guides say the shared ban list "automatically intercept[s] and kick[s]" players blacklisted across the CFTools network. These are vendor or hosting blog claims, low reliability. — [Freakhosting guide](https://help.freakhosting.com/games/dayz/how-to-admin-your-server-with-cftools.md); [Space-Node guide](https://space-node.net/blog/dayz-cftools-guide-2026)
- A cheat-seller guide warns that CFTools bans "follow" players to other servers and recommends a VPN plus a new account, which suggests VPN and account rotation is the main evasion route. Not a reliable source; shown only as an adversary view. — [fellas gitbook (cheat guide)](https://fellas.gitbook.io/fellas-guides/guides-and-loaders/dayz/lc-dayz)

### Inferences
- Combining VPN Protection with Radar's "prolonged anonymization" factor closes the "VPN + fresh account" route: new identity + anonymised IP pushes a player into a risk class.
- For our mod: store a per-player list of seen IPs (from `PlayerIdentity` / BattlEye) and Steam64s. Flag a new account that shares an IP or /24 with a banned account, and treat many accounts on one IP as possible shared housing, not proof (see the false-positive note below).

### Gaps
- No documented alt-detection method (IP overlap? Steam family? account age? Steam VAC/game bans?). The "BattlEye extended ban check" is not explained.
- No public criteria for the "Global Ban" or how ban-list verification works.

## 4. Public developer posts, thresholds, criticism and false positives; is GameLabs source public?

### Takeaway
The only concrete thresholds found are GameLabs code defaults: 8 m/s on foot, 100 m/s in a vehicle, a 2.5 s tick, and 10 % trajectory deviation. CFTools itself warns these are false-positive prone. The GameLabs source is publicly readable on GitHub but "All rights reserved" (not open source): study it for ideas, don't copy code. OmegaManager is a server automation tool with no documented anticheat role.

### Cited Findings
- The GameLabs repo exists at github.com/CFToolsGameLabs/game-plugin-dayz with docs at `docs/en.md`. GitHub shows the licence as "Other". LICENSE.md reads "(C) 2020-2024 CFTools Software GmbH. All rights reserved." — [GitHub repo](https://github.com/CFToolsGameLabs/game-plugin-dayz); [LICENSE.md](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/LICENSE.md)
- The Workshop page: "GameLabs and its code is copyrighted content of © 2017 - 2026 CFTools™. All rights reserved." Use is under the CFTools EULA. Monetised servers are allowed. "Open GameLabs compatible API" third-party servers are mentioned. — [GameLabs Workshop page](https://steamcommunity.com/sharedfiles/filedetails/?id=2464526692)
- CFTools' own log warnings on both heuristics explicitly say not to ban on them alone. — [PlayerBase hook](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/4_World/4_Hooking/!PlayerBase.c); [rpc.c](https://github.com/CFToolsGameLabs/game-plugin-dayz/blob/development/Scripts/5_Mission/rpc.c)
- VPN blocking causes false positives for legitimate VPN users and shared-network users, such as a building-wide VPN router. — [Steam forum thread](https://steamcommunity.com/app/221100/discussions/0/4032473196484858257)
- A general (not CFTools) moderation guide says many linked accounts (10+) on one IP with only one banned is usually a false positive, not evasion. — [ban-evading staff doc](https://staffdocs-bb7.pages.dev/Punishments/Bans/ban-evading)
- OmegaManager automates server tasks (updates, mod management through the web UI, crash monitoring and restart). It needs its own directory layout and cannot adopt existing servers. — [search summary of help.cftools.com/en/omega-manager/introduction](https://help.cftools.com/en/omega-manager/introduction)

### Inferences
- Because CFTools leans towards false negatives and labels its own heuristics as unreliable, the industry norm for DayZ server-side anticheat is to flag and review, and auto-act only on identity facts.
- Enforce APIs and hooks worth copying as *techniques* (not code): `PlayerBase.OnScheduledTick` for sampling, `EEHitBy` (TotalDamageResult, dmgZone, ammo, source) for hit stats, `EEKilled` + `AnalyticsManagerServer.OnEntityKilled` for kills, `Weapon_Base.EEFired` + `ConfigGetInt("CfgAmmo ... projectilesCount")` for shots, `PluginAdminLog.OnContinouousAction` / `OnPlacementComplete` for actions, `ItemBase.EEItemLocationChanged` + `GetPersistentID` for item movement and dupe tracing, `RestApi`/`RestContext` for webhooks.

### Gaps
- No Reddit or Discord threads with CFTools-specific false-positive reports or developer statements were found (search did not index them).
- No CFTools changelog entries on Radar or VPN Protection were found. Their dates and evolution are unknown.
- OmegaManager anticheat involvement: none documented (only Queue Priority depends on it).

# Architecture patterns and server-side detection methods from mature anticheats (for a modular DayZ / Enforce anticheat)

Scope note: server-side only. Client-side methods (BattlEye/EAC/Vanguard memory scanning, kernel drivers, client-side TEE models such as BotScreen) are out of scope except as context. Research done 2026-11-05, about 20 tool calls. Primary sources were used where they exist (GrimAC source and config, Vulcan config, AimDetect paper text, Rust convar lists). A lot of the rest is community-maintained or vendor marketing, and is flagged as such.

## Q1. How are modular anticheats structured (check registry, per-check config, VL / buffers with decay, setback vs flag vs kick, exemptions, alert throttling, evidence logging, punishment ladders)?

### Takeaway
Every mature Minecraft anticheat uses the same skeleton:
- one class per check, named category + letter (Speed A, Reach B).
- a short-term **buffer** that absorbs single anomalies and decays on every clean pass.
- a longer-term **violation level (VL)** that also decays, or is reset on a timer.
- **thresholds per check** for setback (or cancel), alert and punishment, all in config.
- **punishment as a list of commands** run at a VL threshold.
- **alerts throttled** by "every Nth VL" and "don't alert below VL X".

Rust uses a simpler single score: each detection adds a penalty, and crossing `maxviolation` triggers the enforcement level.

### Cited Findings

**GrimAC (open source, Java), `Check.java`**
- Each check holds `double violations`. A flag increments it by 1, but only after the flag event isn't cancelled, and records `lastViolationTime`. Nothing is counted when the player is exempt (`exemptPermission`), when Grim is disabled for them, or when the check is experimental and experimental checks are off — [GrimAC Check.java](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/java/ac/grim/grimac/checks/Check.java)
- Decay happens on "reward", i.e. a clean pass: `violations = Math.max(0, violations - decay)`. It is floored at 0 — [GrimAC Check.java](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/java/ac/grim/grimac/checks/Check.java)
- Config is read per check by config name: `<check>.decay`, `<check>.setbackvl`, `<check>.displayname`, `<check>.description`. Defaults come from a `@CheckData` annotation on the class, which works as a registry with metadata. `setbackvl: -1` means "never set back" (it is mapped to `Double.MAX_VALUE`) — [GrimAC Check.java](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/java/ac/grim/grimac/checks/Check.java)
- Flag and setback are separate calls:
  - `flag()` records the violation and then calls `alert()`, which goes to `punishmentManager.handleAlert(...)`.
  - `flagWithSetback()` additionally calls `setbackIfAboveSetbackVL()`. That only teleports the player back when `violations > setbackVL` and the player lacks a no-setback permission.
  - [GrimAC Check.java](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/java/ac/grim/grimac/checks/Check.java)
- Evidence: a flag can carry a binary "verbose" payload. `recordFlagDataFromCheck(player, check, violations, verboseData)` stores it, and the alert string is built lazily (memoized supplier) so the cost is only paid when someone reads it — [GrimAC Check.java](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/java/ac/grim/grimac/checks/Check.java)
- GrimAC default config, Simulation (movement prediction) block:
  - `threshold: 0.001` (blocks of offset tolerated)
  - `immediate-setback-threshold: 0.1`
  - `max-advantage: 1`
  - `max-ceiling: 4`
  - `setback-decay-multiplier: 0.999`
  - `setback-violation-threshold: 1`
  - [GrimAC en.yml](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/resources/config/en.yml)
- How I read the Simulation block (my inference): the per-tick offset between predicted and actual position accumulates into an "advantage" pool, capped at `max-ceiling` and decayed multiplicatively by 0.999 per tick. When the pool exceeds `max-advantage`, the player is set back. A single tick offset above 0.1 sets back immediately. The key names are from the config; this reading of the mechanics is inference — [GrimAC en.yml](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/resources/config/en.yml)
- Other Grim per-check examples:
  - Phase: `setbackvl: 1`, `decay: 0.005`
  - NoSlow: `threshold 0.001`, `setbackvl 5`, `decay 0.05`
  - Explosion: `setbackvl 3`
  - Place checks: `cancelvl: 5` (the action is cancelled rather than set back)
  - TimerA: `setbackvl 10`, `drift: 120` (ms)
  - NegativeTimer: `drift 1200`
  - Reach: `threshold: 0.0005` (hitbox expansion) and `block-impossible-hits: true`
  - `max-transaction-time: 60` (seconds; players who don't answer latency probes are kicked)
  - `packet-spam-threshold: 100`
  - `experimental-checks: false`
  - [GrimAC en.yml](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/resources/config/en.yml)
- Grim's design claim is a "prediction engine": it replicates every possible legitimate player movement and flags mismatches, instead of using fixed speed limits — [GrimAC GitHub mirror](https://github.com/zuhaz/Grim); [OnWorks GrimAC listing](https://www.onworks.net/software/linux/app-grimac)

**Vulcan (closed source; community copy of its config.yml)**
- Per-check keys:
  - `enabled`, `punishable`, `broadcast-punishment`
  - `max-violations` (the punishment threshold)
  - `alert-interval` (alert every Nth VL) and `dont-alert-until` (minimum VL before alerting)
  - `discord-alert-interval`
  - `punishment-commands` (a command list with `%player%`)
  - `minimum-tps` (the check is skipped when the server lags) and `maximum-ping`
  - `buffer: {max, multiple, decay}`
  - `minimum-vl-to-setback` (movement checks)
  - [Vulcan config gist](https://gist.github.com/freppp/6f669d666835011f3661025c2d9533e2)
- Buffer semantics from the file's comments:
  - `max` is how many failures are needed before an alert or VL fires.
  - `multiple` is the factor the buffer is multiplied by after an alert, so it doesn't reset to 0. Repeat offenders re-flag faster.
  - `decay` is how much the buffer drops on each pass.
  - [Vulcan config gist](https://gist.github.com/freppp/6f669d666835011f3661025c2d9533e2)
- Example values (Vulcan config gist):

  | Check | Other settings | Buffer max | multiple | decay |
  |---|---|---|---|---|
  | Speed A | max-vl 12, dont-alert-until 2 | 5 | 0.35 | 0.125 |
  | Flight A | max-vl 30, alert-interval 2 | 3 | 0.65 | 0.275 |
  | Reach A | max-vl 8, max-reach 3.03 | 3 | 0.25 | 0.035 |
  | Reach B | max-vl 15, max-reach 3.15 | 6 | — | 0.225 |
  | KillAura A | max-vl 3 | 3 | 0.5 | 0.5 |
  | AutoClicker A | max-cps 25, max-vl 5, punishable | — | — | — |
  | AutoClicker B | not punishable, max-vl 25 | — | — | — |

  Source: [Vulcan config gist](https://gist.github.com/freppp/6f669d666835011f3661025c2d9533e2)
- The config's own comment says autoclicker checks aren't really recommended for banning because certainty is impossible — [Vulcan config gist](https://gist.github.com/freppp/6f669d666835011f3661025c2d9533e2)
- Global settings:
  - `violation-reset: enabled, interval-in-minutes: 8` resets all online players' VLs on a timer. This is a coarse decay.
  - Alerts have a format with `%vl%` / `%max-vl%`, hover text with ping/TPS/client info, and a click command for staff.
  - `log-file` and `punishment-file` record every alert and every punishment.
  - `max-alert-violation: 250`
  - [Vulcan config gist](https://gist.github.com/freppp/6f669d666835011f3661025c2d9533e2)
- A third-party add-on (SpaceVulcan) counts kicks as strikes that expire, and turns repeated kicks into a ban. This is a punishment ladder built on top of VL — [SpaceVulcan on Modrinth](https://modrinth.com/plugin/spacevulcan)

**NoCheatPlus (open source)**
- Each check ends with an `actions` string that works as a scheduler keyed by VL thresholds (`vl>X`). A sample survivalfly chain is cancel → log → warn → kick → ban at rising VL, e.g. `cancel vl>20`, `log vl>30` — [NCP-Fork actions docs](https://quickfire-corp.gitbook.io/ncpf/guides/getting-started/configuration/checks/general/actions); [NoCheatPlus GitHub copy](https://github.com/Physical-Science-Academy/NoCheatPlus)
- Action syntax:
  - `log:<string>:<delay>:<cooldown>:<targets i|c|f>`. Delay is the number of failed checks before it fires; cooldown is seconds before it may fire again, suggested ~5 s and at least 1 s.
  - `cmd(c):<command>[:delay:cooldown]`
  - `cancel`
  - Placeholders: `[player] [check] [violations] [reachdistance] [locationfrom]/[locationto] [distance]`, and others.
  - [NCP-Fork actions docs](https://quickfire-corp.gitbook.io/ncpf/guides/getting-started/configuration/checks/general/actions)
- Ordering rule from the docs: "Always make sure to cancel first before you kick player to avoid exploits". Flying-check kicks should be delayed ("ncp delay") so they run outside event processing — [NCP-Fork actions docs](https://quickfire-corp.gitbook.io/ncpf/guides/getting-started/configuration/checks/general/actions)
- A malformed action falls back to the check's default actions (fork behaviour) — [NCP-Fork actions docs](https://quickfire-corp.gitbook.io/ncpf/guides/getting-started/configuration/checks/general/actions)
- Users report that `/ncp` output shows the VL added by one violation, not the cumulative VL used by actions. In other words, the per-event "added VL" and the accumulated VL are different quantities — [CurseForge NCP forum](https://dev.curseforge.com/projects/nocheatplus?page=171)
- Some checks depend on others; for example, disabling NoFall partly cripples Critical. Checks share state — [NCP-Fork actions docs](https://quickfire-corp.gitbook.io/ncpf/guides/getting-started/configuration/checks/general/actions)

**Rust (Facepunch built-in server antihack)**
- Single violation score per player:
  - each detection adds a per-check penalty, e.g. `antihack.speedhack_penalty` (default 50) and `antihack.eye_penalty` (default 0).
  - when the score passes `antihack.maxviolation` (default 100), `antihack.enforcementlevel` applies: 0 = none, 1 = kick, 2 = ban (default 1).
  - [CSDN Rust convar list](https://blog.csdn.net/weixin_39562615/article/details/119694359); [Valve Dev Wiki Rust Dedicated Server](https://developer.valvesoftware.com/wiki/Rust_Dedicated_Server)
- Newer docs list enforcementlevel as only 0 = none, 1 = kick — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)
- Admin exemption: `antihack.admincheat 1` makes antihack ignore noclip used by admins (default 1) — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)
- Setback vs flag is a config choice: `antihack.flyhack_reject` controls whether movement is rejected (setback) when flyhack is detected (default False, i.e. flag only) — [GameHostBros Rust config guide](https://www.gamehostbros.com/guides/games/rust/configure-your-server)

**BattlEye server filters (Arma / DayZ-mod era)**
- Every filter line is `<restriction> <keyword> [!="exact exception"] [!"contains exception"]`. Restriction is an action ladder in a single digit:

  | Restriction | Action |
  |---|---|
  | 1 | log to file |
  | 2 | log to console |
  | 3 | both logs |
  | 4 | kick, no log |
  | 5 | kick + file log |
  | 6 | kick + console log |
  | 7 | kick + both logs |

  Source: [EpochMod BE filters guide](https://epochmod.com/forum/topic/29736-all-you-need-to-know-about-be-filters-but-were-too-lazy-to-google/)
- Kick messages carry `#N`, the 0-based index of the matching active line (comments not counted). That is effectively an evidence pointer to the exact rule — [EpochMod BE filters guide](https://epochmod.com/forum/topic/29736-all-you-need-to-know-about-be-filters-but-were-too-lazy-to-google/)
- The guide recommends logging to file over console, because console logging adds load and floods RCon — [EpochMod BE filters guide](https://epochmod.com/forum/topic/29736-all-you-need-to-know-about-be-filters-but-were-too-lazy-to-google/)
- `loadEvents` over RCon hot-reloads createvehicle/remoteexec/publicvariable filters without a restart — [Bohemia forums, server-side event logging](https://forums.bohemia.net/forums/topic/131085-introducing-server-side-event-loggingblocking/?tab=comments)

### Inferences
- Pattern to borrow for Enforce:
  - one `DRP_ACCheck` base class with `m_Buffer`, `m_VL`, `m_LastFlagTime`, and a config block loaded by check name from JSON:

    ```
    { enabled, buffer:{max, multiple, decay}, vl:{decay, setback, alertEvery, alertFrom, punish}, actions:[...] }
    ```

  - methods `Fail(severity, evidence)` and `Pass()`.
  - a central `DRP_ACManager` registry that maps check IDs to instances per player and owns the punishment ladder.
  - Grim's "advantage pool with multiplicative decay" suits continuous signals (movement offset). Vulcan's "buffer max, then VL++, then multiply the buffer" suits discrete events (hits, shots).
- Two-level accumulation (buffer → VL) plus per-check decay is what lets aggressive thresholds coexist with tolerance for one-off lag spikes.
- Gate checks on server health, as Vulcan's `minimum-tps` and `maximum-ping` do. In DayZ, skip movement checks when server FPS drops or the player's ping or desync is high.
- Separate "cancel/setback" (cheap, reversible, applied at low VL) from "punish" (high VL, ideally human-reviewed). Every system above does this.

### Gaps
- Official Vulcan, Matrix and Spartan documentation was not found; Vulcan is closed-source and the config is a community copy. Matrix and Spartan internals were not covered (only vendor changelogs).
- The exact NoCheatPlus VL decay mechanics (ViolationHistory, "freeze" / "forgiveness") were not confirmed from source in this pass.
- Grim's PunishmentManager (punishment groups, command thresholds) was not read; it is not in the default `en.yml` fetched, and probably lives in `punishments.yml`.

## Q2. Lag / latency compensation and setbacks

### Takeaway
Lag handling comes in three forms:
- prediction engines with tolerance (Grim, threshold 0.001 plus advantage pool).
- explicit drift budgets for timer checks (Grim TimerA drift 120 ms; NegativeTimer 1200 ms).
- history buffers that rewind targets to the shooter's time (Rust "tickhistory" in melee and projectile protection).

All of them skip or relax checks when the server or client is lagging.

### Cited Findings
- Grim:
  - `max-transaction-time: 60` kicks clients that stop acknowledging transactions. Grim uses transaction ping/pong to know which server state the client had seen.
  - `max-ping-out-of-flying: 1000` and `max-ping-firework-boost: 1000` are latency caps.
  - Timer checks have explicit drift allowances (`drift: 120`, `drift: 1200`) and a `ping-abuse-limit-threshold: 1000`.
  - [GrimAC en.yml](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/resources/config/en.yml)
- Rust melee protection levels: 0 off, 1 initiator, 2 initiator+target, 3 +LOS, 4 +tickhistory — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)
- Rust projectile protection runs up to level 6: speed, entity, LOS, trajectory, update, tickhistory — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)
- Rust changelogs (2016) note that projectile speed verification began taking player lag into account, and record fixes for rare projectile false positives — [Facepunch changes 37](https://rust.facepunch.com/changes/37); [Facepunch changelist 2693](https://rust.facepunch.com/changelist/2693)
- Rust Devblog 115: earlier antihack tested only the last verified tick against the last received tick. The new "curve" mode checks movement along the whole position curve of intermediate ticks (noclip mode 3) — [Rust Devblog 115](https://rust.facepunch.com/news/devblog-115)

### Inferences
- For DayZ:
  - keep a per-player ring buffer of (time, pos, orientation, stance, vehicle, fall state) at the server tick.
  - for hit validation, rewind the target by the shooter's RTT, using `identity.GetPingAct()` / `GetPingAvg()` where available, before testing distance and line of sight.
  - give movement checks a drift budget proportional to elapsed real time rather than per-tick limits.

### Gaps
- Rust's tickhistory length and tolerance values (`antihack.tickhistorytime` etc.) were not confirmed from an authoritative source.

## Q3. Movement checks: speed, fly, noclip, timer (formulas where available)

### Takeaway
There are two schools:
- **limit-based**: Rust; NCP's older SurvivalFly. Compare distance over time against a max speed, with a forgiveness margin, and check ground contact and air time.
- **prediction-based**: Grim. Simulate every legitimate next position and flag if the actual position is further than ε from all of them.

Noclip is a ray or capsule cast between consecutive positions, ideally along the curve of all intermediate ticks.

### Cited Findings
- Rust noclip modes: 0 off, 1 ray, 2 sphere, 3 curve, 4 curve + alternative path (default 4) — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)
- Rust flyhack modes: 0 off, 1 client, 2 capsule, 3 curve (default 3). An older list gives 0 off, 1 simple, 2 advanced — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack); [CSDN Rust convar list](https://blog.csdn.net/weixin_39562615/article/details/119694359)
- `antihack.flyhack_forgiveness` (default 2 m) is the distance of airborne movement tolerated before flyhack is assumed; a lower value means more false positives. Horizontal and vertical variants exist (`flyhack_forgiveness_horizontal` / `_vertical`) — [CSDN Rust convar list](https://blog.csdn.net/weixin_39562615/article/details/119694359); [uMod forum](https://umod.org/community/rust/14296-lots-of-flyhack-violations-on-my-server)
- Rust speedhack protection is 0 off, 1 simple, 2 advanced. It is listed as default 0 (off) on the console edition — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)
- Rust `terrain_check_geometry` kills players found inside world geometry. It may give false positives in some monuments, so the default is off. There is also a killbox under the map (`server.d11oobcheck`) — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)
- Known flyhack false-positive sources: players crashing helicopters (chinooks) or dismounting minicopters at speed. The fix is to exempt or relax checks for a window after vehicle dismount — [uMod forum](https://umod.org/community/rust/14296-lots-of-flyhack-violations-on-my-server)
- Grim Phase (noclip into blocks): `setbackvl 1` (immediate setback). The config comment says it is "relatively stable" and justified because glitching into blocks allows wall climbing — [GrimAC en.yml](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/resources/config/en.yml)
- Rust building checks:
  - `antihack.build_inside_check`: 0 off, 1 violations, 2 can't place.
  - LOS radius 0.01, or 0.3 for sleeping bags.
  - terrain and vehicle checks when placing.
  - These map to DayZ base-building exploits (placing inside rocks or walls).
  - [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)

### Inferences
- DayZ movement check sketch:
  - each server tick, d = |pos_t - pos_{t-1}| (horizontal); budget += vmax(stance, sprint, surface, encumbrance) * dt + forgiveness; budget -= d.
  - flag when budget < 0, and cap the budget so it can't bank unlimited allowance. This is the Grim max-ceiling idea.
  - vertical check: count consecutive airborne ticks where the vertical change isn't consistent with gravity (dz ≥ expected fall).
  - noclip check: raycast from pos_{t-1} to pos_t (and through intermediate samples) against building and map geometry.
- Mandatory exemptions: vehicles and a few seconds after dismount, teleport (admin or script), respawn, ladders, swimming, ragdoll/uncon, knockback from explosions, and the server's own `SetPosition`.
- Setback in DayZ means `SetPosition` to the last verified position. Use it only at high confidence (noclip through walls), since a setback during a desync is itself noticeable.

### Gaps
- Exact Rust speedhack and flyhack formulas (Facepunch's `AntiHack.cs` is not open) were not available. GrimAC's prediction maths (Minecraft friction and velocity equations) wasn't extracted because it is game-specific.

## Q4. Combat / aim detection: reach, killaura, aimbot, autoclicker, projectile validation

### Takeaway
Deterministic server checks are the safe base: reach, LOS, projectile speed and trajectory, hit timing, rate of fire. Statistical aim analysis is the add-on layer, built on angle deltas around shots, TTK, first-hit critical, and moving-hit ratio. The strongest academic finding is that aimbots look like excellent players on headline stats (headshot %, accuracy, K/D). They have to be separated by **performance vs skilfulness inconsistency**, with sequence features rather than single numbers.

### Cited Findings

**Deterministic checks**
- Rust projectile validation layers: speed (projectile travel time vs distance), entity (target valid), LOS, trajectory (path matches ballistic curve), update, tickhistory (target position rewound). Default is level 6 = all — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)
- Rust Devblog 114 added server-side melee checks for distance and LOS — [Rust Devblog 114](https://rust.facepunch.com/news/devblog-114)
- Rust eye protection: 0 off, 1 distance, 2 distance + LOS. It checks that the claimed eye/camera position is near the body and not behind a wall — [CSDN Rust convar list](https://blog.csdn.net/weixin_39562615/article/details/119694359)
- Grim reach:
  - the hitbox is expanded by `threshold: 0.0005`.
  - `block-impossible-hits: true` cancels the hit as well as flagging it.
  - Vulcan Reach A uses a `max-reach` of 3.03 against a vanilla 3.0, i.e. 1% tolerance.
  - [GrimAC en.yml](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/resources/config/en.yml); [Vulcan config gist](https://gist.github.com/freppp/6f669d666835011f3661025c2d9533e2)
- Autoclicker: Vulcan A uses a hard cap of `max-cps: 25`. Vulcan's own comment warns against banning on autoclicker checks — [Vulcan config gist](https://gist.github.com/freppp/6f669d666835011f3661025c2d9533e2)

**Rotation heuristics in Minecraft anticheats**
- MX Anticheat (open source) has constant-rotation and GCD checks on yaw deltas, plus entropy and "sync" checks for rotations that are too similar on average — [MX Anticheat listing](https://speedgot.ajg0702.us/resources/123341)
- FairPlay looks for repeated or duplicated rotation deltas, low-entropy signatures, and modulo/quotient artifacts in aim steps — [FairPlay listing](https://builtbybit.com/resources/fairplay-combat-anticheat.111265/)
- Spartan merged its modulo, yaw, pitch and stability detections into one "sensitivity" check — [Spartan changelog](https://builtbybit.com/resources/spartan-anticheat-antiexploit.11196/update/95544/)
- PRAXIC tracks rotation entropy and post-kill snap angles — [PRAXIC CurseForge](https://www.curseforge.com/minecraft/mc-mods/praxic-anticheat/files/8148847)
- These are vendor descriptions without maths.

**VACnet (Valve, CS:GO / CS2), GDC 2018 talk by John McDonald, "Using Deep Learning to Combat Cheating in CSGO"**
- Input unit is one shot, described by:
  - weapon
  - outcome (headshot / hit / miss)
  - target distance if hit
  - pitch and yaw deltas from 0.5 s before the shot to 0.25 s after
  - [Edgegap CS:GO anticheat deep dive](https://edgegap.com/blog/anti-cheat-deep-dive-counter-strike-global-offensive)
- The model sees sequences of 140 shots from an 8-round window and outputs the probability that an Overwatch juror would convict — [Edgegap deep dive](https://edgegap.com/blog/anti-cheat-deep-dive-counter-strike-global-offensive)
- Training labels come from Overwatch verdicts. A verdict needed ~99.8% confidence, computed with a Naive Bayes model over juror votes — [Edgegap deep dive](https://edgegap.com/blog/anti-cheat-deep-dive-counter-strike-global-offensive)
- Effort was ~95% data engineering and ~1% model training; retraining takes ~6 h — [Edgegap deep dive](https://edgegap.com/blog/anti-cheat-deep-dive-counter-strike-global-offensive)
- Aimbots were chosen first because they show up at well-defined moments (when a player shoots) — [Win.gg](https://win.gg/news/valve-used-overwatch-to-train-machines-to-combat-csgo-cheating/)
- 1,700 CPUs were dedicated to VACnet — [PC Gamer](https://www.pcgamer.com/vacnet-csgo)
- VACnet evolved into VAC Live with CS2 (September 2023), which can cancel a match mid-game — [Edgegap deep dive](https://edgegap.com/blog/anti-cheat-deep-dive-counter-strike-global-offensive)

**AimDetect (Liu et al., DSN 2017; server-side; CS 1.6 and CS:GO)**
- Core finding: aimbots resemble excellent players in the metrics existing detectors use. The real task is to separate aimbots from excellent players, not from average ones — [AimDetect paper](https://www.eecis.udel.edu/~hnw/paper/dsn17a.pdf)
- Seven features, written in a DSL of operations `{VAL, AVG, STDV, COUNT, TIME, ELAPSE}` over event records:

  | Feature | Definition |
  |---|---|
  | F1 | Aim divergence when an opponent comes into sight. A threshold of 0.994 was used; the exact formula is garbled in the extracted text. |
  | F2 | Suspiciousness of critical hits: the negative average index of the first headshot hit within each kill, rewarding first-hit headshots. More than 90% of aimbots lock the head by default. |
  | F3 | Ratio of hits made while the attacker is moving. Moving hurts accuracy, and honest players tend to stand still. |
  | F4 | Time to kill, `ELAPSE(ONSEE(i,j), KILL(i,j))`: the negative ratio of kills with TTK below a threshold of about 2 s. The only feature used in prior work. |
  | F5 | Local impact ranking: kills / opponents spawned since joining, ranked among current players. |
  | F6 | Has killed an opponent behind an obstacle. About 45% of excellent players vs 14.9% of aimbots; this is a **negative** signal for cheating. |
  | F7 | Ratio of deaths in special cases: killed by someone not in their sight, or dying in fights longer than 2 s. Cheaters are reckless. |

  Source: [AimDetect paper](https://www.eecis.udel.edu/~hnw/paper/dsn17a.pdf)
- Architecture is a cascade, run from a server plugin (event monitor → feature extraction → admin policy) and invoked at every kill event:
  - Stage 1, the Performance-Oriented Detector, uses F2, F4 and F5 in a one-class classifier trained on aimbots plus excellent players.
  - Stage 2, the Behaviour-Oriented Detector, checks whether an "excellent" player also behaves skilfully.
  - Decisions wait for at least pk = 10 kills and pd = 5 deaths.
  - Result: almost all aimbots caught, at an FPR as low as 0.7%.
  - [AimDetect paper](https://www.eecis.udel.edu/~hnw/paper/dsn17a.pdf)
- Bait-target (honeypot), used to get ground truth:
  - after a kill, spawn an invisible target above the victim at height h = tan(θ) · dist.
  - aimbots fire their inertial post-kill shots at it.
  - only 0.8% of honest players' inertial shots hit it.
  - 3.6–4.8% of kills have no inertial shots, and about 80% of kills are followed by 2–7 shots.
  - The authors say it is evasion-prone long term but good for collecting labels.
  - [AimDetect paper](https://www.eecis.udel.edu/~hnw/paper/dsn17a.pdf)

**Newer academic work**
- XGuardian (USENIX Security 2026) is a server-side detector that uses only pitch and yaw sequences to build temporal aim-trajectory features. It reports high detection and low overhead across games, is explainable, and releases its code and datasets — [XGuardian, USENIX Sec 2026](https://www.usenix.org/conference/usenixsecurity26/presentation/zhang-jiayi); [arXiv 2601.18068](https://arxiv.org/abs/2601.18068v1)
- A 2026 arXiv paper on server-side DL/ML aimbot detection from demo files uses position deltas, yaw/pitch, aim velocity, shot count and distance to target. Its finding is that sequence modelling (temporal context) is critical to minimising false accusations — [arXiv 2607.04336](https://arxiv.org/pdf/2607.04336)
- BotScreen (USENIX Sec 2023) argues server-side DL doesn't scale and moves the model into a client TEE. Out of scope, but it notes the cost trade-off — [BotScreen paper](https://softsec.kaist.ac.kr/%7Esangkilc/papers/choi-usenix23.pdf)

### Inferences
- The DayZ server sees enough for several checks:
  - shot events, via `EEFireDamage`/`OnFire` hooks and `Weapon_Base` fire events.
  - hits, through `EEHitBy` with the component, ammo, distance and source.
  - aim direction (`GetAimingAngleUD/LR`, head orientation) at tick rate.
- Concrete checks for DRP_Admin:
  1. Hit distance > weapon max range, or a hit with no LOS from the shooter's head to the hit position at the rewound time (Rust-style).
  2. Shots-fired vs magazine/ROF: more hits than rounds fired, or an interval below 60/RPM. This is deterministic.
  3. VACnet-style shot window logging: store yaw/pitch deltas from -0.5 s to +0.25 s around each shot, for offline review or scoring. Flag "snap then stop": a large angular velocity followed by near-zero velocity right on a hit.
  4. AimDetect-style per-session stats as low-weight signals: first-hit headshot ratio, TTK from first visibility, hits while moving, kills behind obstacles (a negative signal).
  5. A bait-target honeypot (invisible, non-networked to honest clients) is not workable in DayZ without spawning an entity every client receives, so it is likely not portable.
- Statistical aim signals should go to a human review queue, not to automatic punishment (see Q6).

### Gaps
- No primary source gave numeric snap-angle thresholds or reaction-time cut-offs used in production. VACnet's exact architecture is not public.
- The AimDetect F1 formula could not be cleanly extracted from the PDF.

## Q5. Inventory / economy / spawn validation (Arma infiSTAR, BattlEye filters, Rust build checks)

### Takeaway
The Arma-era approach is **whitelist the legitimate creation paths, and log and kick everything else**:
- filter `createVehicle` / `publicVariable` / `remoteExec` / `setVariable` by class or variable name with exceptions.
- check that vehicles and items exist in server-side whitelists.

In DayZ the server is authoritative for spawning, so the equivalent is auditing item creation, transfer and deletion against expected sources.

### Cited Findings
- BattlEye `createvehicle.txt` can log and/or block every `createVehicle` / `createUnit` call by class name. `publicvariable.txt` filters public-variable broadcasts the same way. Example: `5 "HMMWV_" !"HMMWV_Ambulance"` kicks on any HMMWV class except the ambulance — [Bohemia forums event logging](https://forums.bohemia.net/forums/topic/131085-introducing-server-side-event-loggingblocking/?tab=comments); [EpochMod BE filters guide](https://epochmod.com/forum/topic/29736-all-you-need-to-know-about-be-filters-but-were-too-lazy-to-google/)
- Default filters are aggressive and flag legitimate mods, so admins have to iterate on exceptions from the logs. This is a known false-positive cost — [rayswaynl WASP BattlEye taxonomy](https://github.com/rayswaynl/a2waspwarfare/wiki/BattlEye-Filter-Setup-And-OA-Taxonomy)
- infiSTAR's advertised server checks (vendor bullets, no technical detail): vehicle lifting checks, vehicle and weapon whitelist/blacklist, and a deeper file scan than the built-in antihacks — [infiSTAR site](https://infistar.de)
- Community posts show infiSTAR rules are numbered (`#0`, `#1` reference the filter line) and include createVehicle logging or kicking by class — [EpochMod infiSTAR thread](https://epochmod.com/forum/topic/12576-need-help-with-infistar)
- Rust build checks block deployables placed inside rocks or foundations, clipping LOS, and terrain/vehicle overlap. Level 1 only adds violations; level 2 refuses placement — [Rust Console Edition antihack docs](https://rust-console-edition.gitbook.io/community-servers/commands/moderation/antihack)

### Inferences
- For DayZ, the transferable patterns are:
  - (a) a class whitelist/blacklist for items appearing in player inventories (admin-only and dev items).
  - (b) a provenance log: every `EEItemLocationChanged` / `OnStoreLoad` / `CreateInInventory` with source tags, so spawned-from-nowhere items are detectable.
  - (c) rate checks on economy actions (trader sells per minute, item count deltas per minute).
  - (d) Rust-style placement validation for base building.
- The BE restriction-digit ladder is a compact way to express per-rule actions (log / alert / kick) in config.

### Gaps
- No authoritative technical documentation of infiSTAR's Arma 3 server-side checks was found; it is closed-source and the site has only marketing.
- No sourced economy/dupe-detection algorithms from other games were found in this pass. MMO bot-detection literature, mentioned in AimDetect's related work (self-similarity of bot behaviour), was not explored.

## Q6. Statistical systems (FairFight, VACnet), false-positive control, human review, evidence

### Takeaway
Statistical server-side systems flag outliers against the population and cross-check them against hard server-side events. The proven false-positive control is **human review before punishment**. VACnet only submits cases to Overwatch jurors, and their verdicts become training data. Evidence is replay or demo windows plus feature snapshots.

### Cited Findings
- FairFight (i3D.net; vendor description) combines:
  - statistical analysis comparing each player to population averages.
  - server-side event checks of in-game conditions.
  - It "takes action when both approaches correlate to cheating" and does not scan player machines.
  - [i3D FairFight page](https://www.i3d.net/anti-cheat-software)
- FairFight enforcement options include warn, kick, suspend (temporary) and ban (permanent, possibly cross-title), and repeat misbehaviour earns harsher penalties. No thresholds are published — [i3D FairFight page](https://www.i3d.net/anti-cheat-software); [i3D server vs client comparison](https://www.i3d.net/ban-or-not-comparing-server-client-side-anti-cheat-solutions)
- Server-side anticheats look for gameplay anomalies, flagging exceptionally well playing players for further inspection — [i3D server vs client comparison](https://www.i3d.net/ban-or-not-comparing-server-client-side-anti-cheat-solutions)
- Criticism (anecdotal forum post): statistics-only detection was quickly beaten by cheats that use only partial advantages, such as ESP without aim tracking — [Unreal Engine forum](https://forums.unrealengine.com/t/epic-hack-detection-and-large-studios/104868/12)
- VACnet's human review loop:
  - VACnet picks suspects (plus random matches) and submits them to Overwatch, where human jurors review anonymised 8-round demos.
  - Verdicts retrain the model.
  - Conviction rate on human-reported cases was 15–30%; on VACnet-submitted cases, 80–95%.
  - "The model flags. Humans decide."
  - [Edgegap deep dive](https://edgegap.com/blog/anti-cheat-deep-dive-counter-strike-global-offensive); [Harvard D3 case](https://d3.harvard.edu/platform-rctom/submission/valve-using-machine-learning-and-deep-learning-to-catch-cheaters-on-csgo-794-words/)
- Evidence logging patterns:
  - Grim stores per-flag verbose binary data.
  - Vulcan writes separate alert and punishment log files and gives staff a click-to-inspect alert.
  - BE logs the matching rule index.
  - AimDetect has a dedicated "admin policy" module that applies operator-chosen responses.
  - [GrimAC Check.java](https://raw.githubusercontent.com/GrimAnticheat/Grim/2.0/common/src/main/java/ac/grim/grimac/checks/Check.java); [Vulcan config gist](https://gist.github.com/freppp/6f669d666835011f3661025c2d9533e2); [EpochMod BE filters guide](https://epochmod.com/forum/topic/29736-all-you-need-to-know-about-be-filters-but-were-too-lazy-to-google/); [AimDetect paper](https://www.eecis.udel.edu/~hnw/paper/dsn17a.pdf)
- Ubisoft acquired Gameblocks (server-side cheat detection) in 2021, for R6 Siege — [TechTimes](https://www.techtimes.com/articles/258801/20210406/ubisoft-buys-gameblocks-fight-game-cheating-practices-server.htm)

### Inferences
- For DRP_Admin, write each flag as an events.jsonl record:

  ```
  {t, player, check, addedVL, totalVL, buffer, evidence: {positions[], aimDeltas[], ping, serverFPS, vehicle, stance}}
  ```

- The Electron app then turns these into an admin review queue that shows the last N seconds of the movement/aim ring buffer as a mini replay (top-down path plus aim-angle trace).
- Admins confirm or dismiss, and the labels feed threshold tuning: the VACnet/Overwatch loop on a small scale.
- Recommended ladder:
  1. silent log.
  2. staff alert (throttled).
  3. setback / cancel (deterministic checks only).
  4. kick (deterministic, high VL).
  5. ban only after human review, or for 100%-certain deterministic impossibilities (e.g. hit through a solid wall at a rewound time, item class that can't legitimately exist).
- FairFight's "correlate two independent signals before acting" is a cheap false-positive reducer: require a statistical flag and a deterministic anomaly before escalating.

### Gaps
- FairFight's actual metrics, model and thresholds are not public. Only vendor descriptions were found.
- Riot Vanguard is client/kernel side. No source was found describing a Riot server-side statistical model, so it was not covered.
- No source documents CS2 Overwatch's current state (2026) or VAC Live's features beyond the Edgegap summary.

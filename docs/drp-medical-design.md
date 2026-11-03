# DRP_Medical — design

Written 2026-11-01, revised twice the same day: first after an independent review against `P:\scripts`, then after
the Terje-Medicine study. Decision (user, 2026-11-01): **we build our own**; ACE3 and the Terje mods are references
to read and work from, not code to reuse.

Sources: the ACE3 digest (`reports/ACE3 study.md`, `research_notes/ACE3 study/`) for the mechanics we want; the
Terje study (`reports/Terje Medicine and Radiation study.md`, `research_notes/Terje study/`) for how a shipped DayZ
medical mod solves death, sync, storage and the HUD; the vanilla survey
(`research_notes/DRP_Medical/vanilla_medical_survey.md`) for what DayZ already does and where the hooks are.
Conventions follow DRP_Factions and DRP_Admin (`docs/drp-admin-plan.md`).

---

## 0. Goal and principles

DRP_Medical gives DRP a medical game with depth comparable to ACE3's: wounds that differ by type, size and place,
bandages that work differently on each, tourniquets, a window to save a dying player instead of instant death,
medics who can read vitals and do things others cannot, and drugs that are decisions rather than resets.

Principles:

1. **Build on vanilla, do not replace it.** DayZ already has Health / Blood / Shock, shock-driven unconsciousness,
   bleeding sources with particles and HUD badge, broken legs with splints, a modifier framework, wound infection and
   disinfection, blood types and transfusions, CPR and a defibrillator with an irregular-pulse state. Every one of
   these stays the source of truth where it exists. We add a **wound layer** that decides how much bleeding there is
   and what closes it, a **pain** value, a **cardiac arrest** window (the *Incapacitated* state, §3.2; "arrest" in
   field and function names means that state), and the actions, items and UI around them.
   Terje-Medicine proves this layering works at scale (22 modifiers, 98 records on top of vanilla).
2. **ACE3 and Terje are specifications.** ACE3 is GPLv2, Terje is CC BY-NC 4.0; we take their models, numbers and
   techniques and write Enforce from scratch. No ACE or Terje code, icons, sounds or models.
3. **Everything tunable from JSON** in `$profile:DRP_Medical/`, edited from the Admin Tool like Factions, with
   defaults written on first start.
4. **Server authority.** Wounds, bleeding, pain, arrest and treatments are decided on the server. Clients get their
   own state for the HUD and menu; a medic gets a patient's state only while examining.
5. **Vanilla parity as the floor.** A solo player with one bandage must survive what they survive today. Depth comes
   from what happens around that: bandage quality, reopening, tourniquets, the arrest window, drugs and medics.
6. **DRP_Medical owns the player's medical state and the engine budgets** (§1.8). Later modules (radiation,
   chemical, traits) register with it instead of modding PlayerBase themselves.
7. **Ship in phases that each play well on their own.**

Not in scope for v1: diseases (vanilla's are kept), hunger/thirst, temperature, sleep and mental state, medical AI,
SpO2. Radiation and gas are later modules on the extension model (§1.8).

---

## 1. Model

### 1.1 Body regions

Six regions, as in ACE: `HEAD, TORSO, ARM_L, ARM_R, LEG_L, LEG_R`. Vanilla damage zones map onto them: Head and
Brain → HEAD; Torso → TORSO; LeftArm + LeftHand → ARM_L (same for right); LeftLeg + LeftFoot → LEG_L (same for
right). Hands and feet are folded into the limb so a region has one tourniquet, one fracture and one bandage target.
This is the deliberate difference from Terje, whose wounds are global counters with no place.

### 1.2 Wounds

A wound record is `[type, size, state, count, age]`:

| Field | Values |
|---|---|
| type | `CUT` (blades, glass, lacerations), `PUNCTURE` (bullets, bites, stabs, shrapnel), `BLUNT` (fists, blunt weapons, falls, vehicles, bullets stopped by armour), `BURN` (fire) |
| size | `MINOR 0`, `MEDIUM 1`, `LARGE 2` |
| state | `OPEN` (untreated; bleeds if the type bleeds), `BANDAGED` (closed, may reopen, heals in time), `STITCHED` (closed for good, heals in time) |
| count | identical wounds merged, 1–15 |
| age | seconds in the current state (self-closing, healing, reopening) |

Four types instead of ACE's nine: players never see the difference between an avulsion and a laceration, but they do
see "this bandage is poor on punctures". Rates per wound from `wounds.json` (blood units per second; vanilla's one
torso source is 20/s and a player has 5000; Terje's stab wound is 12/s):

| type | bleed/s MINOR / MEDIUM / LARGE | pain MINOR / MEDIUM / LARGE | infection chance when bandaged |
|---|---|---|---|
| CUT | 2 / 5 / 9 | 0.05 / 0.10 / 0.20 | 0.05 |
| PUNCTURE | 3 / 7 / 12 | 0.10 / 0.25 / 0.45 | 0.10 (bites 0.30) |
| BLUNT | 0 / 0 / 1 | 0.10 / 0.25 / 0.40 | 0 |
| BURN | 0 / 0 / 1 | 0.15 / 0.30 / 0.50 | 0.15 |

Region multipliers as vanilla's flow modifiers: HEAD and TORSO ×1.0, arms and legs ×0.6. Total bleed = Σ over OPEN
wounds, × vanilla's low-pressure scale (0.3 at 2500 blood → 1.0 at 4000), so a dying player bleeds slower, as now.

Scale check (torso, full blood): 5.56 → one LARGE puncture, 12/s plus the hit's own 100 blood; 5000 → 2500 in about
200 s (vanilla with one source: 165 s). 7.62x54 → two LARGE punctures, 24/s, about 100 s. A BandageDressing closes a
LARGE puncture in two uses (§4.1), roughly 6 s of bandaging. Vanilla parity, worse only for the heaviest calibres.

### 1.3 Healing, self-closing and reopening

- **MINOR wounds self-close** after `minorSelfCloseSeconds` (600) in `OPEN` → removed.
- **BANDAGED and non-bleeding OPEN wounds heal**: removed after `healSeconds` per size: MINOR 600, MEDIUM 1800,
  LARGE never (needs a stitch). `STITCHED` wounds are removed after 300 s.
- **Reopening** (`advancedBandages = reopen`): on bandaging, roll the bandage's reopen chance for that wound type;
  if it hits, the wound returns to `OPEN` after `random(min, max)` seconds unless stitched or healed first.

### 1.4 Per-region state

```
region[i] = {
  wounds[]          up to 8 distinct records (type×size×state); identical ones merge by count
  tourniquetAge     -1 none, else seconds since applied
  fracture          0 none, 1 fractured, 2 splinted      (legs mirror vanilla m_BrokenLegState; arms are new)
}
```

### 1.5 Player-level state

| Value | Owner | Notes |
|---|---|---|
| Health, Blood, Shock | vanilla engine | unchanged meaning |
| pain 0..1 | DRP_Medical | Σ wound pain (OPEN full, BANDAGED ×0.5, STITCHED 0) + fractures (0.3 each, 0.1 splinted) + tourniquet pain (after 120 s, +0.001/s), clamped |
| painRelief 0..1 | DRP_Medical | Σ active drug relief × effect curve; perceived pain = max(0, pain − painRelief) |
| drugs[] | DRP_Medical | `[drugId, ageSeconds, dose]`, §4.4 |
| arrestRemaining | DRP_Medical | −1 none, else seconds left |
| arrestHits | DRP_Medical | finisher hits taken during this arrest |
| arrestCooldown | DRP_Medical | seconds until a new arrest is allowed (a knockout inside it is death) |
| bleedoutEpisode | DRP_Medical | true after a bleed-out arrest until Blood ≥ `bleedoutResetBlood` (3000) |
| triage 0..4 | DRP_Medical | none / minimal / delayed / immediate / deceased, set by a medic |
| log[] | DRP_Medical | last 12 treatment lines `[ageSeconds, text]` |
| heartRate, bloodPressure | derived | §3.3 |

### 1.6 Persistence: self-describing records

`DRPM_Patient` is saved in `PlayerBase.OnStoreSave/OnStoreLoad` after `super`, as a **named record block** (the
Terje pattern): begin marker, record count, then per record `name (string), type tag (int), value`, end marker.
Types: int, float, bool, int array, float array, string. The ledger is one int array per region (`r0`..`r5`, each
`[tourniquetAge, fracture, woundCount, (type,size,state,count,age)…]`), drugs one float array, the scalars by name.
On load, unknown names are skipped and missing names take defaults, so **adding or removing a stat never needs a
wipe**; only the markers and the record encoding are fixed. A missing block (character from before the mod) loads as
"no wounds". All times are elapsed or remaining seconds, never server time. On load with `arrestRemaining ≥ 0` the
arrest side effects are re-applied (§3.2).

Death and respawn: a respawn is a new `PlayerBase`, so the reset is implicit. `EEKilled` writes the final log line
with the cause. Vanilla kills a character that logs out unconscious (`MissionServer.HandleBody`), so **logging out
in arrest is death**; the log says so.

### 1.7 Sync

- **Owner**: a compact snapshot by RPC whenever the ledger changes and at most every 0.5 s (`DRPM_RPC_SELF`); the
  HUD and the menu read it. No net-sync variables carry the ledger.
- **Everyone**: one `RegisterNetSyncVariableInt("m_DRPM_Flags")` with the bits other clients need about any player:
  tourniquet per region (6), arm fracture (2), in arrest (1), triage (3), visible traits (3, reserved) — for
  third-person visuals, target-action conditions and the medic's quick look.
- **Medic**: on Examine the server sends the patient snapshot (`DRPM_RPC_PATIENT`), refreshed while that player's
  menu is open on this target.
- **Transport**: `DRPM_Net` = DRP_Factions' `DRPF_Net` pattern (null-target `ScriptRPC`, compact JSON in 900-char
  chunks, handled in `DayZGame.Event_OnRPC`).

### 1.8 Engine budgets and the extension model

The player entity has hard ceilings that every mod on the server shares. What is known (2026-11-01):

| budget | ceiling | vanilla uses | our mods use | DRP_Medical takes |
|---|---|---|---|---|
| net-sync variables on PlayerBase | 32 (reported by modders; not in the scripts) | 24 + 1 (EntityAI) | 3 (DRP_Industry: `m_DRPIStage`, `m_DRPIBlind`, `m_DRPIBarrelAction`); the other ten mods that touch PlayerBase register none | 1 (leaves 3) |
| bleeding-source bits | 32 | 32 | 0 | 0 (vanilla sources reused as visuals) |
| modifier sync bits (`m_SyncedModifiers`) | 32 | 6 | 0 | 0 |
| agents (`eAgents`) | 32 | 8 | 0 | 0 in v1 |
| notifiers (`eNotifiers`) | 64 | 15 | 0 | 0 (HUD badges do not use notifiers, §6.1) |
| save record | practical blob size | — | — | one named block, ~200 bytes typical |

DRP_Medical owns these for medical purposes and exposes a registration API in `3_Game` so later modules add to it
instead of modding PlayerBase: `DRPM_Registry.RegisterWoundType(id, bleed[3], pain[3], infection)`,
`RegisterDamageType(id, matcher, thresholds, mix)`, `RegisterTrait(id, hooks)`, `RegisterBadge(id, icon, style,
colourRule)`, `RegisterAreaType(id)` (scriptable areas on the Terje pattern: inner/outer radius, power, height band,
server-side grid query, spawned from a profile XML), `RegisterAgent(id, growth, potency, routes, cures)` on top of
vanilla's agent pool. Costs per extension: a wound type, a trait and an area type cost nothing in the table; a
condition that needs a client overlay costs one modifier sync bit; a new pathogen or radiation costs one agent bit.
Radiation and poison gas are designed as the first such modules (Terje's zone, buffer, sickness-level and
clothing-protection model is the template), after v1.

---

## 2. Damage → wounds

### 2.1 Hook

`modded class PlayerBase { override void EEHitBy(...) }` on the server, after `super.EEHitBy` (vanilla bleeding
bits, shock, broken legs and the admin log have run). We read `damageResult.GetDamage(dmgZone, "Health")`, the ammo
class, `source` and the zone, and call `DRPM_Damage.Apply(player, region, damageType, fraction, source)` with
**`fraction = healthDamage / 100`** regardless of zone (zones have different max health: head 33, torso 100, legs
125; normalising to 100 keeps a 9x19 at 0.4 everywhere, and the head's own ×2 transfer coefficient already makes
head hits worse).

### 2.2 Damage type

From `wounds.json` `damageTypes`, matched in order on the ammo class name (prefix), then the CfgAmmo `type`
param, then the source:

| damageType | matched by | wound mix (weights) | size × |
|---|---|---|---|
| `bullet` | ammo `Bullet_*` | PUNCTURE 1.0 | 1.0 |
| `shotgun` | `Bullet_12Gauge*` | PUNCTURE 0.7, CUT 0.3 | 0.8 |
| `blade` | melee ammo of knives, axes, machetes (list) | CUT 0.8, PUNCTURE 0.2 | 1.0 |
| `blunt` | MeleeFist*, MeleeDamage, bats, pipes, `TransportHit` | BLUNT 1.0 | 1.0 |
| `bite` | source `IsZombie()` or `IsAnimal()` | infected: BLUNT 0.4, CUT 0.3, PUNCTURE 0.3; animals: CUT 0.7, PUNCTURE 0.3 (infection 0.30) | 0.7 |
| `fall` | `FallDamage` | BLUNT 1.0 | 1.0 (leg fracture stays vanilla) |
| `fire` | `FireDamage`, burning | BURN 1.0 | 1.0 |
| `explosion` | grenade / landmine ammo | PUNCTURE 0.5, CUT 0.3, BURN 0.2, spread over 2–4 regions | 0.9 |
| `unknown` | anything else with Blood damage > 0 | CUT 1.0 | 0.8 |

**Stopped by armour** (Terje's hematoma rule, done with vanilla data): for `bullet` and `shotgun`, compare the
applied Health damage with the ammo's raw `DamageApplied Health`. If `applied / raw < armourStopRatio` (0.5) the
clothing's armour stopped it: the hit becomes `blunt` at the applied fraction (a bruise under the plate), and the
head gets a MEDIUM BLUNT at least (a ringing helmet). Vanilla clothing armour is already in the applied damage, so
no per-item protection table is needed.

### 2.3 Wound count and size

`thresholds: [[fraction, wounds], …]`, interpolated; the integer part is guaranteed, the fractional part is a
probability of one more wound:

| damageType | thresholds | notes |
|---|---|---|
| bullet | `[[1.5, 2], [0.8, 1], [0, 1]]` | one wound up to 7.62x39; two from .308 / 7.62x54 |
| shotgun | `[[1.0, 3], [0.35, 1], [0, 1]]` | |
| blade | `[[0.3, 1], [0, 1]]` | |
| blunt | `[[1.0, 2], [0.2, 1], [0.05, 0.5], [0, 0]]` | a fist (0.10) is a 50–100 % chance of a MINOR BLUNT |
| bite | `[[0.3, 2], [0.15, 1], [0, 0]]` | common infected (0.05–0.10) → 33–67 % chance of one wound, mostly a MINOR CUT that self-closes |
| fall / fire | `[[0.5, 1], [0, 0.5]]` | |
| explosion | `[[1.0, 4], [0.3, 2], [0, 1]]` | |

Each wound: `dmg = fraction / wounds × random(0.9, 1.1) × type size multiplier`; `size = LARGE if dmg > 0.5,
MEDIUM if > 0.25, else MINOR`.

### 2.4 Side effects on vanilla (verified against `P:\scripts`)

- **Vanilla bleeding sources stay as the visual.** After `Apply`, the region's vanilla bleeding bit is kept in sync
  with "region has an OPEN wound with bleed > 0". Three vanilla behaviours are neutralised:
  - **Vanilla blood loss off**: `BleedingSourcesManagerServer.SetBloodLoss(true)` (the parameter means *disable*);
    the manager is per character and deleted in `EEKilled`, so set it in `PlayerBase`'s server init
    (`OnStoreLoad` and the first `EEHitBy`).
  - **No vanilla infection roll on removal**: override `RemoveBleedingSource(int bit)` (`override protected`) to
    skip the item/40 % roll; infection is decided in `DRPM_Treatment`.
  - **No vanilla self-close**: override `BleedingSource.OnUpdateServer` so managed sources never expire.
  `DRPM_Patient.Tick` drains Blood from the ledger instead.
- **Vanilla bandage actions redirected.** `ActionBandageBase.ApplyBandage` → `DRPM_Treatment.Bandage(patient,
  region, item)`; `ActionBandageSelf/Target.ActionCondition` → `IsBleeding() || m_DRPM.HasOpenWound()`. The region
  is the one chosen in the menu, else the worst-bleeding region. Stitching gets its own `DRPM_ActionStitchSelf/
  Target` (vanilla `ActionSew*` extend the bandage base and require bleeding).
- **Fractures**: legs stay vanilla, mirrored into the ledger for pain. Arm fractures are new (Phase 3): a LARGE
  BLUNT or PUNCTURE wound on an arm rolls `armFractureChance` (0.5); a fractured arm drops two-handed weapons from
  hands and doubles aim sway; the vanilla `Splint` splints it through a new action; heals after
  `armFractureHealSeconds` (1800) splinted.
- **Infected bites** add vanilla `WOUND_AGENT` with the wound's infection chance when bandaged with a dirty item;
  disinfecting first (vanilla modifier) zeroes ours too.

### 2.5 Fatal hits: the indestructible player

Vanilla kills four ways: engine Health 0 (same engine event as the hit), blood under 2500 (`BleedingCheckMdfr`),
car-crash `SetHealth(0)`, unconscious in water. There is no pre-damage hook, and `EEKilled` fires in the same event
as `EEHitBy`, so a Health floor cannot catch a one-shot kill. The engine does, however, honour
**`SetCanBeDestroyed(false)`** (a vanilla native on every object, `object.c:1030`, used by vanilla only in the diag
menu); Terje-Medicine's coma runs on it in production. So:

- While a player is **alive**, the server keeps `SetCanBeDestroyed(false)`. A hit that takes Health to 0 no longer
  kills; `EEHitBy` sees Health ≤ 0 and makes the player incapacitated (§3.2). Bleed-out, crash and drowning deaths
  go through the same gate: `BleedingCheckMdfr.ActivateCondition` is overridden to incapacitate instead, and the
  vehicle and drowning `SetHealth(0)` calls land on an indestructible player, where our tick turns them into
  incapacitation as well. **Full control of death**: nothing in the game kills a player except our own `Die`.
- **Death is always ours**: `DRPM_Patient.Die(cause)` sets `SetCanBeDestroyed(true)`, then `SetHealth("", "", 0)`,
  then logs; the vanilla death screen follows. Causes: countdown over, finisher hits, bleed-out below
  `bleedoutDeathBlood`, gave up, headshot (if enabled), incapacitated again during the cooldown, admin.
- **Headshots**: by default a headshot incapacitates like any other hit (the user wants every death to go through
  the countdown). `headshotsKill` (false) makes a Brain-zone hit with applied damage ≥ 1.0 fraction call
  `Die("headshot")` at once for servers that want it.
- **Recovery repairs zones**: a character whose zone health sits at 0 dies later from the zone, so `Revive`
  calls `SetFullHealth()` and restores the global Health, Blood and Shock values (Terje's
  `SetPlayerHealthMaxFatalZones`).
- **Finishers**: after `incapGraceSeconds` (3) any hit counts (`incapFinisherMode` 0 any / 1 players only / 2
  headshot only / −1 off); `incapFinisherHits` (3) kills, so an incapacitated player can be executed rather than
  left to the countdown.
- **Cooldown**: `incapCooldownSeconds` (1800) after a revive; incapacitated again inside it is death, so a player
  cannot be downed and revived in a loop.

| setting | default |
|---|---|
| `fatalInjuries` | `incapacitate` (`always` = vanilla death, `incapacitate`, `never` = only the countdown and bleed-out kill) |
| `headshotsKill` | false |
| `incapGraceSeconds` / `incapFinisherMode` / `incapFinisherHits` | 3 / 0 / 3 |
| `incapCooldownSeconds` | 1800 |

### 2.6 Phase 0 results (2026-11-01, test server 2402, log in `research_notes/DRP_Medical/phase0_medical_log.txt`)

All three engine questions answered yes, on the DayZDiag server with every DRP mod loaded:

| question | result |
|---|---|
| Does an indestructible player survive a lethal hit, with `EEHitBy` still firing? | **Yes.** Five lethal falls (`FallDamageHealth` 100 on global Health): `EEHitBy` fired with Health 0, the player stayed alive and unconscious, `EEKilled` never fired. Health sat at 0.2–0.3 (regen) with both legs at 0.9 until repaired. |
| Does `SetHealth("", "", 0)` kill an indestructible player? | **No.** Two explicit DRP_Admin Kill commands (19:50:33, 19:50:40) set Health to 0 and the player dropped unconscious but stayed alive; no `EEKilled`, and no `EEHitBy` either (the engine kill is not a hit, so our tick must watch Health ≤ 0 as well). DRP_Factions' respawn-from-unconscious kill at 19:49:41 behaved the same; the character died only after our release three seconds later. |
| Does `SetFullHealth` repair zones that sat at 0? | **Yes.** Legs 0.9 → 125, torso 94 → 100; then global Health/Blood/Shock set to 50/4000/100 and the player got up. |
| Does Esc → Respawn still kill after the flag is released? | **Yes.** `OnClientRespawnEvent` → release → vanilla kill → `EEKilled` → Factions spawn chooser → new character armed on connect. |

Measured damage facts for `wounds.json`:

- Applied Health damage = raw `DamageApplied` × zone armour × zone transfer coefficient, exactly as the config says:
  infected short attack 6.5, long attack 8.5; legs take ×0.9 (leg armour against infected); global Health takes
  ×1.0 from the torso, ×0.25 from a leg, ×0.1 from an arm. So the design's `fraction = healthDamage / 100` works
  from the per-zone figure, and bullet fractions follow from the config (9x19 0.4, 5.56 and 7.62x39 1.1, .308 and
  7.62x54 1.5) before clothing armour.
- Falls arrive as **two** `EEHitBy` calls with an empty zone, damage type 4 (`DT_CUSTOM`), source = the player:
  `FallDamageHealth` (global Health; 40.6 from a medium fall, 100 from a high one, legs to 0.9 = broken) and
  `FallDamageShock` (Shock only, up to 100). `damageResult.GetDamage("", "Health")` returns the global amount.
  Classify on the ammo name, count only the Health call.
- The per-zone Blood figure in `TotalDamageResult` is the zone's own 100-point blood pool, not a blood-loss number;
  ignore it.
- DRP_Admin's heal and kill both bypass the medical layer: heal sets full health (no effect on the ledger until the
  §7 inbox command exists), kill is the engine `SetHealth(0)` and is blocked while the flag is set.

Interaction found: **DRP_Factions** kills an unconscious character itself when the player picks Respawn
(`DRPF_Request.RESPAWN_FROM_UNCON` → `SetHealth(0)`); on an indestructible player that call is a no-op and the
vanilla `OnClientRespawnEvent` path, where our release sits, does the kill. Harmless, but Factions should call
`DRPM` to release first so the log attributes the death correctly (Phase 2).

---

## 3. Simulation

### 3.1 Tick

`DRPM_Patient.Tick(dt)` every 1 s per player from one server `CallLater` loop in `DRPM_Manager` (Terje ticks one
modifier per scheduled tick round-robin for the same reason: spread the work). Bleed → Blood; pain; tourniquet pain
and limb damage; drug curves; arrest countdown and cooldown; self-close, heal and reopen timers; dirty-flag → RPC.
Players with nothing in the ledger are skipped after one tick.

### 3.2 Incapacitated (the state that replaces death)

User's spec (2026-11-01): *when you die you collapse and the screen goes dark, but instead of the death screen you
are "Incapacitated" with a countdown: how long someone has to revive you with a defibrillator.*

**Entry**: Health ≤ 0 on an indestructible player (§2.5: any hit, headshot included unless `headshotsKill`),
bleed-out (Blood < 2500 while `bleedoutEpisode` is false), car-crash or drowning kill, or an overdose with
`overdoseArrest`. On entry: `arrestRemaining = incapSeconds (240) × random(0.9, 1.1)`, `arrestHits = 0`, Shock → 0
(vanilla's unconscious command: the player collapses, drops the hands item, voice off), `SetPulseType(IRREGULAR)`
(vanilla then refuses to wake them and stops shock refill; vanilla Check Pulse says "irregular"), Health held at
`arrestHealthFloor` (10), `bleedoutEpisode = true` if from bleed-out, flag bit set for everyone (§1.7), log line.
While incapacitated the wounds keep bleeding. On reconnect with `arrestRemaining ≥ 0` the same side effects are
re-applied in `OnStoreLoad`.

**What the player sees** (§6.4): the vanilla unconscious black-out, and over it our overlay: **INCAPACITATED**, and
underneath it **"You will die in 3:52!"** counting down (user's wording), then a smaller line **"Status: Critical"**.
No death screen. **Giving up is the
normal Esc → Respawn** (user's spec): vanilla enables the Respawn button while unconscious, and incapacitated is
vanilla-unconscious underneath, so nothing new is needed on the client. Respawn goes where it goes today: the
DRP_Factions spawn chooser (random / home / outpost, kit) when the player has a faction or a personal flag, else the
vanilla respawn. On the server, respawn kills the character through `MissionServer.OnClientRespawnEvent`, which an
indestructible player would survive, so a modded `OnClientRespawnEvent` (and `HandleBody` for a disconnect) calls
`DRPM_Patient.Die("respawn")` first, which releases the flag and logs the cause.

**The end**: the countdown reaches zero, finisher hits (§2.5), Blood < `bleedoutDeathBlood` (1800), or Esc →
Respawn → `Die(cause)`. The vanilla death screen is suppressed; the same overlay changes in place (§6.4): the
countdown line hides, the status line reads **"Status: Dead"** and a **Respawn** button appears (user's spec
2026-11-02: one screen, nothing moves, the text just changes).

**Revive**: the vanilla **`Defibrillator`** on the chest (3 s vanilla action, needs a charged battery; our
`DischargeServer` override calls `Revive` when the target is incapacitated and otherwise leaves vanilla's behaviour
as it is). Two helpers that do not revive but buy time: **CPR** (vanilla +5 Shock per second; our override freezes
the countdown while CPR is in progress and adds `cprBonusSeconds` (30) per completed 15 s cycle, capped at the
starting time) and **epinephrine** (adds `epinephrineBonusSeconds` (60) once per incapacitation). Whether CPR alone
can also revive is a setting, `cprCanRevive` (false): with it on, each cycle rolls `cprSuccessChance` (0.3), the
ACE behaviour.

`Revive`: pulse REGULAR, zones repaired (§2.5), Health = max(Health, 15), **Shock set to 30** (the player wakes
through the vanilla refill in about 20 s whatever drugs did), flag bit cleared, cooldown started, log line
"Revived by <name> (defibrillator)". Blood is **not** restored: below 3000 vanilla's `ShockDamageMdfr` knocks the
player out again within a minute, so a saline bag or transfusion is the real rescue and the defibrillator only
restarts the heart. `bleedoutEpisode` clears when Blood ≥ `bleedoutResetBlood` (3000).

**Defibrillator availability** decides how often revives happen; it is a vanilla item (hospital and medical spawns,
needs a 9V battery) and its spawn count in `types.xml` is the server's knob. Later modules can add a cheaper
"field defibrillator" with a longer action or a chance to fail.

### 3.3 Vitals (derived)

`heartRate = 70 + 50 × perceivedPain + (5000 − Blood) / 60 + drugHR` (epinephrine +40 fading, morphine −15),
clamped 0..220; in arrest 0. `bloodPressure` words from Blood: ≥ 4500 normal, ≥ 3500 low, ≥ 2500 very low, else
none. Numbers for medics (§6.3), words for others.

### 3.4 Pain effects

Vanilla refills Shock at +5/s whenever the pulse is regular and a second has passed since the last hit, so a
parallel drain can never win. Pain works **through the refill**: `modded class ShockMdfr` returns
`refill − painRefillPenalty (8) × perceivedPain`. Perceived pain above 0.625 is a net drain; below that the player
recovers more slowly after hits. On top, ACE's rule: when a new wound takes perceived pain past
`painUnconsciousThreshold` (0.7), roll `painUnconsciousChance` (0.3) and on a hit `GiveShock(-100)` once. Pain also
drives the vanilla injury animation levels (`SetInjuryAnimationOverride`), a client blur (`PPERequester_DRPM_Pain`)
and vanilla pain sounds (`SYMPTOM_PAIN_LIGHT/HEAVY`).

---

## 4. Treatments and items

### 4.1 Bandaging

Effectiveness = wound units one use closes per wound type (MINOR = 1 unit, MEDIUM = 2, LARGE = 3). Base time is per
use; the medic/self adjustment (medic level 1 −1 s, self +2 s, floor 2 s) is applied by overriding
`CreateActionComponent` on each vanilla CB class (`ActionBandageSelfCB`, `ActionBandageTargetCB`, and ours).

| item | source | CUT | PUNCTURE | BLUNT | BURN | reopen chance / delay s | base time s |
|---|---|---|---|---|---|---|---|
| `Rag` (vanilla, effectivity 0.5) | vanilla | 1 | 1 | 1 | 0.5 | 0.6 / 120–300 | 8 (vanilla) |
| `BandageDressing` (vanilla) | vanilla | 2 | 2 | 2 | 1 | 0.3 / 300–900 | 2 (vanilla) |
| `DRPM_TraumaBandage` (packing) | new, BandageDressing model, retexture | 2 | 3 | 1 | 1 | 0.15 / 900–1800 | 4 |
| `DRPM_HemostaticGauze` (QuikClot) | new, same model, retexture | 3 | 3 | 1 | 2 | 0.05 / 1800–3600 | 3 |
| `DRPM_BurnDressing` | new, same model | 0.5 | 0.5 | 0.5 | 3 | 0.1 / 900–1800 | 4 |

Logic (ACE's `findMostEffectiveWounds`): target the region chosen in the menu; pick the OPEN wound with the highest
`effectiveness × count × bleed` (pain as the tiebreak for non-bleeding wounds); capacity = effectiveness ×
`bandageEffectiveness`; leftover units roll over to the next wound in the region. Dirty-item infection as §2.4.
A region is passed from the menu to the vanilla action through `ActionManagerClient.PerformActionStart(action,
target, item, extra_data)`; the vanilla bandage classes get `WriteToContext` / `ReadFromContext` /
`HandleReciveData` overrides to carry it.

### 4.2 Tourniquet (new item `DRPM_Tourniquet`, Phase 2)

Strap model (a small FBX through the Developer Tools importer; a retextured `Rope` for the first build). Apply
(7 s) to an arm or leg region: bleed from that region = 0, pain +0.001/s after 120 s, saline and blood IV actions
refuse while **both** arms are tourniqueted (autoinjectors go in the thigh and are never blocked). Remove (7 s)
returns the item. After `tourniquetDamageSeconds` (1200) the region gains a MINOR BLUNT wound every 300 s.
Third-person visual: a strip attached like `Splint_Applied` in a new slot (Phase 4; HUD badge until then).

### 4.3 Stitching

`DRPM_ActionStitchSelf/Target` on `SewingKit` (vanilla item, −20 quantity per wound): one BANDAGED MINOR or MEDIUM
wound per `stitchSeconds` (5), needs no bleeding wound in the region. LARGE wounds need the new `DRPM_SurgicalKit`
(vanilla `FirstAidKit` model retextured, 10 uses) and medic level 1 (§5). Stitched wounds never reopen, give no pain
and are removed after 300 s.

### 4.4 Drugs (Phase 2)

Vanilla's morphine, epinephrine and painkillers keep their items and modifiers. We add onset, duration, dose
counting and overdose in `drugs.json`; like Terje, drug effects are **config properties on the item class**
(`drpmPainRelief`, `drpmOnsetSeconds`, …) read by one `DRPM_Drugs.Apply(item, player)` so new drugs need no script:

| drug | item | onset s | duration s | pain relief | heart rate | max doses / window s | overdose |
|---|---|---|---|---|---|---|---|
| morphine | `Morphine` | 30 | 1800 | 0.8 | −15 | 3 / 1800 | arrest if `overdoseArrest`, else Shock → 0 and heart rate −40 |
| painkillers | `PainkillerTablets` | 60 | 600 | 0.35 | −5 | 5 / 600 | vanilla vomit symptom, Health −5 |
| epinephrine | `Epinephrine` | 10 | 180 | 0 | +40 | 3 / 300 | Shock refill −10/s for 60 s |
| codeine (optional) | `DRPM_Codeine` (PainkillerTablets model) | 45 | 900 | 0.5 | −8 | 4 / 900 | as painkillers |

Effect curve as ACE: `ratio = min((t/onset)², 1) × (duration − t)/duration`. Basic mode (`advancedMedication =
false`) keeps vanilla behaviour and applies pain relief only. The vanilla 60 s morphine modifier is extended to the
drug's duration.

### 4.5 IVs and transfusion

Vanilla saline (500 blood over 167 s) and blood bags (50 ml/s, compatibility, hemolytic reaction) stay. Additions:
blocked by tourniquets on both arms (§4.2); medic level 1 gives saline +50 % by overriding `SalineMdfr.OnTick`.

### 4.6 Other actions

| action | item | time s | who | effect |
|---|---|---|---|---|
| Examine | none | 3 | anyone | opens the medical menu on the target with the snapshot; non-medics see words |
| Check Blood Pressure | none | 3 | anyone | words; medics numbers |
| Check Response | none | 2 | anyone | "responsive / unconscious / no pulse / dead" |
| Apply / Remove Tourniquet | `DRPM_Tourniquet` | 7 / 7 | anyone | §4.2 |
| Splint arm | `Splint` | 10 | anyone | arm fracture → splinted |
| Stitch | `SewingKit` / `DRPM_SurgicalKit` | 5 per wound | anyone / medic 1 | §4.3 |
| Set triage | none | 1 | medic 1 | triage 0..4 |
| CPR | none (vanilla) | continuous | anyone | vanilla +5 Shock/s; on an incapacitated player freezes the countdown and adds time per cycle |
| Defibrillate | `Defibrillator` (vanilla) | 3 | anyone | revives an incapacitated player |
| Full treatment | `DRPM_SurgicalKit` | 60 | medic 2 in a facility | stitches every BANDAGED wound, removes MINOR/MEDIUM wounds, splints fractures |

New actions are `ActionContinuousBase` subclasses registered through a modded `ActionConstructor.RegisterActions`,
attached in the items' `SetActions` or on `PlayerBase.SetActionsRemoteTarget`, using the vanilla medical command ids
so no new animations are needed.

---

## 5. Roles, places and factions

- **Medic level** 0 / 1 / 2 per player, from `settings.json` lists `medics` and `doctors` (Steam64), the DRP_Factions
  role permissions `MEDIC` / `DOCTOR` (new in `DRPF_Settings`; reached by runtime typename lookup so DRP_Medical
  compiles without Factions), and `DRPM_MedicArmband` worn in the armband slot (level 1 while worn, if
  `armbandGrantsMedic`).
- **Medical facility**: inside a building listed in `settings.json facilityBuildings` (default: the Chernarus
  hospitals, clinic and medical tents; class names taken from the map in Phase 3) or within 5 m of a placed
  `DRPM_MedicalStation` (kit on the `DRPC_Kit` pattern). A DRP_Factions faction can flag one base as a field
  hospital (role permission), which counts.
- **Gating** (ACE's defaults): bandage, tourniquet, splint, CPR, saline, blood: anyone, anywhere. Stitch
  MINOR/MEDIUM: anyone. Stitch LARGE: level 1. Full treatment: level 2 in a facility. Numeric vitals and triage:
  level 1. `locationsBoostTraining`: a facility adds +1 level to everyone inside.

---

## 6. Client: HUD, menu, feedback

### 6.1 HUD: badges on the vanilla bar (the Terje pattern)

The bottom-right status area is extended in place, which looks native and costs no engine budget. A modded
`IngameHud` gets two helpers, written by us: `RegisterBadge(icon, name, style)` instantiates a 35×35 badge layout
(`DRP_Medical/gui/layouts/drpm_badge.layout`: an `ImageWidget` with a small corner `TextWidget`) and registers it in
vanilla's `m_Badges*` maps, hidden; `RegisterTendency(icon, name)` instantiates a tendency layout with the five icon
frames and vanilla's arrow images, appends it to `NotifiersPanel`, widens the panel by one slot and shifts the badge
panel right. `DisplayBadge(key, value)` is overridden: after vanilla shows/hides and lays out, it writes the corner
text by style (`PLAIN` nothing, `COUNTER` the number, `LEVEL` a roman numeral I–X) and tints the icon white / yellow
/ red by a per-badge rule. Values are pushed every frame from `MissionGameplay.OnUpdate` out of the owner's
snapshot; value 0 hides the badge, so there is no visibility logic.

Our badges (icons on fixed squares, `drpm_icons.imageset`):

| badge | style | colour rule | phase |
|---|---|---|---|
| open wounds (count, all regions) | COUNTER | yellow, red if any LARGE | 1 |
| bandaged wounds | COUNTER | white, yellow if any may reopen | 1 |
| pain | LEVEL (perceived pain × 4) | yellow ≤ II, red above | 1 |
| tourniquet | COUNTER | yellow, red after 120 s | 2 |
| arm fracture | PLAIN | yellow, white when splinted | 3 |
| arrest | PLAIN | red | 2 |
| drugs: morphine, painkillers, epinephrine | LEVEL (effect ratio × 3) | white | 2 |
| medic level (tendency row: pain tendency) | tendency | — | 1 |

`detailedBadges` (client setting synced from the server, default true): off collapses the wound and drug badges into
one "injured" badge, as Terje's `DetailedDiseaseHudBadges` does. The vanilla bleeding, fracture and pills badges
stay.

### 6.2 Medical menu (Phase 4)

Key default **J** (configurable in `inputs.xml`). Checked against the client's full key preset on 2026-11-01:
vanilla binds every letter except K, O and J; K is DRP_Admin's Help and tickets, O is the Factions menu, and J's
only binding is a Buldozer editor control, so it is free in game. Other free keys: F12, Numpad 1/3/5/7/9, Slash,
Backslash (Insert/Home/Delete/End are Diag dev keys).

Opened on the player under the cursor within 3 m, else on yourself; also by the Examine action. Layout (generated
with the `gen-layouts.js` approach used for DRP_Factions, DRP window style):

- **Left**: body silhouette, six regions coloured white → red by bleed rate (or blue-tinted by trauma when not
  bleeding), tourniquet strap overlay, bone overlay red/blue for fracture/splint; click selects a region.
- **Right top**: the region's wounds in words ("2× medium puncture, bandaged", "1× large cut, bleeding"),
  tourniquet time, fracture; patient line: bleeding (none / slow / moderate / severe), blood lost (words), pain
  (words), pulse and pressure (numbers for medics), triage.
- **Right bottom**: action buttons for the region, grouped Bandage / Tourniquet / Medication / Advanced / Examine,
  greyed with a reason ("needs a medic", "only in a facility", "tourniquet on", "no item"); item counts "you 2 /
  patient 1". A click starts the normal continuous action on the target with the region as `extra_data`.
- **Footer**: treatment log (last 12 lines) and the triage selector.

Window base: DRP_Admin's `DRPA_Window`, moved into DRP_Common as `DRPC_Window` in Phase 3.

### 6.3 What non-medics see

Words: "weak pulse", "low pressure", "bleeding badly from the left leg". Medics (level ≥ 1) see "HR 118",
"BP 95/60", wound counts and sizes. `numericVitals`: 0 anyone, 1 medics, 2 doctors.

### 6.4 Feedback

Pain blur (new PPE requester), vanilla blood-loss desaturation and shock tunnel vision unchanged, heartbeat sound
when heart rate > 150 or < 50 (vanilla `NTF_HEARTBEAT` sound set), fracture snap on arm fracture (vanilla sound),
treatment hint "X is bandaging your left arm" (`SetLastUAMessage`). No ground blood objects in v1.

**Incapacitated overlay** (`drpm_incap.layout`, owned by `DRPM_Overlay`, driven from `MissionGameplay.OnUpdate`
by the state `DRPM_Client` holds; as built in v0.0.10): a plain widget layer, **not** a scripted menu, because
vanilla's `MissionGameplay.OnUpdate` calls `CloseAllMenus()` about a second after the life state changes and would
close any menu. Over the vanilla unconscious black-out, a dark full-screen panel with **INCAPACITATED** in large
letters, below it **"You will die in m:ss!"** counting down, then **"Status: Critical"** in amber. At death the same
screen changes in place: the countdown line hides, the status line becomes **"Status: Dead"** in red at the same
position, and a **Respawn** button appears below with the cursor (game focus taken, HUD and quickbar hidden). The
vanilla "You are dead" fade is suppressed by a `ShowDeadScreen` override while the state is critical or dead.
Respawn opens the Esc menu and calls its own `respawn_button` handler, so DRP_Factions' chooser (or the vanilla
respawn) runs; the overlay hides on `OnPlayerRespawned`. The countdown is driven locally from the last update
(every 1 s). While CPR or epinephrine adds time the countdown visibly pauses or jumps. The Esc menu still opens and
its Respawn button works as it does for any unconscious player. Stringtable localisation and the heartbeat sound
are still to do.

---

## 7. Files, config and logging

```
P:\DRP_Medical\                       project (pack_into_core → @DRP_Core\addons\DRP_Medical.pbo)
  config.cpp                          CfgPatches (DZ_Data, DZ_Scripts, DZ_Gear_Medical), CfgMods, items, slots
  inputs.xml                          UADRPMMenu (J)
  gui\layouts\drpm_badge.layout, drpm_tendency.layout, drpm_menu.layout, drpm_body.layout
  gui\imagesets\drpm_icons.*          badges, region silhouettes (icons on fixed squares)
  items\<Item>\config.cpp + data      retextures of vanilla models; tourniquet p3d
  scripts\3_Game   DRPM_Constants.c (RPC ids, enums), DRPM_Data.c (ledger classes), DRPM_Settings.c,
                   DRPM_Wounds.c (wounds.json + drugs.json shapes), DRPM_Registry.c (extension API, §1.8),
                   DRPM_Net.c, DRPM_Client.c (snapshot)
  scripts\4_World  DRPM_Patient.c (ledger + tick + records save/load), DRPM_Damage.c (EEHitBy → wounds),
                   DRPM_Treatment.c, DRPM_Arrest.c, DRPM_Drugs.c, DRPM_Roles.c, DRPM_Manager.c (server loop,
                   stores, log, inbox), DRPM_PlayerBase.c (modded PlayerBase), DRPM_Vanilla.c (modded
                   BleedingSourcesManagerServer, BleedingSource, ShockMdfr, BleedingCheckMdfr, SalineMdfr,
                   ActionBandage*, ActionCPR, Defibrillator, CarScript crew damage), DRPM_Actions_*.c, DRPM_Items.c
  scripts\5_Mission DRPM_MissionServer.c, DRPM_MissionGameplay.c (key, HUD feed), DRPM_Hud.c (modded IngameHud),
                   DRPM_Menu.c, DRPM_PPE.c
```

`$profile:DRP_Medical/`:

| file | purpose |
|---|---|
| `settings.json` | §7.1; defaults written on first start, reloadable |
| `wounds.json` | wound types (§1.2), region multipliers, damage types (§2.2) with thresholds (§2.3), bandage matrix (§4.1), heal/self-close times (§1.3) |
| `drugs.json` | §4.4 |
| `medical.log` | one line per event for the Admin Tool: `time steam64 name event region detail` (wound, bandage, reopen, tourniquet on/off, stitch, drug, overdose, arrest start/end/death with cause, treated-by) |
| `admin_inbox_<ms>.json` / `admin_result.json` | Admin Tool and DRP_Admin commands (`heal`, `add_wound`, `clear_wounds`, `end_arrest`, `set_triage`, `reload`), the DRP_Factions scheme |

**Admin heal.** `SetHealth` is native and cannot be hooked, so a heal must tell DRP_Medical explicitly: the Admin
Tool sends a `heal` inbox command next to the bridge heal, and DRP_Admin's in-game heal calls DRP_Medical through
a runtime typename lookup, so DRP_Admin still compiles without DRP_Medical. A heal also ends an arrest and clears
the cooldown.

### 7.1 Settings (`settings.json`, defaults)

| key | default | § |
|---|---|---|
| `fatalInjuries` / `headshotsKill` | `incapacitate` / false | 2.5 |
| `incapGraceSeconds` / `incapFinisherMode` / `incapFinisherHits` | 3 / 0 / 3 | 2.5 |
| `incapCooldownSeconds` | 1800 | 2.5 |
| `arrestHealthFloor` | 10 | 3.2 |
| `bleedoutToArrest` / `bleedoutDeathBlood` / `bleedoutResetBlood` | true / 1800 / 3000 | 3.2 |
| `incapSeconds` | 240 | 3.2 |
| `cprBonusSeconds` / `cprCanRevive` / `cprSuccessChance` | 30 / false / 0.3 | 3.2 |
| `epinephrineBonusSeconds` | 60 | 3.2 |
| `painRefillPenalty` | 8 | 3.4 |
| `painUnconsciousThreshold` / `painUnconsciousChance` | 0.7 / 0.3 | 3.4 |
| `armourStopRatio` | 0.5 | 2.2 |
| `advancedBandages` | `reopen` (`basic`, `advanced`, `reopen`) | 1.3 |
| `bandageEffectiveness` | 1.0 | 4.1 |
| `minorSelfCloseSeconds` | 600 | 1.3 |
| `healSecondsMinor` / `Medium` / `Large` | 600 / 1800 / 0 (never) | 1.3 |
| `tourniquetPainAfterSeconds` / `tourniquetDamageSeconds` | 120 / 1200 | 4.2 |
| `armFractureChance` / `armFractureHealSeconds` | 0.5 / 1800 | 2.4 |
| `stitchSeconds` | 5 | 4.3 |
| `advancedMedication` / `overdoseArrest` | true / true | 4.4 |
| `medicSalineBonus` | 0.5 | 4.5 |
| `medics[]` / `doctors[]` / `armbandGrantsMedic` | [] / [] / true | 5 |
| `facilityBuildings[]` / `locationsBoostTraining` | Chernarus list / false | 5 |
| `requireMedicStitchLarge` / `requireDoctorFullTreatment` / `fullTreatmentNeedsFacility` | true / true / true | 5 |
| `numericVitals` / `detailedBadges` / `menuDistance` | 1 / true / 3 | 6 |

Admin Tool (`src/main/drpmedical.js`, renderer page "Medical"): Setup (install into @DRP_Core like Factions),
Settings editor, Wounds editor (damage types and the bandage matrix as a grid), Drugs editor, Log viewer with a per
player filter, and a Medical tab in DRP_Admin's in-game Player info (heal, clear wounds, add wound, end arrest).

---

## 8. Phases

From Stage 6 the plan lives in `docs/drp-medical-plan-stage6.md` (2026-11-03). It covers a quiet HUD, the J menu as a diagnosis panel that starts no treatment, treatment with scroll-wheel region variants, the Terje number changes and the later Terje systems.

| phase | content | done when |
|---|---|---|
| **0 Spike** — **done 2026-11-01** | project skeleton on P: (`P:\DRP_Medical`, packed into @DRP_Core), `EEHitBy` logging, `SetCanBeDestroyed(false)` verified in game: lethal falls survived with `EEHitBy` firing and no `EEKilled`, `SetHealth(0)` blocked, zone repair by `SetFullHealth`, Esc → Respawn kills after release | §2.6; the spike code stays in the mod behind `spike.*` settings (all off) until Phase 2 replaces it |
| **2a Incapacitated core** — **done 2026-11-02** (pulled ahead of Phase 1 at the user's request) | v0.0.10: indestructible player, incapacitation from lethal hits and bleed-out, 30-minute countdown, one overlay for the whole state (INCAPACITATED / You will die in m:ss! / Status: Critical → Status: Dead + Respawn button in place, vanilla dead screen suppressed), finishers and cooldown, defibrillator revive, CPR and epinephrine time bonuses, Esc → Respawn and disconnect release, non-hit Health 0 = real death (admin kill). Modelled on Terje's knockout, own code. Verified in game: incapacitation, countdown, dead switch in place, Respawn button → Factions chooser, Esc → Respawn → Factions chooser, admin kill = death. Not yet verified: defibrillator revive and CPR (need two clients), finishers. | `P:\DRP_Medical` README |
| **1 Wounds** | ledger with named-record persistence, damage → wounds incl. armour-stopped blunt, bleeding from the ledger with vanilla sources as visuals (the three overrides in §2.4), bandage redirect and conditions for Rag and BandageDressing with reopening, self-close and heal timers, pain through the shock refill plus blur, owner snapshot RPC, HUD badges (wounds, bandaged, pain) on the Terje pattern, medical.log, settings / wounds JSON with defaults | shot in the leg: one puncture bleeds at the table rate, a rag closes it and reopens, a dressing holds; a fist fight leaves pain that fades; badges show it; it all survives a restart |
| **2 Incapacitated, drugs, items** | indestructible player, incapacitation from any killing hit, bleed-out, crash and drowning, finishers and cooldown, the overlay with countdown, Esc → Respawn as give-up (server releases the flag first), defibrillator revive, CPR and epinephrine time bonuses, `OnStoreLoad` re-apply, badge; drug curves, dose counting, overdose, config-driven drug properties; trauma bandage, hemostatic gauze, burn dressing (retextures); tourniquet item with the IV rule and badge | a player shot to 0 Health collapses, sees INCAPACITATED and a countdown instead of the death screen, three more hits finish them; another bled to 2400 is bandaged, a defibrillator brings them back, saline takes Blood past 3000 and they wake; Esc → Respawn while down goes to the Factions chooser; morphine ×4 drops them |
| **2a+ Phase 2 and Stage 3** — **built 2026-11-02** (v0.2.0, v0.3.0) | drugs.json (onset, fade, dose window, overdose), rag tourniquet with limb damage, trauma bandage / hemostatic gauze / burn dressing, bleed-out death while down, J health panel, dirty bandages + disinfecting, per-limb fractures (vanilla legs mirrored, arms drop two-handed items and double sway, splint per limb), concussion, stitching with the sewing kit, Examine on another player, HUD polish; in-game Mod config window in DRP_Admin for every DRP mod's JSON with descriptions from the source comments. Medic levels on hold for the skill system. | untested in game beyond Phase 1 |
| **4 Body menu (Stage 4)** — **built 2026-11-02** (v0.4.0, v0.4.1) | the J panel is the body menu: the user's three aligned drawings on one 256 x 512 frame, stacked white body (back), organs (middle: brain, lungs, heart, liver, stomach, kidneys, intestines, each its own tintable piece) and skeleton (front: six whole-bone groups, one per region); a Layer button cycles all / skin / skeleton / organs. Colour rule: a bone goes red with an unsplinted fracture, yellow once splinted (sprains yellow later); the brain goes red with a concussion; the lungs and the rest take their modules. Six clickable regions over the figure, each showing its wounds, fracture, tourniquet, concussion and pain and offering the actions that apply with the item in hands (bandage, stitch, splint, tourniquet on/off, disinfect; the chosen region is sent ahead of the action); Examine opens the same menu for the other player; treatment log of the last 12 events; X and J close. Still to do from this stage: tourniquet item model, bandage textures and icons, a splint shown per limb, the Admin Tool Medical page and the DRP_Admin Player info medical block. | menu verified opening, closing and starting actions; the layered figure and tints unverified in game |
| **5 Diseases and poisons (Stage 5)** — **built 2026-11-03** (v0.5.0) | the condition framework of §11: eleven leveled conditions on vanilla's agents plus our own radiation, zombie virus and rabies; the lungs and sick composite badges with glyphs; organ tints and cure notes in the body menu; conditions.json, radiation.json, three new medicines | untested in game |
| **3 Medics and places** | medic levels (lists, armband, Factions role), facilities (building list, Medical Station kit), stitching (SewingKit, Surgical Kit), full treatment, arm fractures with splint, Examine / Blood Pressure / Response actions, numeric vitals, `DRPC_Window` refactor | the gating in §5 holds in game |
| **4 Menu and polish** | medical menu with silhouette and region-targeted actions, triage, treatment log, tourniquet visual, sounds, Admin Tool Medical page, DRP_Admin Medical tab and heal integration, players' help page entry | a medic runs a whole treatment from the menu without hold-F |
| **later modules** | radiation (zones, buffer, sickness levels, suits, dosimeter, decontamination) and gas on the §1.8 extension model, Terje's design as the template | — |

Testing follows the shared-test-server protocol (announce, build only when idle, verify every DRP mod loads, stop
server and client afterwards). Single-client tests use DRP_Admin's add-wound command and infected; arrest, CPR and
transfusions need a second client (user session).

---

## 9. Decisions

Taken (user, 2026-11-01):

1. **Build our own**; ACE3 and Terje are references. Server is non-commercial, so this is a choice, not a licence
   constraint.
2. **Full control of death**: every death becomes Incapacitated (collapse, dark screen, countdown instead of the
   death screen); the defibrillator is the revive; CPR and epinephrine only add time; Esc → Respawn gives up and
   goes to the Factions spawn chooser or the vanilla respawn.

Defaults the phases assume (change any before Phase 1):

3. **Vanilla blood loss replaced by the ledger** (§2.4), so bandage types matter.
4. **Four wound types, not nine.**
5. **Shock stays the unconsciousness driver**; pain acts on the refill rate plus a knock-out roll.
6. **Death through the indestructible flag** (§2.5), with finishers (3 hits after 3 s) and a 30-minute cooldown;
   headshots go through the countdown too (`headshotsKill` off).
7. **New items as retextured vanilla models** in v1 plus one real model (tourniquet); Medical Station on the DRP kit
   pattern.
8. **Key J** for the menu.
9. **Countdown 240 s** (ACE 300, Terje 900 with finishers), CPR +30 s per cycle, epinephrine +60 s once.
10. **Bleed table at roughly vanilla parity** for a single rifle hit; heavier calibres and multiple hits are where it
    gets worse.

---

## 10. Gas and radiation modules (user direction, 2026-11-02)

Both damage the **lungs** unless the player is protected, and both show on one badge laid out as the user sketched
(2026-11-02, `reports/DRP_Medical lungs badge mock.png`): the organ icon in the middle of a standard 35 px badge,
the roman numeral on its top-left shoulder, the first cause glyph (biohazard for gas, the radiation trefoil for a
dose) on its top-right shoulder, and any further cause glyphs to the right of that one, so the badge grows to the
right. Glyphs sit straight on the bar, no backing. The same organ-badge pattern serves other organs later. The lungs, biohazard and radiation icons are already in
`drpm_icons` (sheet in `reports/DRP_Medical icon sheet.png`, HUD mock in `reports/DRP_Medical HUD mock.png`).

- **Gas**: contaminated zones, vanilla gas grenades and our own "pox" grenades (a gas grenade to design) hurt the
  lungs. Protection is a **gas mask with a filter** (vanilla GasMask + GasMask_Filter; the filter wears as vanilla
  does), nothing else.
- **Radiation**: radiation zones and irradiated things hurt the lungs and build a dose. Protection is the **full
  hazmat suit** (vanilla NBC hood, jacket, pants, gloves, boots plus the mask with a filter); a partial suit does
  not count. Dosimeter, decontamination and the sickness levels follow Terje's model (§1.8, Terje study).
- Vanilla's own contaminated-area handling (`ContaminatedArea_*`, the NBC / mask checks in `PlayerBase`) is the
  starting point; the modules register with `DRPM_Registry` (§1.8) rather than modding PlayerBase themselves.

## 11. Stage 5: diseases and poisons (built 2026-11-03, v0.5.0)

One **condition** reused eleven times (`DRPM_Conditions.c`, `conditions.json`): a reading turned into a level I..III
(**level I from any amount at all**, user rule 2026-11-03: once caught, the badge is up; the first threshold in the
table below is kept in the file but no longer used; II and III start at the other two), a name per level, a glyph, an organ and a cure note. Vanilla is the floor: eight conditions read
vanilla's own agent pool, which keeps growing, curing (antibiotics, charcoal, chelation, the anti-chem injector) and
persisting them, and vanilla's symptoms keep playing; the thresholds follow vanilla's own stages so level II is where
the heavy symptoms start and level III where vanilla damages. Three conditions are our own values, ticked in
`DRPM_Patient.TickConditions` and saved as record `c` (save version 5):

| condition | source | levels at | cure | organ |
|---|---|---|---|---|
| chemical poisoning (gas) | vanilla CHEMICAL_POISON (zones, grenades; a filtered mask keeps it out as vanilla does) | 1 / 100 / 400 | anti-chem injector | lungs |
| radiation sickness | own dose from `radiation.json` zones (full power inside innerRadius, linear falloff to radius), sampled every 2.5 s, x(1 - protection); only the full NBC set with a filtered mask protects (`sickness.radiationFullSuitOnly`, else a weighted share); decays 0.1/s, x10 on iodine | 100 / 500 / 1500 | `DRPM_IodineTablets` + time | lungs |
| wound infection / blood poisoning | vanilla WOUND_AGENT (our dirty bandages and dirty kits insert it) | 1 / 250 / 500 | antibiotics, disinfecting | heart |
| cold / flu / pneumonia | vanilla INFLUENZA | 100 / 600 / 1150 | warmth, vitamins, antibiotics | lungs |
| food poisoning | vanilla FOOD_POISON | 1 / 40 / 300 | charcoal, vomiting | stomach |
| cholera | vanilla CHOLERA | 250 / 500 / 800 | antibiotics, clean water | intestines |
| salmonella | vanilla SALMONELLA | 60 / 150 / 250 | antibiotics, charcoal | intestines |
| heavy metal poisoning | vanilla HEAVYMETAL | 1 / 200 / 400 | chelation tablets | kidneys |
| brain disease | vanilla BRAIN (human meat) | 1 / 1000 / 3000 | none | brain |
| zombie virus | own: an infected's hit that wounds, `sickness.zombieVirusChance` 0.1, starts 0.5, +0.001/s | 1 / 2 / 3 | `DRPM_ZombieAntidote` (-0.004/s) up to level II | brain |
| rabies | own: a wolf bite, `sickness.rabiesChance` 0.25, starts 0.75, +0.0001/s | 1 / 2 / 3 | `DRPM_RabiesVaccine` (-0.002/s) up to level I | brain |

Own conditions play vanilla symptoms on a timer (`sickness.symptomIntervalSeconds` / level: radiation vomits, then
pain; the virus and rabies run hot, then shiver, then gasp) and eat health at level III (`damagePerSecond`). Cure
drugs are rows in `drugs.json` with `cures`, `curePerSecond` and `cureMaxLevel`; the three items sit on vanilla
models (tetracycline, morphine) until they get their own.

**HUD (user design 2026-11-03)**: two composite badges built like the lungs badge of §10. The **lungs** badge carries
gas and radiation; the **sick** badge (a face with a thermometer) carries everything else. The severity numeral sits
on the top-left shoulder, coloured I white, II yellow, III red by the worst condition on the badge; each condition's
glyph sits on the top-right shoulder, further glyphs to the right (four slots). A transparent spacer badge after each
composite reserves the row space the extra glyphs take. Shoulder glyphs are 15 px, the numeral's height (user,
2026-11-03), and each is drawn in its **condition's own colour** (`color` in conditions.json, version 2): the badge
and numeral carry severity in white, yellow and red, so the glyph colours avoid those three (chem green, radiation
violet, sepsis pink, flu blue, food olive, cholera cyan, salmonella tan, heavy metal steel, brain lavender, zombie
virus teal, rabies brown). The sick badge and the flu glyph are both Terje's influenza icon; the flu glyph is told
apart by its blue. **Bruises** (open blunt wounds) have their own counter badge (Terje's hematoma icon; white, yellow
from 4, red from 8) and no longer count on the wound badge. Vanilla's sick and poisoned badges are hidden unless
`sickness.vanillaSickBadges`. The body menu tints the condition's organ (I amber, II orange, III red), lists the
conditions in the vitals line and, with no region picked, shows each one with its progress to the next level, its
cure note and whether its treatment is running.

Debug: `cond <player> <id> <value>` sets a reading (own value or vanilla agent count), `cure <player>` clears them
all, `sick <player>` logs every reading and the radiation protection. Admin: `conditions.json` and `radiation.json`
are in the Mod config window.

Not in this stage (Terje has them): sleep, mind, hand hygiene, surgery, bruise counts, internal organ wounds, the
wider medicine cabinet (pills, ampoules, syringes, vaccines, salves), immunity (waits for the skill system).

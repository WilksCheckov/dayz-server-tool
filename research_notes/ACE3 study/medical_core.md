# ACE3 Medical Core — Technical Digest

Source: `addons/medical`, `medical_engine`, `medical_damage`, `medical_status`, `medical_vitals`, `medical_statemachine`, `medical_blood` (plus `medical_treatment/ACE_Medical_Treatment.hpp` for medication numbers, which the core reads but does not define). Docs read first: `docs/wiki/framework/medical-framework.md`, `docs/wiki/feature/medical-system.md`, `docs/wiki/feature/medical-blood.md`; everything below was verified against the code (ACE3 v3.21.2, source at commit 1ee8a511, 2026-10-31). Note that CBA setting names use the `ace_medical_*` prefix even when registered by a sub-addon.

## Dependency chain
`medical_engine` (requires `ace_common`, skipped if `ace_nomedical`) ← `medical`, `medical_damage`, `medical_status` ← `medical_vitals`, `medical_blood` ← `medical_statemachine`. All constants and unit-variable names live in `medical_engine/script_macros_medical.hpp`.

---

## 1. Patient data model (unit `setVariable`s)

Body-part index order everywhere: `ALL_BODY_PARTS = ["head","body","leftarm","rightarm","leftleg","rightleg"]` (indices 0–5), selections `["head","body","hand_l","hand_r","leg_l","leg_r"]`, hitpoints `["HitHead","HitChest","HitLeftArm","HitRightArm","HitLeftLeg","HitRightLeg"]`. Defaults are set in `medical_status_fnc_initUnit` (on respawn, broadcast) and read via `getVariable [var, default]` macros.

| Variable | Default | Format |
|---|---|---|
| `ace_medical_bloodVolume` | 6.0 (litres) | number, clamped 0..6 |
| `ace_medical_heartRate` | 80 | bpm |
| `ace_medical_bloodPressure` | `[80, 120]` | `[diastolic, systolic]`, recomputed each tick |
| `ace_medical_peripheralResistance` | 100 | number (≥1) |
| `ace_medical_inCardiacArrest` | false | bool |
| `ace_medical_hemorrhage` | 0 | class 0–4 |
| `ace_medical_spo2` | 97 | % |
| `ace_medical_oxygenDemand` | 0 | number |
| `ace_medical_pain` | 0 | 0..1 |
| `ace_medical_inPain` | false | bool (perceived pain > 0) |
| `ace_medical_painSuppress` | 0 | 0..1 |
| `ace_medical_woundBleeding` | 0 | fraction of cardiac output lost |
| `ace_medical_openWounds` | `createHashMap` | key = body part string → array of `[classComplex, amountOf, bleedingRate, woundDamage]` |
| `ace_medical_bandagedWounds` | hashmap | same element format (maintained by medical_treatment reopening logic) |
| `ace_medical_stitchedWounds` | hashmap | same element format |
| `ace_medical_bodyPartDamage` | `[0,0,0,0,0,0]` | accumulated wound damage per part (not capped at 1) |
| `ace_medical_fractures` | `[0,0,0,0,0,0]` | 0 none, 1 fractured, -1 splinted |
| `ace_medical_tourniquets` | `[0,0,0,0,0,0]` | 0 or `CBA_missionTime` of application |
| `ace_medical_medications` | `[]` | `[medName, timeAdded, timeTillMaxEffect, maxTimeInSystem, hrAdjust, painAdjust, flowAdjust, dose]` |
| `ace_medical_occludedMedications` | nil | `[partIndex, medClass]` (injected under a tourniquet) |
| `ace_medical_ivBags` | nil | `[volumeRemaining_ml, type, partIndex, treatmentClass, rateCoef, itemClass]` |
| `ace_medical_triageLevel` | 0 | 0 none, 1 minimal, 2 delayed, 3 immediate, 4 deceased |
| `ace_medical_triageCard` | `[]` | `[item, count, CBA_missionTime]` |
| `ACE_isUnconscious` | false | bool |
| `ace_medical_isLimping` | false | bool |
| `ace_medical_lastWakeUpCheck` | nil | mission time |
| `ace_medical_causeOfDeath` | nil | `"Origin:Transition"` string, `"#setDead"`, or `"#scripted"` |
| `ace_medical_lastDamageSource` / `ace_medical_lastInstigator` | — | set in handleDamage/addDamageToUnit |
| `ace_medical_medicalActivity` | false (global `ace_medical_const_medicalActivity`) | AI optimisation: vitals loop skipped until a wound/treatment occurs |
| `ace_medical_initialized` | true after 0.5 s | raises `ace_medical_status_initialized` |
| `ace_medical_allowDamage` | true | legacy invulnerability flag |
| `ace_medical_engine_aimFracture` | 0 | local; sway baseline (+4 per arm fracture, +2 per splinted arm) |

Wound `classComplex = 10 * woundClassID + category`, where class IDs follow config order of `ACE_Medical_Injuries >> wounds` (0 Abrasion, 1 Avulsion, 2 Contusion, 3 Crush, 4 Cut, 5 Laceration, 6 VelocityWound, 7 PunctureWound, 8 ThermalBurn) and category 0/1/2 = Minor/Medium/Large. Bandaging decrements `amountOf` in `openWounds` (entries with count 0 stay but are treated as bandaged). `serializeState`/`deserializeState` round-trip all of the above plus the statemachine state as JSON; medication times are stored as offsets.

---

## 2. Damage model (`medical_engine` + `medical_damage`)

### Interception
`medical_engine/XEH_postInit.sqf` adds a `HandleDamage` EH to every `CAManBase` (UAV AI and `isPlayableLogic` excluded; EH id stored in `ace_medical_HandleDamageEHID`) and a `HandleHeal` EH that cancels vanilla AI healing. `CfgVehicles.hpp` adds hitpoints `HitLeftArm`/`HitRightArm`/`HitLeftLeg`/`HitRightLeg` (selections `hand_l`, `hand_r`, `leg_l`, `leg_r`, inheriting `HitHands`/`HitLegs` armour) to `CAManBase` and ~20 vanilla subclasses via `ADD_ACE_HITPOINTS`.

`fnc_handleDamage` (per hitpoint, per damage source):
- Non-local units: `nil`. Damage disabled (`isDamageAllowed` false or `ace_medical_allowDamage` false): returns old damage.
- `_newDamage = _damage - _oldDamage`. Structural (`_context == 0`) damage of exactly 1 with empty ammo and null shooter/instigator is treated as curator/engine kill and passed through unless `blockInstaKill` is set (set for one frame after any zero-damage/`_context == 4` event).
- Armor: `_realDamage = _newDamage * armor`, armor from `getHitpointArmor` (uniform × unit `armor`, vest/helmet `HitpointsProtectionInfo`, passThrough scaled; items over 6 levels get `log(armor/passThrough^x)*10`; min 1).
- Special early exits (each raises `ace_medical_woundReceived` and returns 0): **drowning** (structural, `getOxygenRemaining <= 0.5`, increments of 0.005 → type `"drowning"` on Body); **vehicle crash** (`ace_medical_enableVehicleCrashes`, empty ammo, in vehicle, structural, vehicle speed > 5 m/s → `"vehiclecrash"`); **vehicle hit** (in vehicle, structural, ammo with `explosive > 0` or `indirectHit > 0` → `"vehiclehit"`).
- Otherwise damages are stored per hitpoint in `ace_medical_engine_$<hitpoint>` as `[realDamage, newDamage]`. On `_context == 2` (last hitpoint): head = max of HitFace/HitNeck/HitHead, body = max of HitPelvis/HitAbdomen/HitDiaphragm/HitChest (HitBody excluded, armor 1000), plus arms/legs/#structural. Sorted descending by real damage with tie priorities (body 4, head 3, limbs 1+random 1, structural 1) and emitted as `[[newDamage, "Head"|"Body"|..., realDamage], ...]`.
- Environmental classification (empty ammo): null shooter → `"fire"`; shooter == unit and vertical velocity < -2 → `"falling"`; else `"collision"`.
- Event raised only if top damage > 1e-3: `[ace_medical_woundReceived, [unit, allDamages, shooter, ammo]]` (local). Stored damages cleared.
- Return: `_oldDamage` only for `hithead`/`hitbody`/`hithands`/`hitlegs` (engine visuals/limping), 0 for everything else — ACE tracks its own damage.

### woundReceived → wound handlers
`medical_damage_fnc_woundReceived`: `getTypeOfDamage` (CfgAmmo `ACE_damageType`, cached; unknown → `"unknown"`), then calls the damage type's `woundHandlers` in reverse config order, each returning the params for the next; `[]` stops. Custom handlers: `woundsHandlerArmorPenetration` (bullet; only if `ace_medical_alternateArmorPenetration`; recomputes damage from ammo `hit`, `caliber*0.015` penetration factor, `typicalSpeed`, armor level 0–4 → RHA 6/15/21/40/55, final = `hit * min(penDepth/thickness,1) / 10`), `woundsHandlerVehiclehit` (spreads structural damage over `damage*6` random body parts), `woundsHandlerVehiclecrash` (random body part per entry), `woundsHandlerBurning` (accumulates structural fire ticks in `storedBurnDamage`, after 1 s re-raises as `"burn"` on random body/leftleg/rightleg).

`CfgAmmo` mapping: BulletBase/ShotgunBase/SubmunitionBullet → `bullet`; Grenade/GrenadeBase → `grenade`; ShellBase → `shell`; mines, pipe bombs, rockets, missiles, bombs, FuelExplosion, 19/20/25/35 mm and 30 mm HE → `explosive`.

### Wound types (`ACE_Medical_Injuries >> wounds`)
| Wound | bleeding (max frac. of CO) | pain (max) | causeLimping | causeFracture |
|---|---|---|---|---|
| Abrasion | 0.001 | 0.4 | – | – |
| Avulsion | 0.1 | 1.0 | yes | – |
| Contusion | 0 | 0.3 | – | – |
| Crush | 0.05 | 0.8 | yes | yes |
| Cut | 0.01 | 0.1 | – | – |
| Laceration | 0.05 | 0.2 | – | – |
| VelocityWound | 0.2 | 0.9 | yes | yes |
| PunctureWound | 0.05 | 0.4 | yes | – |
| ThermalBurn | 0 | 0.7 | – | – |

### Damage types (thresholds = `{damage, nWounds}` interpolated; selectionSpecific = wounds only on most-damaged part)
| Type | thresholds | sel.spec. | wounds (weighting / multipliers) |
|---|---|---|---|
| default | `{0.1,1}` | 1 | — |
| bullet | `{20,10},{4.5,2},{3,1},{0,1}` | 1 | Avulsion `{1,1},{0.35,0}`; Contusion `{0.35,0},{0.35,1}` size×3.2 pain×2.2; VelocityWound `{1.5,0},{1.5,1},{0.35,1},{0.35,0}` size×0.9 |
| grenade | `{20,10},{10,5},{4,3},{1.5,2},{0.8,2},{0.3,1},{0,0}` | 0 | Avulsion, VelocityWound, PunctureWound, Cut, Contusion (size×2, pain×0.9) |
| explosive | `{20,15},{8,7},{2,3},{1.2,2},{0.4,1},{0,0}` | 0 | Avulsion, Cut, Contusion (size×2, pain×0.9) |
| shell | `{20,10},{10,5},{4.5,2},{2,2},{0.8,1},{0.2,1},{0,0}` | 0 | as grenade |
| vehiclehit (: explosive) | `{6,3},{4.5,2},{2,2},{0.8,1},{0.2,1},{0,0}` | 0 | inherits explosive |
| vehiclecrash | `{1.5,3},{1.5,2},{1,2},{1,1},{0.05,1}` | 0 | Abrasion, Avulsion, Contusion, Crush, Cut, Laceration |
| collision | `{8,4},{1,1},{0.3,1},{0.15,0.5},{0,0.3}` | 0 | Avulsion, Abrasion, Contusion, Crush, Cut, Laceration |
| falling | `{8,4},{1,1},{0.2,1},{0.1,0.7},{0,0.5}` | 0 | Abrasion ×3 size, Contusion ×3, Crush ×1.5 |
| backblast | `{1,6},{1,5},{0.55,5},{0.55,2},{0,2}` | 0 | Avulsion, Contusion, Cut |
| stab | `{0.1,1},{0.1,0}` | 1 | Cut, PunctureWound |
| punch | `{0.1,1},{0.1,0}` | 1 | Contusion, Crush, Laceration |
| ropeburn | `{0.1,1},{0.1,0}` | 1, noBlood | Abrasion |
| drowning | `{0,0}` | noBlood, no handlers | none |
| fire | — | noBlood | handler only → `burn` |
| burn | `{0,1}` | 0, noBlood | ThermalBurn |
| unknown | `{0.1,1},{0.1,0}` | — | Abrasion, Cut, VelocityWound |

### `woundsHandlerBase` numbers
- `_woundDamage = dmgPerWound * damageMultiplier * random [0.9,1,1.1]`, added to `bodyPartDamage`.
- `_woundSize = linearConversion [0.1, 2, woundDamage*sizeMultiplier, 0.125, 1, true]`; pain = size × painMultiplier × wound pain; bleeding = size × bleedingMultiplier × wound bleeding; category = `2 - floor(ln size / ln 0.5)` clamped 0..2 (large > 0.5, medium > 0.25, minor > 0.125).
- Critical damage flag: any head wound, or body wound with damage > `PENETRATION_THRESHOLD` (0.35).
- Fracture: `causeFracture`, `ace_medical_fractures > 0`, limb (index > 1), damage > 0.5 (`FRACTURE_DAMAGE_THRESHOLD`), `random 1 < fractureMultiplier * ace_medical_fractureChance` → `fractures[i] = 1`, event `ace_medical_fracture [unit, partIndex]`.
- Limping: `causeLimping`, `ace_medical_limping > 0`, leg (index > 3), damage > 0.30 → `updateDamageEffects` (sets `HitLegs` ≥ 0.5 so the engine limps).
- Wounds with same classComplex merge (count +1, averaged bleeding/damage), except body wounds across the 0.35 penetration boundary and leg wounds across the 0.30 limping boundary.
- Emits `ace_medical_injured [unit, painLevel]` (→ `medical_status_fnc_adjustPainLevel`: pain = max(current, pain × `ace_medical_painCoefficient`) and `updateWoundBloodLoss`), visuals update (`VISUAL_BODY_DAMAGE_THRESHOLD` 0.35 sets hitpoint 0.45), then `handleIncapacitation` if critical or pain > `ace_medical_painUnconsciousThreshold`.
- `handleIncapacitation`: raises `ace_medical_CriticalInjury` if head damage > threshold/2, or penetrating body damage (non-penetrating wounds subtracted) > threshold, or perceived pain ≥ `painUnconsciousThreshold` and `random 1 < ace_medical_painUnconsciousChance`. Threshold = `ace_medical_damageThreshold` var or `ace_medical_playerDamageThreshold`/`AIDamageThreshold`.

### `determineIfFatal` (per wound)
Limbs ignored when `ace_medical_useLimbDamage == 0`. If `fatalDamageSource` ∈ {0,2} ("vital shots"): head wound damage ≥ 1 (`HEAD_DAMAGE_THRESHOLD`) → fatal; body wound ≥ 0.6 (`ORGAN_DAMAGE_THRESHOLD`) and `random 1 < 0.05` (`HEART_HIT_CHANCE`) → fatal. If ∈ {1,2} ("sum of trauma"): `vitalDamage = max(0, headDmg - 1.25·T) + max(0, bodyDmg - 1.5·T)` (+ limbs over `limbDamageThreshold·T` if useLimbDamage applies: 1 = AI only, 2 = players and AI); `P = 1 - exp(-(vitalDamage/L)^K)` with Weibull K,L derived in preInit so P(0.5)=0.1 and P(0.8)=0.9. Fatal → `ace_medical_FatalInjury` (players additionally gated by `random 1 < ace_medical_deathChance`).

---

## 3. Vitals simulation (`medical_status`, `medical_vitals`)

Cadence: the CBA statemachine (`ACE_Medical_StateMachine`, list = local units) calls `handleStateDefault/Injured/Unconscious/CardiacArrest` every statemachine tick; each calls `medical_vitals_fnc_handleUnitVitals`, which exits unless ≥ 1 s elapsed (`_deltaT` capped at 10 s). Default state skips AI with no medical activity. Variables are broadcast (`setVariable ... true`) only every 10–19 s (`lastMomentValuesSynced`), or immediately on large changes. Per tick: `updateOxygen → updateBloodVolume (incl. consumeIVs) → updatePain (tourniquets) → consumeMedications (→ updateHeartRate, updatePainSuppress, updatePeripheralResistance) → updateBloodPressure → updateState`; then event `ace_medical_handleUnitVitals [unit, deltaT]`.

- **Cardiac output** (l/s): `entering = linearConversion [0.5, 1, bloodVol/6, 0, 1]`; `CO = entering * 0.095 * HR / 60` (≈0.127 at defaults).
- **Blood pressure**: `BP = CO * peripheralResistance`; `[round(BP*6.3157894), round(BP*9.4736842)]` → 80/120 at defaults.
- **Blood loss** (l/s): `woundBleeding * max(CO, 0.05) * (100/resistance) * ace_medical_bleedingCoefficient`; event `ace_medical_status_getBloodLoss` can modify. `woundBleeding` (updateWoundBloodLoss) = Σ(amountOf×bleeding) per part, tourniqueted parts excluded; body rate = min(head≤0.9 + body≤1.0, 1); limb rate = min(arms ≤0.3 each + legs ≤0.5 each, 1) × (1 - bodyRate).
- **Blood volume**: `vol - deltaT*bloodLoss + IV`, clamped 0..6. IVs: `deltaT * ace_medical_ivFlowRate * 4.1667 ml/s * rateCoef`, blocked by tourniquet on that limb; event `ace_medical_consumedIVs`.
- **Heart rate**: in cardiac arrest HR = 0 (random 25–35 while a `CPR_provider` is alive). Else if vol > 3.6: target = 80; if vol < 4.2: `target = HR * (107*vol/6) / max(45, meanBP)` (meanBP = 2/3 sys + 1/3 dia); pain > 0.2 → `target = max(target, 80 + 50*pain)`; `+ (97 - spo2)*2 - oxygenDemand*1000`; `+ medication HR adjust`; `hrChange = round(target - HR)/2` per second toward target. If vol ≤ 3.6: `hrChange = -round(HR/10)`.
- **SpO2** (`ace_medical_vitals_simulateSpO2`): base use -0.25/s, gain `HR*0.00368*saturation*capture*breathingEffectiveness` (duty factors via `addSpO2DutyFactor`), altitude/weather pO2 vs ideal 0.255; oxygen-supply gear (`H_PilotHelmetFighter_B` in aircraft, `V_RebreatherB` underwater) forces full saturation.
- **Pain decay**: `pain -= deltaT / 900` (`PAIN_FADE_TIME`). Perceived pain = clamp(pain - painSuppress, 0, 1). Tourniquet pain: after 120 s, `+0.001/s` × seconds over. Basic medication mode: painSuppress decays by `deltaT/1800`; advanced: painSuppress = Σ medication painAdjust × effect ratio.
- **Medications** (`addMedicationAdjustment`): effect ratio = `min((t/timeTillMax)^2,1) * (maxTime - t)/maxTime`; removed when t ≥ maxTime. Peripheral resistance = `max(1, 100 + Σ flowAdjust×ratio)`. Config (`ACE_Medical_Treatment >> Medication`, advanced medication only):

| Med | painReduce | HR change low (<55) / normal / high (>110) | timeInSystem | timeTillMaxEffect | maxDose (+dev 2) | viscosityChange |
|---|---|---|---|---|---|---|
| Morphine | 0.8 | -10..-20 / -10..-30 / -10..-35 | 1800 s | 30 s | 4 | -10 |
| Epinephrine | 0 | +10..20 / +10..50 / +10..40 | 120 s | 10 s | 9 | 0 |
| Adenosine | 0 | -7..-10 / -15..-30 / -15..-35 | 120 s | 15 s | 5 | 0 |
| PainKillers | 0.35 | -5..-10 / -5..-15 / -5..-17 | 420 s | 60 s | 5 | +5 |

Overdose: `onMedicationUsage` compares dose count to `maxDose + floor(random (maxDoseDeviation+1))`; exceeding it (or an `incompatibleMedication` limit) calls `overDose` → event `ace_medical_overdose` and, with no `onOverDose` code, `ace_medical_CriticalVitals` (unconsciousness). Basic (non-advanced) mode: Morphine adds 0.6 painSuppress, Painkillers 0.2625, Epinephrine raises `ace_medical_WakeUp`.

- **updateState** (hemorrhage class: <5.1 → 2, <4.2 → 3, <3.6 → 4) raises, in priority: vol < 3.0 → `Bleedout`; in cardiac arrest → nothing; class 4 → `FatalVitals`; HR < 20 or > 220 → `FatalVitals`; sys < 50 and dia < 40 and HR < 40 → `FatalVitals`; dia ≥ 190 → `FatalVitals`; HR < 30 → every 5 s chance `0.4 + 0.6*(30-HR)/10` of `FatalVitals`, else `CriticalVitals`; woundBleeding > 0.5 (`BLOOD_LOSS_KNOCK_OUT_THRESHOLD`) → `CriticalVitals`; bleeding > 0 or in pain → `LoweredVitals`.
- **hasStableVitals** (wake-up precondition): vol ≥ 5.1, not in arrest, bloodLoss ≤ 0.5·CO/2, dia ≥ 50, sys ≥ 60, HR ≥ 40.

### State machine (`Statemachine.hpp`)
- **Default** → Injured on `injured`/`LoweredVitals`; → Unconscious on `CriticalInjury`/`CriticalVitals`/`knockOut`; → CardiacArrest on `FatalVitals`/`Bleedout`; → FatalInjury on `FatalInjury`.
- **Injured**: same plus → Default on `FullHeal`.
- **Unconscious** (entered: `setUnconsciousState true`): → Dead if AI and `AIUnconsciousness` false; → Injured on `WakeUp` if `hasStableVitals`; → CardiacArrest / FatalInjury as above. `handleStateUnconscious` does spontaneous wake-up: if `spontaneousWakeUpChance > 0` and stable, every 15 s (`SPONTANEOUS_WAKE_UP_INTERVAL`, divided by up to `spontaneousWakeUpEpinephrineBoost` scaled by epinephrine effectiveness) roll `random 1 <= chance` → `WakeUp`.
- **FatalInjury** (transit state): raises `FatalInjuryInstantTransition` same frame → CardiacArrest if `fatalInjuriesPlayer/AI != Always` ("second chance", sets `ace_medical_deathBlocked` for 1 s), else Dead.
- **CardiacArrest** (entered: timer = `cardiacArrestTime ± 10%`, `setCardiacArrestState true` → HR 0, unconscious, event `ace_cardiacArrest`): → Dead on timer ≤ 0 (ticks halve while CPR provider alive), → Dead if AI and no AI unconsciousness, → Unconscious on `CPRSucceeded`, → Dead on `FatalInjury` if fatal injuries setting != Never and not `deathBlocked`, → Dead on `Bleedout` if `cardiacArrestBleedoutEnabled`. Leaving sets HR 40.
- **Dead**: `setDead` with cause `"Origin:Transition"`. Respawn → manual transition Dead→Default; locality change re-syncs state from `inCardiacArrest`/`ACE_isUnconscious`/bleeding flags.

---

## 4. Death handling
- `ace_medical_statemachine_fatalInjuriesPlayer` / `fatalInjuriesAI`: 0 Always (FatalInjury → Dead), 1 In Cardiac Arrest (FatalInjury → CardiacArrest; a second FatalInjury while in arrest kills via `Execution`), 2 Never (never die from FatalInjury; still die from timer/bleedout).
- `ace_medical_fatalDamageSource` (0 vital shots, 1 sum of trauma, 2 both) selects the `determineIfFatal` branches above; thresholds via `playerDamageThreshold`/`AIDamageThreshold`.
- `ace_medical_statemachine_cardiacArrestTime` (default 300 s, 1–3600) with ±10% jitter; CPR halves countdown.
- Bleedout (`ace_medical_Bleedout`, vol < 3.0 l) → CardiacArrest from any living state; inside CardiacArrest kills only if `cardiacArrestBleedoutEnabled` (default true).
- `ace_medical_spontaneousWakeUpChance` (default 0.1, 0–1) checked every 15 s of stable vitals; `spontaneousWakeUpEpinephrineBoost` (default 1.5, 1–30) shortens the interval.
- `medical_status_fnc_setDead`: HR 0, BP [0,0], clears `ACE_isUnconscious`, sets `causeOfDeath`, raises `ace_medical_death` (local), forces statemachine to Dead, re-enables damage, kills via `setHitPointDamage ["HitHead", 1, true, source, instigator]` then restores the head value. The vanilla `Killed`/`EntityKilled` EHs (`handleKilled`) rewrite killer/instigator from `lastDamageSource`/`lastInstigator` (disable with `ace_medical_modifyKilledArray = false`) and raise global `ace_killed [unit, causeOfDeath, killer, instigator]`.

---

## 5. Blood effects (`medical_blood`)
Works with ACE or vanilla medical. `fnc_init` (on setting change) builds a CBA statemachine over `ACE_player` (players-only) or all local units with one state `Bleeding` → `onBleeding`, and hooks `ace_medical_woundReceived` → `handleWoundReceived`.
- Spurt on wound: skipped for `noBlood` damage types (ropeburn, drowning, fire, burn), non-players in players-only mode, units in non-static vehicles. Direction = shooter→unit (random if null). `fnc_spurt` (server event `ace_medical_blood_spurt`): one `blooddrop_2` at `0.25 + 0.2*dmg` m, then `ceil(4*dmg) - 1` `blooddrop_1` drops 0.2·dmg m apart.
- Periodic drops while bleeding (`woundBleeding > 0`, or vanilla damage > 0.3): `bloodLoss = min(GET_BLOOD_LOSS*2.5, 6)` (vanilla `damage*2`); next drop in `8 + random 2 - bloodLoss` s; model `blooddrop_1..4` chosen by `floor(min(bloodLoss,3))`; placed at ±0.2 m jitter, z = 0.
- Objects are `createSimpleObject` of `ace_drop_1..4.p3d`; the server keeps a FIFO queue `[expireTime, obj, source]`, deletes the oldest when `maxBloodObjects` is reached and runs `cleanupLoop` on `bloodLifetime` expiry.

---

## 6. CBA settings (name → type, default, range/options; registering addon)
| Setting | Type | Default | Range / options | Addon |
|---|---|---|---|---|
| `ace_medical_limping` | LIST | 1 | 0 Disabled, 1 open wounds, 2 open or bandaged (needs stitch) | medical |
| `ace_medical_fractures` | LIST | 1 | 0 Disabled, 1 splint heals fully, 2 splint heals/no sprint, 3 splint heals/no jog | medical |
| `ace_medical_fractureChance` | SLIDER | 0.8 | 0–1 | medical |
| `ace_medical_spontaneousWakeUpChance` | SLIDER | 0.1 | 0–1 | medical |
| `ace_medical_spontaneousWakeUpEpinephrineBoost` | SLIDER | 1.5 | 1–30 | medical |
| `ace_medical_blockInputOnUiEvent` | SLIDER (client) | 1 | 0–3 s | medical |
| `ace_medical_enableVehicleCrashes` | CHECKBOX | true | | medical_engine |
| `ace_medical_alternateArmorPenetration` | CHECKBOX | true | | medical_damage |
| `ace_medical_fatalDamageSource` | LIST | 2 | 0 vital shots only, 1 sum of trauma, 2 either | medical_damage |
| `ace_medical_playerDamageThreshold` | SLIDER | 1 | 0–25 | medical_damage |
| `ace_medical_AIDamageThreshold` | SLIDER | 1 | 0–25 | medical_damage |
| `ace_medical_useLimbDamage` | LIST | 0 | 0 Never, 1 AI only, 2 players and AI | medical_damage |
| `ace_medical_limbDamageThreshold` | SLIDER | 5 | 0–25 (× damage threshold) | medical_damage |
| `ace_medical_painUnconsciousChance` | SLIDER | 0.1 | 0–1 | medical_damage |
| `ace_medical_painUnconsciousThreshold` | SLIDER | 0.5 | 0–1 | medical_damage |
| `ace_medical_deathChance` | SLIDER | 1 | 0–1 (players only) | medical_damage |
| `ace_medical_bleedingCoefficient` | SLIDER | 1 | 0–25 | medical_status |
| `ace_medical_painCoefficient` | SLIDER | 1 | 0–25 | medical_status |
| `ace_medical_ivFlowRate` | SLIDER | 1 | 0–25 | medical_status |
| `ace_medical_dropWeaponUnconsciousChance` | SLIDER | 0 | 0–1 | medical_status |
| `ace_medical_windowOnWakeUp` | LIST (client) | 1 | 0 nothing, 1 focus, 2 flash | medical_status |
| `ace_medical_vitals_simulateSpO2` | CHECKBOX | true | | medical_vitals |
| `ace_medical_statemachine_fatalInjuriesPlayer` | LIST | 0 | 0 Always, 1 In cardiac arrest, 2 Never | medical_statemachine |
| `ace_medical_statemachine_fatalInjuriesAI` | LIST | 0 | same | medical_statemachine |
| `ace_medical_statemachine_AIUnconsciousness` | CHECKBOX | true | | medical_statemachine |
| `ace_medical_statemachine_cardiacArrestTime` | TIME | 300 | 1–3600 s | medical_statemachine |
| `ace_medical_statemachine_cardiacArrestBleedoutEnabled` | CHECKBOX | true | | medical_statemachine |
| `ace_medical_blood_enabledFor` | LIST | 2 | 0 Disabled, 1 Only players, 2 Enabled | medical_blood |
| `ace_medical_blood_maxBloodObjects` | LIST | 500 | 50/100/200/300/400/500/1000/2000/3000/4000/5000 | medical_blood |
| `ace_medical_blood_bloodLifetime` | TIME | 900 | 1–3600 s | medical_blood |

Tunable constants (globals, set in `medical_engine/XEH_preInit` if nil): `ace_medical_const_headDamageThreshold` 1, `const_organDamageThreshold` 0.6, `const_heartHitChance` 0.05, `const_penetrationThreshold` 0.35, `const_bloodLossKnockOutThreshold` 0.5, `const_painFadeTime` 900, `const_wakeUpCheckInterval` 15, `const_stableVitalsBloodThreshold` 5.1, `const_limpingDamageThreshold` 0.30, `const_fractureDamageThreshold` 0.50, `const_minCardiacOutput` 0.05, `const_medicalActivity` false, `const_fatalSumDamageWeibull_K/L` derived. `ace_medical_engine_disableSeatLocking` (bool or vehicle-type list) is documented in the wiki.

---

## 7. Public API and events
Public functions (`ace_medical_fnc_*`, header says Public: Yes): `addDamageToUnit [unit, damage, bodyPart, damageType, instigator, [], overrideInvuln]` (raises woundReceived directly; unit must be local), `addWound [unit, bodyPart, [woundType, amount, size 0-2, damage]]`, `adjustPainLevel [unit, ±pain]` (ignores painCoefficient), `setUnconscious [unit, bool, minWaitingTime, forceWakeup]` (remote-safe via `ace_medical_setUnconscious` target event), `fullHeal [patient, medic, log]`, `getOpenWounds/getBandagedWounds/getStitchedWounds [unit, bodyPart]`, `getBloodLoss`, `getIVs`, `isInStableCondition`, `isInjured`, `serializeState`/`deserializeState`. Also `ace_medical_status_fnc_getAllMedicationCount` (Public: Yes). Internal but commonly used: `ace_medical_status_fnc_getMedicationCount`, `getCardiacOutput`, `getBloodPressure`, `hasStableVitals`, `addMedicationAdjustment`, `setDead`; `ace_medical_damage_fnc_woundsHandlerBase` (wound-handler spec); `ace_medical_vitals_fnc_addSpO2DutyFactor/removeSpO2DutyFactor`.

Events — local CBA: `ace_medical_woundReceived [unit, damages, shooter, ammo]`, `ace_medical_injured [unit, pain]`, `ace_medical_fracture [unit, partIndex]`, `ace_medical_CriticalInjury`, `ace_medical_FatalInjury`, `ace_medical_knockOut`, `ace_medical_WakeUp`, `ace_medical_FullHeal`, `ace_medical_LoweredVitals`, `ace_medical_CriticalVitals`, `ace_medical_FatalVitals`, `ace_medical_Bleedout`, `ace_medical_CPRSucceeded`, `ace_medical_death`, `ace_medical_moan [unit, pain]`, `ace_medical_handleUnitVitals [unit, dt]`, `ace_medical_consumeMedications`, `ace_medical_consumedIVs`, `ace_medical_overdose`, `ace_medical_activateMedical`, `ace_medical_serialize/deserialize`, `ace_medical_status_getBloodLoss` (by-reference modifier), `ace_medical_status_initialized`, `ace_cardiacArrest [unit, bool]`. Global: `ace_unconscious [unit, bool]`, `ace_unconscious_animation`, `ace_killed [unit, cause, killer, instigator]`. Config hooks: `CfgAmmo >> ACE_damageType`, `ACE_Medical_Injuries >> wounds/damageTypes` (with per-type `woundHandlers`), `ace_medical_vitals_oxygenSupply` condition on CfgWeapons/CfgGoggles items.

Unverified/unclear: exact maintenance of `bandagedWounds`/`stitchedWounds` hashmaps lives in `medical_treatment` (handleBandageOpening/suture) and was not read in full; `blockInputOnUiEvent` max 3 is seconds per its use with `temporaryBlockFire`.

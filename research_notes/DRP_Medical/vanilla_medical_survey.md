# Vanilla DayZ (1.30-era) medical / health system — technical digest

Surveyed 2026-11-01 from `P:\scripts\` (paths relative to it) and configs under `P:\DZ\`. Reference for the DRP_Medical design in `docs/drp-medical-design.md`.

## 1. Player stats, limits and the damage model

### Engine health types on the entity (not script stats)
Health, Blood and Shock are **engine damage-system health types** on the SurvivorBase entity, read with `GetHealth(zone, healthType)` / `AddHealth` / `SetHealth` / `DecreaseHealth` / `GetMaxHealth` / `GetHealth01` (`3_game/entities/object.c:835-870`). Zone `""` or `"GlobalHealth"` means the global pool. Max values come from `P:\DZ\characters\data\config.cpp`, `class SurvivorBase > DamageSystem > GlobalHealth`:

| Type | hitpoints | Notes |
|---|---|---|
| Health | 100 | healthLevels at 1 / 0.7 / 0.5 / 0.3 / 0 (-> `GetHealthLevel()`) |
| Blood | 5000 | |
| Shock | 100 | |

### Script stats (PlayerStats / PlayerStatsPCO)
`4_world/classes/playerstats/playerstatspco.c`, current = `PlayerStatsPCO_v115` (`PlayerStatsPCO_current` is the moddable alias). `RegisterStat(id, new PlayerStat<T>(min, max, init, name, flags))`:

| Enum `EPlayerStats_current` | min | max | init |
|---|---|---|---|
| HEATCOMFORT | -1 | 1 | 0 |
| TREMOR | 0 | 1 | 0 |
| WET (int) | 0 | 1 | 0 |
| ENERGY | 0 | `SL_ENERGY_MAX`=5000 | 600 |
| WATER | 0 | `SL_WATER_MAX`=5000 | 600 |
| DIET | 0 | 5000 | 2500 |
| STAMINA | 0 | `CfgGameplayHandler.GetStaminaMax()` (GameConstants.STAMINA_MAX=100) | 100 |
| SPECIALTY | -1 | 1 | 0 |
| BLOODTYPE (int) | 0 | 128 | `BloodTypes.GenerateBloodType()` |
| TOXICITY | 0 | 100 | 0 |
| HEATBUFFER | -30 | 30 | 0 |

Stomach volume lives in `PlayerStomach` (`classes/playerstomach.c`, `STORAGE_VERSION 106`), not in PCO. Stat levels (`PlayerConstants`, `3_game/playerconstants.c`): `SL_HEALTH_CRITICAL/LOW/NORMAL/HIGH = 15/30/50/80`; `SL_BLOOD_* = 3000/3500/4000/4500`; `SL_ENERGY_* = 0/300/800/3500`; `SL_WATER_* = 0/300/800/3500`. `PlayerBase.GetStatLevelBlood()` maps blood to `EStatLevels` (CRITICAL..GREAT) using those.

### Damage zones (SurvivorBase config)
`class DamageZones`: Head, Brain, Torso, LeftArm, RightArm, LeftHand, RightHand (: LeftHand), LeftLeg, RightLeg (: LeftLeg), LeftFoot, RightFoot (: LeftFoot).

| Zone | Health hp | transferToGlobalCoef | fatalInjuryCoef | componentNames | inventorySlots (coefs) |
|---|---|---|---|---|---|
| Head | 33 | 2 | 0.1 | dmgZone_head | Headgear, Mask, Eyewear (1,1,0.5) |
| Brain | 100 | 1 | 1 | dmgZone_brain | – |
| Torso | 100 | 1 | -1 | dmgZone_torso, _lungs, _spine, _liver, _heart | Vest, Body, Back, … (1,1,0.5,0.1) |
| Left/RightArm | 100 | 0.1 | -1 | dmgZone_leftArm/rightArm | (1) |
| Left/RightHand | 100 | 0.1 | -1 | dmgZone_leftHand/rightHand | Gloves |
| Left/RightLeg | 125 | 0.25 | -1 | dmgZone_leftLeg/rightLeg | Legs |
| Left/RightFoot | 125 | 0.1 | -1 | dmgZone_leftFoot/rightFoot | Feet |

Every zone has Blood hitpoints 100 (transferToGlobalCoef 0) and Shock hitpoints 0 (transferToGlobalCoef 1 or 2 on head). `ArmorType` per zone multiplies incoming `DamageApplied.type`: Head: Projectile Health 1 / Blood 1 / Shock 3; Melee and Infected 0.5/1/1. Legs: Projectile Health 1.2 / Blood 1 / Shock 0.33. Brain: Projectile Health 1, Blood 0, Shock 0.

### Hit -> damage flow
Engine applies `CfgAmmo <ammo> DamageApplied {Health, Blood, Shock}` (order in config: Health, Blood, Shock) × ArmorType coef × transferToGlobalCoef, then calls script `EEHitBy(TotalDamageResult damageResult, int damageType, EntityAI source, int component, string dmgZone, string ammo, vector modelPos, float speedCoef)` (`3_game/entities/entityai.c:875`; `TotalDamageResult.GetDamage(zone, healthType)` / `GetHighestDamage(type)` in `3_game/damagesystem.c`). `DamageType` enum: CLOSE_COMBAT=0, FIRE_ARM=1, EXPLOSION, STUN, CUSTOM (`DT_*` aliases). Script-side damage: `ProcessDirectDamage(int damageType, EntityAI source, string componentName, string ammoName, vector modelPos, float damageCoef = 1.0, int flags = 0)` and `DamageSystem.CloseCombatDamageName(source, target, componentName, ammoTypeName, worldPos)` (`3_game/damagesystem.c:22-25`). There is **no** `EEOnDamageCalculated` in this version.

`PlayerBase.EEHitBy` (`4_world/entities/manbase/playerbase.c:815-896`): logs via `PluginAdminLog.PlayerHitBy`; if Shock damage > 0 sets `m_LastShockHitTime` and reads `cfgAmmo <ammo> unconRefillModifier` into `m_UnconRefillModifier`; calls `GetBleedingManagerServer().ProcessHit(damageResult.GetDamage(dmgZone,"Blood"), source, component, dmgZone, ammo, modelPos)`; interrupts the action manager; `Nonlethal_Base` ammo converts Shock to Health × `GameConstants.PROJECTILE_CONVERSION_PLAYERS = 0.1`; if any Leg/Foot zone Health <= 1, (re)activates `MDF_BROKEN_LEGS`; finally `m_ShockHandler.CheckValue(true)`.

Sample CfgAmmo (`P:\DZ\weapons\projectiles\config.cpp`, DamageApplied Health/Blood/Shock, `bleedThreshold=1`): Bullet_9x19 40/100/40 (unconRefillModifier 6); Bullet_45ACP 40/100/40 (6); Bullet_556x45 110/100/110 (4); Bullet_762x39 110/100/110 (4); Bullet_308Win 150/100/150 (2.75); Bullet_762x54 150/100/150 (2.75); Bullet_12GaugePellets 35/100/35 (1.75). `Bullet_Base: BulletCore { hit=8; }`.

### What kills
- Global Health 0 (engine): `EEKilled(Object killer)` (`playerbase.c:771`) deletes the bleeding manager, `DeactivateAllModifiers()`, `GetHive().CharacterKill`, `SymptomManager.OnPlayerKilled`, corpse insertion.
- Blood below `PlayerConstants.BLOOD_THRESHOLD_FATAL = 2500`: `BleedingCheckMdfr` (`playermodifiers/modifiers/conditions/bleeding.c`) activates and does `player.SetHealth("","",-1000)` plus `PluginAdminLog.BleedingOut`.
- Unconscious in water > `UNCONSCIOUS_IN_WATER_TIME_LIMIT_TO_DEATH = 20` s while last command was swim -> `SetHealth("","",-100)` (`OnUnconsciousUpdate`).
- Car crash: `dmg > GameConstants.CARS_CONTACT_DMG_KILLCREW (3000)` -> `SetHealth(0)`.

## 2. Bleeding

Files: `4_world/classes/bleedingsources/bleedingsourcesmanagerbase.c`, `…server.c`, `…remote.c`, `bleedingsource.c`, `bleedingsourcezone.c`.

**Zones**: `BleedingSourcesManagerBase.Init()` registers 32 zones with `RegisterBleedingZoneEx(name, max_time, bone, orientation, offset, flow_modifier, particle_name, inv_location)`; each gets bit `1 << m_BitOffset` (max `BIT_INT_SIZE` = 32, so a mod cannot add zones without removing some). Names are the hit-selection (fire-geometry) names: Head (MASK slot), Neck (HEADGEAR), Pelvis/Spine/Spine1/Spine2/Spine3 (BODY), LeftShoulder/LeftArm/LeftArmRoll/LeftForeArm, Right…, LeftForeArmRoll/RightForeArmRoll (GLOVES, LOW flow, particle `BleedingSourceEffectLight`), LeftLeg/LeftLegRoll/LeftUpLeg/LeftUpLegRoll, Right…, LeftFoot/RightFoot (LOW, light particle), LeftToeBase/RightToeBase (FEET). Flow modifiers: `BLEEDING_SOURCE_FLOW_MODIFIER_HIGH = 1` (head/neck/torso), `MEDIUM = 0.6` (arms/legs), `LOW = 0.1` (hands/feet). Duration `BLEEDING_SOURCE_DURATION_NORMAL = 300` s (source self-closes after that).

**Adding**: `BleedingSourcesManagerServer.ProcessHit(damage, source, component, zone, ammo, modelPos)`: reads `CfgAmmo <ammo> DamageApplied bleedThreshold` (clamped 0..1). If `source.IsZombie()`: `RandomInt(0,100) <= bloodDamage` -> `AttemptAddBleedingSource(component)` (so infected Blood damage is literally the % chance). Otherwise add when `dmg > maxZoneBlood(100) * (1 - bleedThreshold)` — with `bleedThreshold=1` every bullet hit bleeds; MeleeFist has no bleedThreshold (0 -> needs > 100 blood dmg, never). `AttemptAddBleedingSource(component)` resolves the hit component to a fire-geometry selection name and bit; `AttemptAddBleedingSourceBySelection(name)` and `AttemptAddBleedingSourceDirectly(bit, eBleedingSourceType type, context)` exist for script use. `CanAddBleedingSource` rejects a bit already set in `m_Player.GetBleedingBits()` — one source per zone, so max 32 sources. `eBleedingSourceType { NORMAL, CONTAMINATED }` (CONTAMINATED flow × `BLEEDING_SOURCE_BURN_MODIFIER = 0.65`).

**Blood loss**: server `OnTick` every `TICK_INTERVAL_SEC = 3`; `blood_scale = clamp(InverseLerp(2500, BLEEDING_LOW_PRESSURE_BLOOD=4000, blood), BLEEDING_LOW_PRESSURE_MIN_MOD=0.3, 1)`; each `BleedingSource.OnUpdateServer` does `AddHealth("GlobalHealth","Blood", BLEEDING_SOURCE_BLOODLOSS_PER_SEC(-20) * blood_scale * dt * flow)` -> 20 blood/s per HIGH source at full blood, 12/s MEDIUM, 2/s LOW, down to ×0.3 at low blood. `m_DisableBloodLoss` (`SetBloodLoss`) toggles loss.

**Removing**: `RemoveMostSignificantBleedingSourceEx(item)` (highest flow first), `RemoveAnyBleedingSource()`, `RemoveAllSources()`, `RequestDeletion(bit)` (expiry). On removal the server rolls wound infection: `chance = item.GetInfectionChance()` if an item was used, else `BLEEDING_SOURCE_CLOSE_INFECTION_CHANCE = 0.40` (self-closed); `RandomFloat01 < chance` -> `InsertAgent(eAgents.WOUND_AGENT)`. Item chances: `BandageDressing` 0.05 (dirty) / 0 (clean, `m_Cleanness==1`), `Rag` 0.15 / 0, `SewingKit` 0.3 / 0, ItemBase default 0. Bandaging effectivity: BandageDressing 2.0, Rag 0.5, default 1.0.

**Sync**: `PlayerBase.m_BleedingBits` is `RegisterNetSyncVariableInt("m_BleedingBits")` (`playerbase.c:480`); `SetBleedingBits()` fires `OnBleedingBegin/End` and `SetSynchDirty()`. Client `BleedingSourcesManagerRemote.OnVariablesSynchronized(bits)` diffs old/new masks and creates/removes `BleedingSource` objects, which spawn the particle (`EffectParticle` `BleedingSourceEffect` / `BleedingSourceEffectLight` attached to the bone via `AddChild(particle, boneIdx)`) and drive the `EffectWidgetsTypes.BLEEDING_LAYER` screen indicator (`GetGame().GetMission().GetEffectWidgets().UpdateWidgets(...)`). The HUD badge count comes from `PlayerBase.OnBleedingSourceAdded/Removed` -> `DisplayElementBadge DELM_BADGE_BLEEDING.SetValue(count)`. Persistence: `BleedingSourcesManagerServer.OnStoreSave/Load` (`STORAGE_VERSION 103`; writes active bits, then active_time and type per bit, type since version 121). Shoe/ladder bleeding: `BAREFOOT_MOVEMENT_BLEED_MODIFIER 0.1`, `CHANCE_TO_BLEED_SLIDING_LADDER_PER_SEC 0.3`.

## 3. Shock and unconsciousness

- Shock is the engine health type "Shock" (max 100). `ShockHandler` (`classes/shockhandler.c`) accumulates script-dealt shock (`SetShock(x)`, applied when `m_CumulatedShock >= UPDATE_THRESHOLD 3` or `CheckValue(true)`), multiplied by `m_ShockMultiplier` (set to 0.5 by painkillers, 0.1 by morphine when legs broken), applied via `PlayerBase.GiveShock(-x)` = `AddHealth("","Shock",x)`, synced with `DayZPlayerSyncJunctures.SendShock` into `m_CurrentShock` (`RegisterNetSyncVariableFloat("m_CurrentShock")`). Client side it drives `PPERequester_TunnelVisionEffects` below 95% shock and `SpawnShockEffect` at 33/67/100 intensities.
- **Refill**: `ShockMdfr` (`modifiers/shock.c`), tick 0.35 s: only when `GetGame().GetTime() > m_LastShockHitTime + SHOCK_REFILL_COOLDOWN_AFTER_HIT (1000 ms)` and pulse REGULAR; rate `CfgGameplayHandler.GetShockRefillSpeedConscious()` (default `SHOCK_REFILL_CONSCIOUS_SPEED = 5`/s) or `…Unconscious()` (`SHOCK_REFILl_UNCONSCIOUS_SPEED = 1`/s) × `m_UnconRefillModifier` (ammo `unconRefillModifier`, only while uncon and if `allowRefillSpeedModifier`, cfggameplay.json `ShockHandlingData`); 0 while drowning or standing with broken legs; unconscious speed while swimming/ladder with broken legs.
- **Shock damage from low blood**: `ShockDamageMdfr`, tick 0.5 s, active when conscious, blood <= `SHOCK_DAMAGE_BLOOD_THRESHOLD_HIGH 3000` and 60 s (`UNCONSIOUSS_COOLDOWN_TIME`) after `m_UnconsciousEndTime`; damage/s lerps `SHOCK_DAMAGE_HIGH 5.5` -> `SHOCK_DAMAGE_LOW 6.25` as blood goes 3000 -> 2500.
- **Unconsciousness**: `UnconsciousnessMdfr` (tick 0.5 s): activates when `GetHealth("","Shock") <= UNCONSCIOUS_THRESHOLD 25` -> `DayZPlayerSyncJunctures.SendPlayerUnconsciousness(player,true)` (juncture `SJ_UNCONSCIOUSNESS = 11`) which sets `m_ShouldBeUnconscious`; the command handler in `PlayerBase.OnScheduledTick`/`CommandHandler` starts `COMMANDID_UNCONSCIOUS`, `OnUnconsciousStart()` (drops hands item on client, VoN off, `m_IsUnconscious` net-synced bool), `OnUnconsciousUpdate(pDt,…)` increments `m_UnconsciousTime`, syncs `m_ShockSimplified` (0..`SIMPLIFIED_SHOCK_CAP`) and drives `PPERequester_UnconEffects`. Deactivates when Shock >= `CONSCIOUS_THRESHOLD 50` **and** `GetPulseType() == EPulseType.REGULAR`; wake-up only after `m_UnconsciousTime > 2` s (`hcu.WakeUp(STANCEIDX_PRONE)`), sets `m_UnconsciousEndTime`. There are **no fixed min/max uncon durations**; duration = time for shock to climb from <=25 to 50 at 1/s × modifier (~25 s base, longer with low `unconRefillModifier`, e.g. 9x19 ×6 shortens it). `PlayerBase.RequestUnconsciousness(bool)` is the script entry.
- **Pulse / "cardiac"**: `EPulseType { REGULAR, IRREGULAR }` (`3_game/enums/epulsetype.c`), `PlayerBase.m_PulseType` with `GetPulseType/SetPulseType` — the only vanilla setter is `Defibrillator.DischargeServer` (`victim.SetPulseType(!victim.GetPulseType()); victim.SetHealth("","Shock",0)`), so an irregular pulse blocks waking and shock refill until defibrillated. `HeartAttackMdfr` exists (Shock -2/s, then Health -0.2/s at Shock <= 0) but is only activatable by script (`DisableActivateCheck`). Not persisted; m_PulseType is not net-synced (sent via `RPC_CHECK_PULSE`).
- **CPR**: `ActionCPR` (`useractionscomponent/actions/continuous/medical/actioncpr.c`): continuous, `CAContinuousRepeat(1 s)`, `CMD_ACTIONFB_CPR`, crouch, `ContinuousInteractActionInput`, condition `target.IsUnconscious() && !holding heavy item`, each 1-s loop `OnFinishProgressServer` -> `other_player.GiveShock(5)`; hides the hands item. Registered on the target via `PlayerBase.SetActionsRemoteTarget`.

## 4. Modifiers

`ModifiersManager` (`classes/playermodifiers/modifiersmanager.c`, `STORAGE_VERSION 121`) owns `ModifierBase` instances keyed by `eModifiers` (`emodifiers.c`: MDF_TEMPERATURE=1, BLOOD_REGEN, BURNING, HEALTH_REGEN, TREMOR, HUNGER, FEVER, COMMON_COLD, THIRST, BLEEDING, BLINDED, HEART_ATTACK, STUFFED, BONE_REGEN, HEALTH, POISONING, HEMOLYTIC_REACTION, STOMACH, STAMINACALC, IMMUNE_SYSTEM, INFLUENZA, SHOCK, BROKEN_LEGS, BROKEN_ARMS, CHOLERA, TESTING, SALMONELLA, BRAIN, VOMITSTUFFED, SALINE, SHOCK_DAMAGE, UNCONSCIOUSNESS, WETNESS, IMMUNITYBOOST, ANTIBIOTICS, TOXICITY, BREATH_VAPOUR, WOUND_INFECTION(legacy), WOUND_INFECTION1, WOUND_INFECTION2, DISINFECTION, CHARCOAL, MORPHINE, PAINKILLERS, EPINEPHRINE, HEATBUFFER, FATIGUE, CONTAMINATION1-3, AREAEXPOSURE, MASK, FLIES, DROWNING, COUNT). `Init()` calls `AddModifier(new XMdfr)`; a mod adds one with `modded class ModifiersManager { override void Init(){ super.Init(); AddModifier(new MyMdfr); } }` and a new eModifiers value (ID must be >= 1). `ModifierBase` API: `Init()`, `ActivateCondition/DeactivateCondition(PlayerBase)`, `OnActivate/OnReconnect/OnDeactivate`, `OnTick(player, deltaT)`, fields `m_TickIntervalInactive` (default 5), `m_TickIntervalActive` (3), `m_IsPersistent`, `m_TrackActivatedTime`, `m_SyncID` (`eModifierSyncIDs` bitmask into net-synced `m_SyncedModifiers`, 32 bits, used: WOUND_INFECT_1=1, WOUND_INFECT_2=2, CONTAMINATION=4, CONTAMINATION2=8, ZONE_EXPOSURE=16, DROWNING=32), `DisableActivateCheck()/DisableDeactivateCheck()`, `SetLock`. Manual control: `GetModifiersManager().ActivateModifier(id)` / `DeactivateModifier(id, trigger=true)` / `IsModifierActive(id)`. Constants `DEFAULT_TICK_TIME_ACTIVE 3`, `_SHORT 1`, `INACTIVE 3`, `INACTIVE_LONG 10`.

Disease agents (`3_game/enums/eagents.c`): CHOLERA 1, INFLUENZA 2, SALMONELLA 4, BRAIN 8, FOOD_POISON 16, CHEMICAL_POISON 32, WOUND_AGENT 64, NERVE_AGENT 128 (max 32). Agent params in `4_world/classes/transmissionagents/agents/*.c`; `PlayerAgentPool.GrowAgents` adds `invasibility*dt` when `agent.m_Potency <= player.GetImmunityLevel()` (immunity = avg of normalized energy, water, health, blood; levels at 0.95/0.65/0.35/0.15) else `-dieOffSpeed*dt`, clamped to `m_MaxCount`.

| Agent | invasibility/s | maxCount | potency | dieOff/s | antibiotics resistance |
|---|---|---|---|---|---|
| Cholera | 0.15 | 1000 | HIGH | 0.45 | 0 |
| Influenza | 0.33 | 1000 | MEDIUM | 0.66 | 0 (autoinfect 40%/h when HeatComfort < -0.3) |
| Salmonella | 0.75 | 300 | HIGH | 1 | 1 (immune) |
| Brain | 1 | 5000 | GREAT | 1 | 1 |
| FoodPoison | 1 | 400 | CRITICAL | 1 | 0.5 |
| Chemical | 0 | 500 | CRITICAL | 0.1 | 1 |
| Wound | 0.208 (250 in ~20 min) | 500 | GREAT | 1 | 1 at stage 1, 0.5 at stage 2; grows during antibiotics only in stage 1 |
| Nerve | 0 | 500 | CRITICAL | 0.1 | 0.5 |

Medical modifiers (tick = `m_TickIntervalActive`):

| Class (file under `playermodifiers/modifiers/`) | Tick s | Activate | Deactivate | Effect per tick |
|---|---|---|---|---|
| `BleedingCheckMdfr` (conditions/bleeding.c) | 3 | Blood < 2500 | never | OnActivate: `SetHealth("","",-1000)` (death) |
| `BloodRegenMdfr` | 3 | Blood <= max | Blood >= max | `+0.3/s × waterMod × energyMod` (mods 1 / 0.5 at MEDIUM / 0 at LOW or worse) |
| `HealthRegenMdfr` | 3 | always | never | `GetHealthRegenSpeed()` = lerp(`HEALTH_REGEN_MIN 0.005`, `MAX 0.03`, blood 2500..5000)/s to GlobalHealth; ×`DAMAGE_ZONE_BLOOD_REGEN_MODIFIER 0.7` to arms/hands/torso, ×1.4 head; legs `+LEG_HEALTH_REGEN 1` per tick (not per s) when not broken, `0.18` when broken/splinted |
| `ShockMdfr` (shock.c) | 0.35 | always | never | shock refill, see §3 |
| `ShockDamageMdfr` | 0.5 | blood <= 3000, conscious, 60 s after uncon | inverse | Shock −5.5..−6.25/s |
| `UnconsciousnessMdfr` | 0.5 | Shock <= 25 | Shock >= 50 & REGULAR pulse | sync junctures |
| `BrokenLegsMdfr` (conditions/brokenlegs.c), persistent | 0.5 | by `ActivateModifier` from EEHitBy (leg/foot Health <= 1) or fall | Right+LeftLeg Health >= 100 | OnActivate `SetBrokenLegs(-BROKEN_LEGS)` (negative = initial, triggers `DropHeavyItem`, `BrokenLegForceProne`, `+20` shock, `SetLegHealth()` zeroes 4 leg zones), NTF_FRACTURE; tick `UpdateBrokenLegs` -> `BrokenLegWalkShock`; OnDeactivate removes `Splint_Applied` |
| `SalineMdfr`, persistent | 3 | `ActivateModifier(MDF_SALINE)` | after `500/3 ≈ 166.7` s | Blood `+SALINE_BLOOD_REGEN_PER_SEC 3`/s, Water `+2.1`/s (total 500 blood) |
| `HemolyticReactionMdfr`, persistent | 3 | script (bad transfusion) | after 500/3 s | Blood `−HEMOLYTIC_BLOOD_DRAIN_PER_SEC 7`/s (≈1167 total) |
| `PainKillersMdfr`, persistent | 1 | pills | `LIFETIME 240` s | ShockHandler multiplier 0.5 if legs broken; injury anim override PAIN_KILLERS_LVL0, LVL1 after 15 s |
| `MorphineMdfr`, persistent | 1 | injection | 60 s | shock multiplier 0.1 if legs broken; anim override MORPHINE (walk normally) |
| `EpinephrineMdfr`, persistent | 1 | injection | 60 s | OnActivate `GiveShock(100)`, stamina set 100, `EStaminaMultiplierTypes.EPINEPHRINE` depletion modifier |
| `DisinfectionMdfr`, persistent | 3 | disinfect action | 100 s | WOUND_AGENT `−invasibility×dt` (×2 unless stage 2); OnDeactivate in stage 1: `AddAgent(WOUND_AGENT,-10000)` (cures) |
| `WoundInfectStage1Mdfr` (diseases/woundinfection.c), sync bit 1 | 3 | WOUND_AGENT >= 1 and stage 2 inactive | inverse | SYMPTOM_PAIN_LIGHT every 18–26 s |
| `WoundInfectStage2Mdfr`, sync bit 2 | 3 | WOUND_AGENT >= 250 | <= 0 | hand shiver; every 6–12 s PAIN_HEAVY and Health `−(0.04 + regenSpeed)×elapsed` unless antibiotics active (then PAIN_LIGHT) |
| `FeverMdfr` (conditions/fever.c) | 1 | Cholera, Influenza or WoundInfect2 active | inverse | Water `−WATER_LOSS_FEVER 0.2`/s, SYMPTOM_HOT every 12–18 s, NTF_FEVERISH, FEVERBLUR |
| `InfluenzaMdfr` | 3 | INFLUENZA >= 300 | <= 200 | cough chance `normalized/RandomInt(5,20)` |
| `CholeraMdfr` | 3 | CHOLERA >= 250 | <= 50 | Water `−0.5×max(0.1,norm)`/s; vomit chance `10 + 30×norm` % if stomach >= 200 (vomit −450 water, −310 energy) |
| `SalmonellaMdfr` | 3 | >= 60 | <= 20 | vomit `10 + 20×norm` %, PAIN_LIGHT every 12–18 s |
| `BrainDiseaseMdfr` | 3 | BRAIN >= 2000 | <= 0 | laughter chance norm/8, kuru shake via `SendKuruRequest` every 1–4 s |
| `PoisoningMdfr` (FOOD_POISON), persistent | 3 | >= 150 | <= 0 | vomit 60–120/h eased, −70 water −55 energy |
| `AntibioticsMdfr`, persistent | 3 | pills | 300 s | `AntibioticsAttack(1×dt)`: each agent `−= attack × (1 − resistance)` |
| `CharcoalMdfr`, persistent | 3 | pills | 300 s | after 200 s: SALMONELLA `−2.85/s` |
| `ImmunityBoost` (vitamins), persistent | 1 | pills | `VITAMINS_LIFETIME_SECS 300` | `SetImmunityBoosted(true)` |
| `ImmuneSystemMdfr` | 3 | always | never | `ImmuneSystemTick(immunity×dt)`; toggles NTF_SICK / NTF_PILLS from `HasDisease()`/`HasHealings()` counters |
| `HeartAttackMdfr`, persistent | 3 | script only | script only | see §3 |

Heavy-metal poisoning is **not present** (only CHEMICAL_POISON handled by `ContaminationStage1-3Mdfr`, not read here). `eBrokenLegs { NO_BROKEN_LEGS=0, BROKEN_LEGS=1, BROKEN_LEGS_SPLINT=2 }`; `PlayerBase.m_BrokenLegState` is net-synced (`RegisterNetSyncVariableInt("m_BrokenLegState", -2, 2)`), negative = first activation; `GetBrokenLegs()` returns `AbsInt`. Broken-leg shock constants: `BROKEN_LEGS_INITIAL_SHOCK 20`, walk `LOW/MID/HIGH_SHOCK_WALK 4/6/8` by avg leg health thresholds 75/25, crouch ×0.5, swim 2, roll 10, light/heavy melee swing 10/25, stand 0. Splint: `ApplySplint()` adds 33% of missing health to the 4 leg zones, state -> BROKEN_LEGS_SPLINT, `Splint_Applied` created in slot `Splint_Right`.

## 5. Medical items and actions

Items (`4_world/entities/itembase/...`; config `P:\DZ\gear\medical\config.cpp`):

| Item class | Base | Config qty | Actions (SetActions) | Effect |
|---|---|---|---|---|
| `BandageDressing` | ItemBase | 4 uses (`varQuantityMax=4`), weight 115 | ActionBandageTarget/Self | effectivity 2.0 -> `UATimeSpent.BANDAGE 4 / 2 = 2 s`; infection 0.05 dirty / 0 clean |
| `Rag` | ItemBase | 6 (`gear/consumables`) | Bandage, Gag, crafting | effectivity 0.5 -> 8 s; infection 0.15/0 |
| `SewingKit` | – | – | ActionSewSelf/Target (`SEW_CUTS 8` s, −20 qty) | infection 0.3/0 |
| `SalineBagIV` | Inventory_Base | – | ActionGiveSalineTarget/Self | `UATimeSpent.SALINE 2` s, activates MDF_SALINE (500 blood over 167 s), item deleted |
| `SalineBag` + `StartKitIV` | Inventory_Base | – | craft -> SalineBagIV | |
| `BloodBagEmpty` | BloodContainerBase | 0 ml, liquid type init 4 | ActionCollectBloodTarget/Self (`COLLECT_BLOOD 10` s) | becomes `BloodBagFull` with `qty = fraction × 500`, donor `AddHealth("","Blood", −qty)`, liquid type = donor blood type, agents transferred |
| `BloodBagFull` -> `BloodBagIV` (+StartKitIV) | | 500 ml | ActionGiveBloodTarget/Self | `CAContinuousQuantityBloodTransfer(UAQuantityConsumed.BLOOD 50 ml/s, UATimeSpent.BLOOD 2)`; if compatible `AddHealth("","Blood", spent)` |
| `BloodSyringe` | BloodContainerBase | 20 ml | ActionGiveBlood | same; turns into `Syringe` |
| `Morphine` | Inventory_Base | 1 use, weight 60 | ActionInjectMorphineTarget/Self (ActionSingleUseBase, `CMD_ACTIONFB_INJECTION`, crouch) | `OnApply` -> MDF_MORPHINE 60 s; deleted |
| `Epinephrine` | Inventory_Base | 1 use | ActionInjectEpinephrineTarget/Self | MDF_EPINEPHRINE 60 s (+100 shock, full stamina) |
| `PainkillerTablets` | Edible_Base | 12 pills | ActionConsumeSingle/ForceConsumeSingle (`UAQuantityConsumed.DEFAULT 1`) | `OnConsume` -> MDF_PAINKILLERS 240 s |
| `TetracyclineAntibiotics` | Edible_Base | 12 | Consume | MDF_ANTIBIOTICS 300 s |
| `CharcoalTablets` | Edible_Base | 12 | Consume | MDF_CHARCOAL 300 s |
| `VitaminBottle` | Edible_Base | 50 | Consume | MDF_IMMUNITYBOOST 300 s |
| `Splint` | Inventory_Base | – | ActionSplintTarget/Self (`APPLY_SPLINT 10` s, condition `GetBrokenLegs()==BROKEN_LEGS` and no splint) | `ApplySplint`, `Splint_Applied` (Clothing) in `Splint_Right` |
| `BloodTestKit` | Inventory_Base | 1 use | ActionTestBloodTarget/Self (`TEST_BLOOD 5` s) | `PluginLifespan.UpdateBloodType/Visibility` -> `m_HasBloodTypeVisible` (net-synced), target client message with "A+" etc. |
| `DisinfectantSpray` | Edible_Base | 500 ml | ActionDisinfectTarget/Self (`UATimeSpent.DEFAULT 1` s) | uses 15% of max qty (75 ml); MDF_DISINFECTION 100 s |
| `DisinfectantAlcohol` | Edible_Base | 200 | Disinfect, WashHands | 10% (20 ml) |
| `IodineTincture` | Edible_Base | 250 | Disinfect, WashHands | 5% (12.5 ml) |
| `Defibrillator` | ItemBase | `defibChargeTime 8.35`, `defibEnergyNeededPerCharge 9` | ActionDefibrilateTarget/Self (`DEFIBRILATE 3` s) | toggles pulse type, Shock -> 0 |
| `Thermometer` | Inventory_Base | – | ActionMeasureTemperatureSelf/Target (`MEASURE_TEMP 12` s) | RPC_SYNC_THERMOMETER with 36.0–36.5 °C, or 38.5–39.0 if MDF_FEVER |
| `AntiChemInjector`, `InjectionVial`, `Syringe`/`ClearSyringe` | | | | contamination items (not read) |

Disinfect action condition: `IsBleeding()` or synced WOUND_INFECT_1/2 bit. `ActionCheckPulse` (`ActionInteractBase`, no item, instant, `CCTMan(UAMaxDistances.DEFAULT 2.0)`, condition target alive) server-sends `RPC_CHECK_PULSE` with `GetStatLevelBlood()` plus `TARGET_IRREGULAR_PULSE_BIT (1<<31)`; message key `#pulse_{strong|decent|moderate|weak|faint}[_irregular]` by EStatLevels GREAT..CRITICAL. It does **not** reveal blood type. Bandage actions: `ActionBandageBase.ApplyBandage` -> `RemoveMostSignificantBleedingSourceEx(item)`, `TransmitAgents(item, player, AGT_ITEM_TO_FLESH)`, −1 quantity or delete. Bandages are not edible.

**Blood types** (`4_world/static/bloodtype.c`): 8 liquid constants `LIQUID_BLOOD_0_P/0_N/A_P/A_N/B_P/B_N/AB_P/AB_N`, generation weights 42/10/25/5/9/3/2/2 %. `MatchBloodCompatibility(bloodtypetarget, donorType)`: 0− donor fits everyone; 0+ -> 0+,0−... (standard ABO/Rh: recipient may receive own type, O of same/neg Rh; AB+ accepts all). Mismatch: if `blood_obtained > HEMOLYTIC_RISK_SHOCK_THRESHOLD 75` -> `SetHealth("","Shock",0)` + `m_UnconsciousEndTime = -60` (instant uncon); if `> HEMOLYTIC_REACTION_THRESHOLD 175` -> `MDF_HEMOLYTIC_REACTION`. Transfusion also removes CHEMICAL_POISON agents `×0.25` per ml if the bag is clean.

## 6. Sync, persistence and extension hooks

- **Persistence**: `PlayerBase.OnStoreSave(ParamsWriteContext ctx)` / `OnStoreLoad(ctx, int version)` (`playerbase.c:6601/6641`) write, in order: inventory FSM, lifespan, `PlayerStats.SaveStats`, `ModifiersManager`, `AgentPool` (`STORAGE_VERSION 100`), `SymptomManager` (121), `BleedingManagerServer` (103), `PlayerStomach` (106), `GetBrokenLegs()` (version >= 116), persistent flags (>= 125). Pattern for a mod: `modded class PlayerBase { override void OnStoreSave(ctx){ super.OnStoreSave(ctx); ctx.Write(x); } override bool OnStoreLoad(ctx, version){ if(!super.OnStoreLoad(ctx,version)) return false; if(!ctx.Read(x)) return false; return true; } }` — version is `GetGame().SaveVersion()`, a mod should write its own sub-version first.
- **Net sync**: `RegisterNetSyncVariableInt/Bool/Float(name[, min, max])` in the constructor (vanilla list at `playerbase.c:474-502`: m_BloodType, m_ShockSimplified, m_BleedingBits, m_HealthLevel, m_BrokenLegState, m_SyncedModifiers, m_IsUnconscious, m_HasBloodTypeVisible, m_CurrentShock…), `SetSynchDirty()`, client `OnVariablesSynchronized()`.
- **RPC**: `GetGame().RPCSingleParam(target, ERPCs.X, Param, guaranteed, identity)` and `ScriptRPC rpc; rpc.Write(..); rpc.Send(target, ERPCs.X, true, identity)`; handled in `PlayerBase.OnRPC(sender, rpc_type, ctx)`. `ERPCs` (`3_game/enums/erpcs.c`): RPC_CHECK_PULSE, RPC_SHOCK, RPC_SYNC_THERMOMETER, RPC_USER_ACTION_MESSAGE, RPC_SYNC_DISPLAY_STATUS, RPC_PLAYER_SYMPTOM_ON/OFF, RPC_DAMAGE_VALUE_SYNC… `DayZPlayerSyncJunctures` (`4_world/entities/dayzplayersyncjunctures.c`) for command-synchronous events: SJ_UNCONSCIOUSNESS=11, SJ_BROKEN_LEGS=21, SJ_SHOCK=22, SJ_INJURY=1, SJ_DAMAGE_HIT=0, SJ_KURU_REQUEST=15; `SendPlayerUnconsciousness`, `SendShock`, `SendBrokenLegsEx`, `SendInjury`.
- **Actions**: `ActionBase` (`useractionscomponent/actionbase.c`) fields `m_Text`, `m_CommandUID`, `m_StanceMask`, `m_FullBody`, `m_LockTargetOnUse`, `m_SpecialtyWeight`, `m_ConditionItem` (`CCINone/CCINonRuined/CCINotRuinedAndEmpty`), `m_ConditionTarget` (`CCTSelf/CCTMan(dist)/CCTNone`); hooks `CreateConditionComponents`, `ActionCondition(player,target,item)`, `OnStartServer/Client`, `OnExecuteServer`, `OnEndServer`, `HasTarget`, `HasProgress`, `GetInputType`, `CanBeUsedInRestrain/InVehicle/OnBack/Swimming/Raised`. `ActionContinuousBase` + `ActionContinuousBaseCB.CreateActionComponent()` with `CAContinuousTime(seconds)` / `CAContinuousRepeat(period)` / `CAContinuousQuantityRepeat(qtyPerSec, repeat)`; `OnFinishProgressServer`, `OnEndAnimationLoopServer`. `ActionSingleUseBase` for instant. Registration: every action class must be in `ActionConstructor.RegisterActions(TTypenameArray actions)` (`actionconstructor.c:27`) — mod via `modded class ActionConstructor { override void RegisterActions(TTypenameArray a){ super.RegisterActions(a); a.Insert(ActionMine); } }`; then attach with `override void SetActions(){ super.SetActions(); AddAction(ActionMine); }` on the item (`ItemBase.AddAction(typename)` `itembase.c:304`), or `PlayerBase.SetActions(out TInputActionMap)` / `SetActionsRemoteTarget` for item-less actions. `UATimeSpent`, `UAQuantityConsumed`, `UAMaxDistances` in `actionconstants.c`. Messages: `player.SetLastUAMessage(text)`, `LAST_UA_MSG_LIFETIME 30` s.
- **PPE**: `PPERequesterBank` (`3_game/ppemanager/pperequesterbank.c`) registers REQ_BLOODLOSS (`PPERequester_BloodLoss.SetBloodLossLevel`, Glow saturation; driven by `BloodLoss` symptom from `TransferValues.GetBlood()` = InverseLerp(3000, 5000, blood)), REQ_UNCONEFFECTS, REQ_TUNELVISSION (shock), REQ_SHOCKHITEFFECTS, REQ_HEALTHHITEFFECTS, REQ_PAINBLUR, REQ_FEVEREFFECTS, REQ_DEATHEFFECTS, REQ_DROWNING, REQ_CONTAMINATEDAREA, REQ_FLASHBANGEFFECTS… Mods add with `modded class PPERequesterRegistrations { void PPERequesterRegistrations(){ PPERequesterBank.RegisterRequester(MyReq); } }` (pattern shown commented at line 233). `GetRequester(PPERequester_X).Start(Param)/Stop()`.
- **HUD**: `NotifiersManager` (`classes/playernotifiers/notifiersmanager.c`) `Init()` inserts `HungerNotfr…FracturedLegNotfr`; `eNotifiers` (NTF_HEALTHY, NTF_BLEEDISH, NTF_HUNGRY, NTF_THIRSTY, NTF_STUFFED, NTF_SICK, NTF_WETNESS, NTF_WARMTH, NTF_FEVERISH, NTF_BLOOD, NTF_LIVES, NTF_STAMINA, NTF_PILLS, NTF_HEARTBEAT, NTF_FRACTURE, NTF_COUNT; `MAX_COUNT 64`). A notifier extends `NotifierBase`, overrides `GetNotifierType()`, `GetObservedValue()`, `DisplayTendency(delta)` or `DisplayBadge/HideBadge`, and writes to `GetVirtualHud().GetElement(eDisplayElements.X)` (`virtualhud/_constants.c`: DELM_BADGE_STUFFED/WET/SICK/POISONED/FRACTURE/BLEEDING/PILLS/HEARTBEAT, DELM_TDCY_HEALTH/BLOOD/TEMPERATURE/ENERGY/WATER/BACTERIA). `NTFKEY_*` constants (THIRSTY 1 … HEARTBEAT 16) are the keys the client HUD (`5_mission/gui/ingamehud.c`) matches; `DisplayStatus` syncs them. Activate from server with `GetNotifiersManager().ActivateByType(eNotifiers.X)`. Add a notifier: `modded class NotifiersManager { override void Init(){ super.Init(); m_Notifiers.Insert(new MyNotfr(this)); } }` plus a new eNotifiers id < 64 and HUD widget work.
- **Hit hooks**: `EEHitBy` (above), `EEHitByRemote(damageType, source, component, dmgZone, ammo, modelPos)` (client of the attacker), `EEKilled(Object killer)`, `OnPlayerRecievedHit()` (client), `PluginAdminLog.PlayerHitBy/PlayerKilled/UnconStart/BleedingOut`.

## 7. Melee, infected, fall, vehicle and fire damage

- Infected: `ZombieBase` (`4_world/entities/creatures/infected/zombiebase.c:668-683`) uses `DamageSystem.CloseCombatDamageName(this, target, target.GetHitComponentForAI(), ammo, pos)`; ammo per infected type from `cfgVehicles <Zmb> AttackActions AttackShort/AttackLong/AttackRun ammoType` (`P:\DZ\characters\zombies\config.cpp`); heavy attacks use "MeleeZombie". CfgAmmo (`P:\DZ\weapons\melee\config.cpp`, type "Infected", Health/Blood/Shock, bleedThreshold): MeleeZombie 5/5/10 (0.27); MeleeZombieFemale 7.5/10/15 (0.2); MeleeZombieMale 7.5/10/15 (0.25); Soldier/Police/Firefighter 10/15/15 (0.3); Mummy 10/75/35 (0.75, armorDamage 2). Because of the zombie branch in `ProcessHit`, bleed chance = Blood damage % (10–15 % per hit for common infected). Head ArmorType Infected halves Health damage.
- Player melee: MeleeFist 10/0/15, MeleeFist_Heavy 15/0/20 (no blood -> never bleeds); MeleeDamage base 5/0/15; MeleeWolf 20/100/12 (bleedThreshold 1); BarbedWireHit 1/100/0 (0.8).
- Fall: `DayZPlayerImplementFallDamage` (`4_world/entities/dayzplayerimplementfalldamage.c`): no damage <= `FD_DMG_FROM_HEIGHT 2.5` m; legs take `EaseInOutQuart(height/8) × 100 × Random(0.8,1.5)` via `DamageAllLegs` (+100 at >= `FD_MAX_HEIGHT_LEG_BREAK 8` m -> guaranteed break, since EEHitBy breaks legs at zone Health <= 1); global via `ProcessDirectDamage(DT_CUSTOM, self, "", "FallDamage", pos, DamageCoef)` with coef `height − 2.5` (100 at >= `FD_MAX_DMG_AT_HEIGHT 15`); `FallDamage` ammo = Health 7.5 / Blood 0 / Shock 9.5 (type "Falling").
- Vehicles (`4_world/entities/vehicles/carscript.c:912-995`): contact `dmg = impulse × m_dmgContactCoef`; ignored below `CARS_CONTACT_DMG_MIN 150`; >= `CARS_CONTACT_DMG_THRESHOLD 750` -> `DamageCrew`: `> KILLCREW 3000` -> `SetHealth(0)`, else Shock −lerp(50,110) and Health −lerp(2,99) by InverseLerp(750,3000,dmg) via `AddHealth`. Being hit by a car: `TransportHit: MeleeDamage` ammo (Health 1…, type "TransportHit").
- Fire: `FireplaceBase.CreateAreaDamage()` (`fireplacebase.c:2403`) — `AreaDamageLoopedDeferred`, extents ±0.3 × 0.75 m, loop 0.5 s, hit zones Head/Torso/hands/legs/feet, ammo `FireDamage` = Health 7.5 / Blood 0 / Shock 0 (type "Melee"). Burn wounds elsewhere use `eBleedingSourceType.CONTAMINATED`.

### Not found / caveats
`EEOnDamageCalculated` does not exist in this script base. No "HeavyMetal" modifier exists. Min/max unconscious duration are not constants (emergent from shock refill). `cfggameplay.json` can override shock refill speeds (`ITEM_ShockHandlingData`, `3_game/cfggameplaydatajson.c:71-73`). Drowning depletion defaults: stamina/health/shock 10 (`ITEM_DrowningData`).

# ACE3 (Steam Workshop 463939057) — full digest

Research for DRP_Medical. Written 2026-11-01 from the ACE3 v3.21.2 release build and the GitHub source at commit 1ee8a511 (2026-10-31).

Detail files (verbatim technical digests, verified against code):

- [Medical core](../research_notes/ACE3%20study/medical_core.md) — data model, damage → wound pipeline, vitals formulas, state machine, death, blood, all core settings, API and events
- [Medical treatment, GUI, feedback, AI](../research_notes/ACE3%20study/medical_treatment_gui_feedback_ai.md) — every item and treatment action, bandage effectiveness matrix, medication pharmacology, treatment settings, menu layout, screen/audio effects, AI medic logic
- [Framework and architecture](../research_notes/ACE3%20study/framework_architecture.md) — repo layout, HEMTT build, macro system, CBA dependency, common library, interaction menu, settings, Rust extension, localisation, licence
- [Feature catalogue](../research_notes/ACE3%20study/feature_catalogue.md) — every non-medical addon grouped by area, with settings and dependencies

Local copies: `C:\Users\chris\ACE3-study\@ace` (release build, 188 PBOs, 230 MB, key `ace_3.21.2.113.bikey`), `C:\Users\chris\ACE3-study\ace3-source` (git checkout, scripts and configs only, no binary assets), `C:\Users\chris\ACE3-study\ace3_3.21.2.zip` (the release archive).

---

## 1. What the Workshop item is

| | |
|---|---|
| Title | ace |
| Game | **Arma 3** (app 107410), not DayZ |
| Author | acemod (the ACE Team: former AGM, CSE and ACE2 developers) |
| Posted / updated | 18 Jun 2015 / 18 Aug 2026 |
| Steam file size | 239.8 MB |
| Required item | CBA_A3 (Community Base Addons) |
| Tags | Mod, Content Review, x64 |
| Ratings / subscribers / favourites | 12,096 / 1,471,043 / 45,309 |
| Licence | GPL v2; source at github.com/acemod/ACE3; docs at ace3.acemod.org |
| Current version | 3.21.2 (requires Arma 3 2.22 and CBA 3.18.5) |

ACE3 is the standard "realism" overhaul for Arma 3: a 3D interaction menu, a full medical simulation, advanced ballistics, logistics (cargo, towing, refuel, repair), explosives, captives, missile guidance, equipment devices, and compatibility layers for the major content mods. It is built modularly as 188 PBOs so communities can drop components they do not want, and every component is tuned through CBA settings.

How it was obtained: the Steam page was read in the browser. steamcmd was installed and tried twice with an anonymous login; Steam refuses anonymous downloads of this item (`Download item 463939057 failed (Failure)`), and signing in with a Steam account is not something this session does. The GitHub release v3.21.2, published the same day as the Workshop update, is the same build (`ace3_3.21.2.zip`, 177 MB) and was downloaded instead, together with a scripts-only clone of the source so that functions could be read rather than de-PBO'd.

Recent change log (GitHub releases): 3.21.2 (Aug 2026) fixes 6.5 Creedmoor strings and a respawn setName error, adds a 12-gauge slug, uses Arma 2.22's `skipWhenAnyAddonPresent` for medical/realistic names. 3.21.1 (Aug 2026). 3.21.0 (Apr 2026) added the MILR IR rangefinder, CWR3 and SPEX compat, attaching explosives to objects, custom on-fire screams, medical state (de)serialisation hooks, an API to add wounds directly to units, SpO2 duty factors, and optimised medical handling of uninjured AI.

## 2. Size and shape

| | |
|---|---|
| Addons / optionals | 188 / 8 |
| SQF files / lines | 2,872 / 147,084 |
| Functions (`fnc_*.sqf`) | 2,297 |
| config.cpp files | 300 |
| Stringtables / keys / languages | 161 / 4,313 / 16 |
| Rust extension | 2,367 lines (ballistics, artillery tables, FCS, clipboard, window focus) |
| Medical addons | 11 PBOs, about 11,000 lines of script |

Largest addons by function count: common (272), arsenal (132), atragmx (101), medical_treatment (76), zeus (69), missileguidance (67), interaction (56), spectator (54).

## 3. Architecture in brief

- **Everything stands on CBA.** Extended event handlers hook every class init, per-frame handlers and delayed execution schedule work, `CBA_fnc_addSetting` registers 560 settings with server/client/mission precedence, `CBA_fnc_localEvent/targetEvent/globalEvent/serverEvent` carry all networking, keybinds and a config-driven state machine come from CBA too. ACE adds almost no infrastructure of its own.
- **One PBO per feature.** Each addon has `config.cpp` (CfgPatches with `requiredAddons`), `XEH_preStart/preInit/postInit`, a `functions/` folder of one function per file compiled through `PREP` macros, `initSettings.inc.sqf`, and `stringtable.xml`. Dependency chain: `ace_main` → `ace_common` → `ace_interaction` → most features. Config-only addons depend only on common.
- **Common** (262 functions) supplies the progress bar for timed actions, interaction gating (`canInteractWith` with pluggable named conditions), ownership claims, synced and JIP events, status effects (captive, block damage, force walk, hide, lock inventory), inventory helpers, geometry, and version checking.
- **Interaction menu.** A 3D radial menu rendered from config classes (`ACE_Actions` on other objects, `ACE_SelfActions` on yourself), each node having `displayName`, `condition`, `statement`, `icon`, a 3D `position` or model `selection`, children, and a `modifierFunction` to recolour the icon at runtime. Body-part nodes (head, torso, four limbs) are the hook the medical system hangs its actions on.
- **Settings.** All in CBA settings now; the old `ACE_Settings` config class is a compatibility shim. Settings are exported and forced through CBA's own UI.
- **Extension.** A Rust DLL for maths too heavy for SQF (bullet simulation, artillery range tables, fire control). Medical is pure script.
- **Build.** HEMTT (`hemtt dev/build/release`), CI on GitHub Actions, GPLv2, 16-language stringtables, a Jekyll docs site with 244 wiki pages.

## 4. Feature map (non-medical)

Full entries with settings and dependencies are in the feature catalogue. Headlines:

- **Weapons and ballistics**: advanced ballistics (drag models, wind, spin drift, Coriolis), scope adjustment, overheating and jamming, magazine repacking, hidden round counts, recoil, safe mode, crew-served weapons assembled from tripod plus gun bag, the Mk6 mortar with range tables, realistic names.
- **Explosives and grenades**: placement and trigger types, advanced throwing with arc preview, fragmentation and spall simulation, mine detectors, chemlights, attach-to-vehicle.
- **Vehicles**: speed limiter and cruise control, component-based armour damage with cook-off, fire control systems, hunter-killer turret slaving, vehicle locks, periscope viewports, quick mount.
- **Aircraft and missiles**: a missile guidance framework (laser, IR, radar, SACLOS, wire-guided) with a dozen missile addons, pylon loadout editor, fast-roping, parachutes, G-forces.
- **Logistics**: cargo loading by size and space, towing and refuelling with physical ropes and hoses, rearm from supply vehicles, repair with spare parts and engineer levels, fortify with per-side budgets, trenches, sandbags, concertina wire, ladders, wire cutters.
- **Player interaction**: captives (restrain, escort, frisk, surrender), dragging and carrying, disarming, gestures, pointing, nametags, dog tags, sitting, spray tags, intel items, hunger and thirst, advanced fatigue, combat deafness, goggles effects, night vision generations, backblast, fire spreading on people.
- **Devices**: Vector rangefinder, MicroDAGR and DAGR GPS, Kestrel weather meter, ATragMX ballistic computer, range cards, HuntIR camera round, spotting scope, tripods, IR lasers and illuminators.
- **Arsenal and inventory**: a replacement arsenal with loadout sharing, a larger inventory dialog, wardrobe variants.
- **Compatibility**: 29 compat PBOs for RHS, CUP, the Bohemia creator DLCs and several weapon packs.
- **Optionals** (separate Workshop items): no action menu, no crosshair, no medical, no realistic names, no uniform restrictions, particles, realistic dispersion, tracers.

## 5. The medical system (what DRP_Medical would learn from)

### 5.1 Model
Each unit carries its state as variables: blood volume (6.0 L full), heart rate (80), blood pressure derived every tick, pain and pain suppression (0–1), oxygen saturation, and a **wound ledger** per body part. Six parts: head, body, left/right arm, left/right leg. Each ledger entry is `[woundClass, count, bleedingRate, damage]`. Wounds come in nine types (abrasion, avulsion, contusion, crush, cut, laceration, velocity wound, puncture, thermal burn) and three sizes (minor, medium, large). Separate ledgers hold bandaged and stitched wounds. Per-part arrays record fractures (0 / fractured / splinted) and tourniquet application time. Medications in the body are a list of `[name, timeAdded, onset, duration, hrEffect, painEffect, flowEffect, dose]`. IV bags being drained, triage level and a triage card round it out. The whole state serialises to JSON for persistence.

### 5.2 Damage → wounds
ACE intercepts the engine's HandleDamage on every man, returns near-zero to the engine so the character never dies by vanilla rules, and keeps its own ledger. Hits are grouped per body part, armour is applied, and the ammo's configured damage type (bullet, grenade, explosive, shell, vehicle crash, collision, falling, fire/burn, stab, punch, drowning...) selects a config table that says how many wounds a given damage amount produces and which wound types with what weights and size multipliers. Wound size sets its category, pain and bleeding rate. Head wounds and torso wounds past a penetration threshold flag a critical injury; limb wounds past 0.5 damage may fracture (80% chance by default) and leg wounds past 0.3 cause limping. Fatality is decided per wound either by "vital shot" (head ≥ 1 damage, or torso ≥ 0.6 with a 5% heart-hit roll) or by a Weibull curve over summed vital trauma; both branches are settings.

### 5.3 Vitals
A state machine ticks every unit at 1 Hz (skipping uninjured AI). Cardiac output comes from blood volume and heart rate; blood pressure is cardiac output × peripheral resistance (80/120 at defaults); blood loss per second is the summed wound bleeding × cardiac output, with tourniqueted limbs excluded. Heart rate chases a target set by blood volume, pain and medications. Pain fades over 15 minutes. Medications ramp up over an onset time, decay over a duration, and count doses for overdose (morphine 30 min, 4 doses; epinephrine 2 min, 9 doses; adenosine; painkillers 7 min). The state machine runs **Default → Injured → Unconscious → Cardiac Arrest → Dead**, with critical injury or vitals knocking a unit unconscious, fatal injury or bleed-out (blood < 3.0 L) sending it to cardiac arrest, a 5-minute arrest timer (halved while someone does CPR) and spontaneous wake-up rolls every 15 s once vitals are stable (blood ≥ 5.1 L, HR ≥ 40, pressures above floors). Settings choose whether a fatal injury kills instantly, only in arrest, or never.

### 5.4 Treatment
Items: four bandage types (field dressing, packing, elastic, QuikClot), tourniquet, splint, morphine, epinephrine, adenosine, painkillers, blood/plasma/saline IVs in 1000/500/250 ml, personal aid kit, surgical kit and sutures, body bags. Each treatment is a config class with allowed body parts, required items, medic level required (none / medic / doctor), self-treatment rule, allowed locations (anywhere / medical vehicle / medical facility), treatment time (with a faster "trained" time), condition, callbacks, animation and litter. Bandaging picks the wound where `effectiveness × count × bleeding` is highest; a **bandage × wound effectiveness matrix** decides how much each bandage type closes each wound type, and with reopening enabled a bandaged wound reopens after a configurable delay and chance until stitched. Tourniquets stop bleeding on a limb but add pain after 2 minutes and block IVs and medication on that limb (injected drugs queue until removal). Splints clear fractures. IVs drain into blood volume at 4.17 ml/s. CPR has a success chance scaled by blood volume. Examine actions (pulse, blood pressure, response) show numbers to medics and words to others; a basic Diagnose action replaces them when advanced diagnosis is off. A personal aid kit fully heals a stable patient over time; the surgical kit stitches one bandaged wound every 5 s.

### 5.5 Interface and feedback
Body-part actions on the interaction menu, tinted white→red by bleeding (with a tourniquet variant), plus a full medical menu (key H) with a body image coloured by bleeding or trauma, bone overlays for fractures and splints, categories (triage, examine, bandage, medication, advanced, drag/carry), an injury list in plain words, an activity log and a triage card. Feedback for the patient: pain blur/flash, desaturation and a blood-drop icon as blood volume falls, bleeding overlays, a black-out with periodic "eye opening" while unconscious, fast and slow heartbeat sounds, fracture sounds, screams and moans sent to nearby players, and HUD icons for fracture, tourniquet and splint. Blood drops are spawned on the ground as simple objects with a server-side cap and lifetime. Medical litter (used wrappers, gloves) spawns and is cleaned up.

### 5.6 Medical AI
AI units judge themselves injured, wait until safe, then heal themselves or call a group medic who walks over and applies tourniquet, bandage, saline, splint, epinephrine and morphine in priority order, consuming items only if a setting says so.

## 6. What transfers to DRP_Medical, and what does not

ACE3 is **not** a DayZ mod and nothing in it loads in DayZ. It is SQF on the Arma 3 engine with CBA; DayZ is Enforce script with its own action system, networking and persistence. The value is the design, which is thoroughly worked out and tunable, and its numbers, which have been balanced by a very large player base for a decade.

**Design ideas worth taking** (DayZ equivalents in brackets):

1. **A per-body-part wound ledger** with wound type × size × count, replacing DayZ's anonymous bleeding sources. DayZ already has damage zones on the player (head, torso, arms, legs...), so hits can be classified per zone in `EEHitBy`.
2. **Damage type → wound table** driven by config: bullet, melee (stab/punch map to blades and blunt weapons), infected bites (a DayZ-specific type ACE lacks), falls, vehicle hits, fire. ACE's thresholds and weights are a tested starting point.
3. **Bandage effectiveness matrix and wound reopening.** DayZ's rags → bandage → (new) packing/elastic/hemostatic progression falls straight out of it; reopening until stitched gives sutures a purpose.
4. **Tourniquets**, absent in DayZ: stop limb bleeding, add pain after 2 min, block IVs and injections on that limb.
5. **Cardiac arrest as a second chance** instead of instant death, with CPR (vanilla DayZ already has a CPR action and unconsciousness via shock) and a server-tunable timer. The "fatal injuries: always / in arrest / never" switch is the right knob for a PvP server.
6. **Vitals with examine actions.** DayZ has Check Pulse already; adding blood pressure, numeric read-outs for medics only, and a Response check costs little and gives medics a role.
7. **Medication pharmacology**: onset, duration, dose counting and overdose, so morphine and epinephrine are decisions rather than instant resets. Vanilla morphine and epinephrine are one-shot modifiers.
8. **Medic levels and medical facilities / vehicles** gating IVs, stitching and full heals. These tie naturally to DRP_Factions roles and territory buildings.
9. **Triage card, activity log and a body-image medical menu.** The menu is a custom UI in DayZ (ScriptedWidget), the body-part radial can be an action-target menu or a hold-F submenu.
10. **Feedback**: heartbeat sounds keyed to HR, fracture and injury sounds, HUD icons for fracture/tourniquet/splint. DayZ already has blood-loss and shock post-processing; reuse that rather than re-creating ACE's.
11. **Litter and blood drops** as cheap atmosphere; keep ACE's server-side cap and lifetime queue pattern.

**Not applicable or not worth porting**: medical AI (no AI squads in DayZ; infected are the attackers), SpO2 and altitude oxygen, Zeus modules, the Arma arsenal integration, the `HandleDamage` interception mechanics (DayZ exposes damage per zone directly), and anything that depends on CBA settings or the ACE interaction menu as infrastructure. DRP_Core already fills the infrastructure role: server-side config JSON, RPCs, per-player synced state, and OnStoreSave/OnStoreLoad for persistence (ACE's `serializeState` is the analogue; note that changing stored state needs a wipe on our server).

**Licence note.** ACE3 is GPLv2. Reimplementing its mechanics and numbers in Enforce is fine; copying SQF logic line for line into a mod that is not itself released under GPLv2, or reusing its icons, sounds and models, is not. Treat the two detail files as a specification, not a source to translate.

## 7. Open questions for DRP_Medical

- How many wound types and sizes to keep. ACE's nine types are mostly invisible to players; four (cut/laceration, puncture/velocity, crush/contusion, burn) with three sizes would carry the same gameplay.
- Whether to keep DayZ's shock stat as the pain/unconsciousness driver or replace it with ACE-style pain and perceived pain.
- Blood volume units: DayZ uses 0–5000 blood; ACE uses litres with hard thresholds at 5.1 / 4.2 / 3.6 / 3.0 L. Mapping the thresholds proportionally is straightforward.
- Which actions are self-only, which need another player, and which need a faction medic or a medical building. The ACE defaults (tourniquet and bandage by anyone anywhere, IVs by medics, stitching only in facilities, full heal only in vehicles or facilities) are a reasonable first config.

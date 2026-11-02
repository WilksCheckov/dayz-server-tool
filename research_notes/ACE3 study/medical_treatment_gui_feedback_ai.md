# ACE3 Medical Treatment Layer — technical digest

Source: `addons/medical_treatment`, `medical_gui`, `medical_feedback`, `medical_ai` (+ `medical_engine/script_macros_medical.hpp` for constants). Docs read first: `docs/wiki/feature/medical-gui.md`, `medical-ai.md`, `medical-system.md`, `docs/wiki/framework/medical-treatment-framework.md` (there is no `medical-treatment.md` / `medical-feedback.md`). Everything below was verified against code (ACE3 v3.21.2); where the docs lag the code it is noted.

## 1. Items (CfgWeapons.hpp / CfgMagazines.hpp / CfgVehicles.hpp)

All ACE items inherit `ACE_ItemCore` with `ItemInfo: CBA_MiscItem_ItemInfo` and carry `ACE_isMedicalItem = 1` (this flag is what puts them into the ACE Arsenal "Medical" tab via `fnc_scanMedicalItems`, with `items[]` of the actions config as fallback). Each also has a ground-item class `<name>Item: Item_Base_F` holding 1 unit.

| Class | Display name | mass | Notes |
|---|---|---|---|
| `ACE_fieldDressing` | Bandage (Basic) | 0.6 | |
| `ACE_packingBandage` | Bandage (Packing) | 0.6 | |
| `ACE_elasticBandage` | Bandage (Elastic) | 0.6 | |
| `ACE_quikclot` | Bandage (QuikClot) | 0.6 | |
| `ACE_tourniquet` | Tourniquet (CAT) | 1 | returned to inventory on removal |
| `ACE_splint` | Splint | 2 | |
| `ACE_morphine` | Morphine Autoinjector | 1 | |
| `ACE_epinephrine` | Epinephrine Autoinjector | 1 | |
| `ACE_adenosine` | Adenosine Autoinjector | 1 | |
| `ACE_atropine` | Atropine Autoinjector | 1 | legacy; `ace_medical_replacementItems` converts 1 atropine → 1 adenosine; no action uses it |
| `ACE_bloodIV` / `_500` / `_250` | Blood IV (1000/500/250ml) | 10 / 5 / 2.5 | |
| `ACE_plasmaIV` / `_500` / `_250` | Plasma IV | 10 / 5 / 2.5 | |
| `ACE_salineIV` / `_500` / `_250` | Saline IV | 10 / 5 / 2.5 | |
| `ACE_personalAidKit` | Personal Aid Kit | 10 | |
| `ACE_surgicalKit` | Surgical Kit | 15 | |
| `ACE_suture` | Suture | 0.1 | consumed only when `consumeSurgicalKit == 2` |
| `ACE_bodyBag` / `_blue` / `_white` | Bodybag (black/blue/white) | 7 | `ace_medical_treatment_bodyBagObject` → `ACE_bodyBagObject[_blue/_white]` (MapBoard_altis_F based, has "Dig grave" ACE action) |
| `ACE_painkillers` (**CfgMagazines**, `CA_Magazine`) | Painkillers | 1 | `count = 10`, `ACE_asItem = 1`; `ACE_painkillers_Item` (CfgWeapons, mass 1) is auto-replaced by the magazine in postInit |
| vanilla `FirstAidKit` / `Medikit` | | 4 / 60 | tagged `ACE_isMedicalItem` so they show in the tab |

Vanilla conversion (`CfgReplacementItems.hpp`, applied when `convertItems` = 0): FirstAidKit → 1 fieldDressing, 1 packingBandage, 1 morphine, 1 tourniquet. Medikit → 1 fieldDressing, 2 packingBandage, 1 epinephrine, 1 morphine, 1 salineIV_250, 1 tourniquet, 2 splint.

Supply crates: `ACE_medicalSupplyCrate` (Basic: 50 fieldDressing, 25 morphine, 25 epinephrine, 15× each blood IV size, 10 tourniquet, 10 splint, 10 bodyBag) and `ACE_medicalSupplyCrate_advanced` (25× each of field/packing/elastic, 15 tourniquet, 15 splint, 15× morphine/adenosine/epinephrine, 7× every IV type and size, 20 quikclot, 3 PAK, 2 surgicalKit, 5 bodyBag, 60 suture). Litter objects `ACE_MedicalLitter_*` (clean, bandage1-3, packingBandage, gloves, adenosine, atropine, epinephrine, morphine, QuickClot, splint, suture) are `Thing` subclasses created server-side as simple objects. `ACE_Grave: Land_Grave_dirt_F`.

**Medical facility / vehicle flags.** `fnc_isMedicalVehicle`: `ace_medical_isMedicalVehicle` variable, default `getNumber (configOf _veh >> "attendant") > 0`. `fnc_isInMedicalVehicle` additionally excludes driver/gunner/commander seats. `fnc_isInMedicalFacility`: unit is inside if a 10 m ray up from eye height hits, or any object within 7.5 m is, a class listed in `ace_medical_facilities` (BI: Land_Medevac_house_V1_F, Land_Medevac_HQ_V1_F, four Land_MedicalTent_01_* closed variants; CUP field hospitals/MASH/Land_A_Hospital; GM medic shelters) or has `ace_medical_isMedicalFacility = true`; cached 1 s. `Cfg3DEN.hpp` adds Eden attributes `ace_isMedic`, `ace_isMedicalVehicle`, `ace_isMedicalFacility`. Vehicles can declare `ace_medical_treatment_patientSeats[]` and `patientReverseFill` (set in CfgVehicles.hpp for Van_02_medevac, O_Heli_Transport_04_medevac_F, LSV_01 variants).

## 2. Treatment actions (`ACE_Medical_Treatment_Actions.hpp`, class `ace_medical_treatment_actions`)

**Common mechanics (`fnc_canTreat`, `fnc_treatment`):** `canTreat` requires: config exists, patient `isKindOf CAManBase`, body part in `allowedSelections` (or `"All"`), `condition` true (string = code or missionNamespace variable name; numeric settings work because `GET_NUMBER_ENTRY` reads strings as variables), then unless in Zeus: self-treatment rule (`allowSelfTreatment` 0 no / 1 yes / 2 doctors only), `[_medic, medicRequired] call fnc_isMedic`, holster check, items present (`fnc_hasItem` checks medic and, unless `allowSharedEquipment == 2`, patient; both include their vehicle cargo), `treatmentLocations` (0 anywhere / 1 medical vehicles / 2 facilities / 3 either / 4 disabled — medic **or** patient location counts), not swimming unless `allowedUnderwater = 1`. **Medic levels** (`fnc_isMedic`): class = `ace_medical_medicClass` var, else `getUnitTrait "medic"` (0 none, 1 medic, 2 doctor); if `locationsBoostTraining` the level is +1 inside a medical vehicle/facility. **Time:** `treatmentTime` (number, or function/variable name); `treatmentTimeTrained` is used instead when the medic is one level above `medicRequired` and the entry exists. In Zeus time × `treatmentTimeCoeffZeus`. If `consumeItem == 1`, `fnc_useItem` removes one item (order by `allowSharedEquipment`: 0 patient→medic, 1 medic→patient, 2 medic only, 3 = 1 if medic else 0; vehicle cargo first) and returns it on failure. Animation chosen from `animationMedic[Prone]` / `animationMedicSelf[Prone]` with `[wpn]` → non/rfl/lnr/pst; sped up by animDuration/treatmentTime clamped to 0.5…2.5 (skipped if faster). Then `callbackStart`, event `ace_treatmentStarted`, `ace_common_fnc_progressBar` with `callbackProgress` (default `{true}`), exceptions `isNotInside, isNotSwimming, isNotInZeus`. On success: `callbackSuccess`, litter, `ace_treatmentSucceded`; on failure item returned, `callbackFailure`, `ace_treatmentFailed`. All callbacks get `[_medic, _patient, _bodyPart, _classname, _itemUser, _usedItem, _createLitter]`.

| Action | Display (progress) | Category | Body parts | Items | medicRequired | Self | Locations | Time | Condition | Success callback | Anim medic / self | Litter |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BasicBandage | Bandage (Bandaging) | bandage | All | fieldDressing, packingBandage, elasticBandage, quikclot | 0 | 1 | all | `fnc_getBandageTime` | `fnc_canBandage` (shown only when `advancedBandages == 0`) | `fnc_bandage` | `AinvPknlMstpSlayW[wpn]Dnon_medicOther` / `..._medic` (Ppne prone) | clean or random bandage1-3 if bleeding |
| FieldDressing / PackingBandage / ElasticBandage / QuikClot | Field Dressing / Packing Bandage / Elastic Bandage / QuikClot | bandage | All | the single item | 0 | 1 | all | getBandageTime | canBandage (only when advancedBandages != 0) | fnc_bandage | as above | packing: always `_packingBandage`; QuikClot: always `_QuickClot`; +clean/bandage2-3 |
| ApplyTourniquet | Apply Tourniquet | bandage | limbs | tourniquet | 0 | 1 | all | `treatmentTimeTourniquet` (7) / trained (7) | no tourniquet on part | `fnc_tourniquet` | as bandage; `allowedUnderwater` | none |
| RemoveTourniquet | Remove Tourniquet | bandage | limbs | none | 0 | 1 | all | same | tourniquet present | `fnc_tourniquetRemove` (item returned to medic/patient per sharing setting) | | none |
| Splint | Apply Splint | bandage | limbs | splint | `medicSplint` (0) | 1 | `locationSplint` (0) | `treatmentTimeSplint` 7 / trained 7 | `fnc_canSplint` (fracture == 1) | `fnc_splint` → `splintLocal` sets fracture -1, triage card + log | | `_splint` |
| Morphine | Inject Morphine | medication | limbs | morphine | `medicMorphine` (0) | 1 | `locationMorphine` (0) | `treatmentTimeAutoinjector` 5 / trained 5 | none | `fnc_medication` | `AinvPknlMstpSnonWnonDnon_medic1`; sound Inject.ogg | `_morphine` |
| Epinephrine | Inject Epinephrine | medication | limbs | epinephrine | `medicEpinephrine` (0) | 1 | `locationEpinephrine` (0) | autoinjector | none | medication | same | `_epinephrine` |
| Adenosine | Inject Adenosine | medication | limbs | adenosine | `medicAdenosine` (0) | 1 | `locationAdenosine` (0) | autoinjector | `advancedMedication` | medication | same | `_adenosine` |
| Painkillers | Administer Painkillers | medication | Head | ACE_painkillers (magazine) | 0 | 1 | as Morphine | 4 s | none | medication | Pills.ogg | `Land_PainKillers_F` |
| BloodIV/_500/_250, PlasmaIV*, SalineIV* | Give Blood/Plasma/Saline IV (1000/500/250ml) | advanced | limbs | matching item | `medicIV` (1) | `allowSelfIV` (1) | `locationIV` (0) | `treatmentTimeIV` 12 / trained 12 | none | `fnc_ivBag` | `..._medic1` | none |
| Diagnose | Diagnose | examine | Head, Body | none | 0 | 1 | all | 2.5 | `advancedDiagnose == 0` | `fnc_diagnose` | "" | none |
| CheckPulse | Check Pulse | examine | All | none | 0 | 1 | all | 2.5 | `advancedDiagnose != 0` | `fnc_checkPulse` | | |
| CheckBloodPressure | Check Blood Pressure | examine | limbs | none | 0 | 1 | all | 2.5 | same | `fnc_checkBloodPressure` | | |
| CheckResponse | Response | examine | Head | none | 0 | **0** | all | 2.5 | same | `fnc_checkResponse` | | |
| BodyBag / BodyBagBlue / BodyBagWhite | Place body in black/blue/white bodybag | advanced | All | bodyBag variant | 0 | 0 | all | `treatmentTimeBodyBag` 15 | `fnc_canPlaceInBodyBag` (not in vehicle, not awake) | `fnc_placeInBodyBag` | | |
| Grave | Dig grave for body | advanced | All | none (needs entrenching tool, ace_trenches) | 0 | 0 | all | `treatmentTimeGrave` 30 | `fnc_canDigGrave` | `fnc_placeInGrave` | | |
| CPR | CPR | advanced | Body | none | 0 | 0 | all | `treatmentTimeCPR` 15 | `fnc_canCPR`: not awake, (advancedDiagnose != 0 or in cardiac arrest), no other CPR provider | start `cprStart`, progress `cprProgress` (abort if patient wakes / provider changes), success `cprSuccess` → `cprLocal`, failure `cprFailure` | `AinvPknlMstpSnonWnonDr_medic0` | |
| SurgicalKit | Use Surgical Kit (Stitching) | advanced | All | surgicalKit | `medicSurgicalKit` (1) | `allowSelfStitch` (0) | `locationSurgicalKit` (2) | `fnc_getStitchTime` = bandaged wounds on part × `woundStitchTime` (5) | `fnc_canStitch`: no bleeding wound on part, has bandaged wounds, suture present if consume==2 | none; `surgicalKitStart` (uses suture if consume==2) + `surgicalKitProgress` stitches one wound every `woundStitchTime` | `_medic1` | `_gloves` |
| PersonalAidKit | Use Personal Aid Kit | advanced | All | personalAidKit | `medicPAK` (1) | `allowSelfPAK` (0) | `locationPAK` (3) | `fnc_getHealTime` = max(10, min(Σbodypart damage×5, 180) × `timeCoefficientPAK`) | `ace_medical_status_fnc_isInStableCondition` | `fnc_fullHeal` | medicOther; no self anim | gloves + conditional bandages |

**Bandage time** (`fnc_getBandageTime`): per target wound 4/6/8 s (Minor/Medium/Large), scaled when advanced by `linearConversion[0, effectiveness, impact, 0.666, 1]`; medic −2 s; self +4 s; multiple wounds −2×count; floor 2.25 s. **Bandage application** (`fnc_bandageLocal` → `fnc_findMostEffectiveWounds`): picks the wound maximising `effectiveness × amount × bleeding`; impact = min(amount, effectiveness × remaining × `bandageEffectiveness` setting); with `bandageRollover` leftover capacity recurses to the next wound. If `advancedBandages == 2` the treated amount is stored in `ace_medical_bandagedWounds` and `fnc_handleBandageOpening` rolls `random 1 <= reopeningChance × woundReopenChance`; on success it waits `min + random(max−min)` s then moves the amount back into open wounds (re-adding trauma if `clearTrauma == 2`). `clearTrauma`: 2 removes trauma on bandage, 1 on stitch. Stitching moves a bandaged wound into `stitchedWounds`. Fracture rules: `canSplint` only when fracture value == 1; splint sets −1 (splinted); `ace_medical_fractures` (medical settings) 2/3 keep splinted limbs flagged. CPR (`cprLocal`): success chance `linearConversion[3.6 L, 5.1 L, bloodVolume, cprSuccessChanceMin, cprSuccessChanceMax]`; on success SpO2 raised to 48.5 if lower (unless `ace_medical_treatment_setSpO2UponCPRSuccess = false`) and `ace_medical_CPRSucceeded` fired.

**Bandage effectiveness / reopening tables (`ACE_Medical_Treatment.hpp` → `Bandaging`).** BasicBandage: effectiveness 5, no reopening. Default (unlisted wound) for all advanced types: eff 1, chance 0.1, 120–200 s. Entries are *effectiveness / reopening chance / min–max delay (s)*; Minor/Medium/Large inherit the delay from the parent row.

| Wound | FieldDressing | PackingBandage | ElasticBandage | QuikClot |
|---|---|---|---|---|
| Abrasion (Min/Med/Lrg) | 3 / 2.5 / 2 ; 0.3 / 0.7 / 0.9 ; 200–1000 | 3 / 2.5 / 2 ; 0.6 / 0.9 / 1 ; 800–1500 | 4 / 3 / 2.5 ; 0.6 / 0.9 / 1 ; 80–150 | 2 / 1 / 0.7 ; 0.3 / 0.4 / 0.5 ; 800–1500 |
| Avulsion | 1 / 0.9 / 0.75 ; 0.5 ; 120–200 | 1 / 0.9 / 0.75 ; 0.7 ; 1000–1600 | 2 / 1.4 / 1 ; 0.7 ; 100–160 | 0.7 / 0.65 / 0.5 ; 0.2 ; 1000–1600 |
| Contusion | 1 ; 0 | 1 ; 0 | 2 ; 0 | 1 ; 0 |
| Crush | 1 / 0.7 / 0.6 ; 0.2 / 0.3 / 0.4 ; 200–1000 | 1 / 0.7 / 0.6 ; 0.6 / 0.7 / 0.8 ; 600–1000 | 2 / 1.7 / 1.6 ; 0.6 / 0.7 / 0.8 ; 60–100 | 0.6 / 0.5 / 0.4 ; 0.3 / 0.5 / 0.5 ; 600–1000 |
| Cut | 4 / 3 / 1 ; 0.1 / 0.3 / 0.5 ; 300–1000 | 4 / 3 / 1 ; 0.6 / 0.7 / 0.8 ; 700–1000 | 5 / 3.5 / 2 ; 0.6 / 0.7 / 0.8 ; 70–100 | 2 / 1 / 0.6 ; 0.2 ; 700–1000 |
| Laceration | 0.95 / 0.7 / 0.5 ; 0.3 / 0.5 / 0.6 ; 100–800 | 0.95 / 0.7 / 0.5 ; 0.65 / 0.8 / 0.9 ; 500–2000 | 2 / 1.5 / 1 ; 0.65 / 0.8 / 0.9 ; 50–200 | 0.7 / 0.7 / 0.5 ; 0.4 ; 500–2000 |
| VelocityWound | 2 / 1.5 / 1 ; 0.7 ; 100–500 | 2 / 1.5 / 1 ; 1 ; 800–2000 | 2.2 / 1.75 / 1.5 ; 1 ; 80–200 | 1 / 0.75 / 0.5 ; 0.5 ; 800–2000 |
| PunctureWound | 2 / 1.3 / 0.9 ; 0.5 ; 200–850 | 2 / 1.3 / 0.9 ; 1 ; 1000–3000 | 2.5 / 2 / 1.5 ; 1 ; 100–300 | 1 / 0.7 / 0.4 ; 0.5 ; 1000–3000 |

**Medication config (`Medication`)**, used only when `advancedMedication` is on (basic mode: morphine +0.6 pain suppression, painkillers +0.2625, epinephrine fires `ace_medical_WakeUp`): Morphine painReduce 0.8, HR −10…−20 / −10…−30 / −10…−35 (low <55 / normal / high >110), timeInSystem 1800, timeTillMaxEffect 30, maxDose 4, viscosity −10. Epinephrine HR +10…20 / +10…50 / +10…40, 120 s, max 10 s, maxDose 9. Adenosine HR −7…−10 / −15…−30 / −15…−35, 120 s, 15 s, maxDose 5. PainKillers painReduce 0.35, HR −5…−10/−15/−17, 420 s, 60 s, maxDose 5, viscosity +5. Overdose: dose > maxDose + floor random(maxDoseDeviation+1) (default deviation 2) → `fnc_overDose` → `ace_medical_overdose` event, then `onOverDose` code or `ace_medical_CriticalVitals`. Injection into a tourniqueted limb is queued in `ace_medical_occludedMedications` and released on tourniquet removal. **IV config**: volume 1000/500/250 ml, `type` Blood/Plasma/Saline, `ratio[]` (mixed bags supported), `rateCoef 1`; bag refused and returned if blood volume ≥ 6.0 L; stored in `ace_medical_ivBags` for medical_status to drain.

## 3. Treatment settings (`medical_treatment/initSettings.inc.sqf`, all global unless noted)

| Setting (`ace_medical_treatment_*`) | Type / options | Default |
|---|---|---|
| advancedDiagnose | 0 Disabled / 1 Enabled / 2 + diagnose death & cardiac arrest / 3 + directly | 2 |
| numericalPulse | 0 Anyone / 1 Medics / 2 Doctors see exact HR | 1 |
| advancedMedication | checkbox | true |
| advancedBandages | 0 Disabled / 1 Enabled / 2 Enabled & Can Reopen | 1 |
| bandageRollover | checkbox (client-side) | true |
| bandageEffectiveness | slider 0–5 | 1 |
| woundReopenChance | slider 0–5 | 1 |
| clearTrauma | 0 Never / 1 After Stitch / 2 After Bandage | 1 |
| locationsBoostTraining | checkbox | false |
| allowSharedEquipment | 0 Patient first / 1 Medic first / 3 Medic first if medic / 2 No | 0 |
| convertItems | 0 Enabled / 1 Remove Only / 2 Disabled (restart) | 0 |
| treatmentTimeAutoinjector / Trained | 0.1–60 s | 5 / 5 |
| treatmentTimeTourniquet / Trained | 0.1–60 | 7 / 7 |
| treatmentTimeSplint / Trained | 0.1–60 | 7 / 7 |
| treatmentTimeBodyBag | 0.1–60 | 15 |
| treatmentTimeGrave | 0.1–120 | 30 |
| medicEpinephrine / medicMorphine / medicSplint / medicAdenosine | 0 Anyone / 1 Medics / 2 Doctors | 0 each |
| locationEpinephrine / Morphine / Splint / Adenosine / IV | 0 Anywhere / 1 Vehicle / 2 Facilities / 3 Both / 4 Disabled | 0 each |
| medicPAK / medicSurgicalKit / medicIV | 0/1/2 | 1 each |
| locationPAK | | 3 (vehicles & facilities) |
| locationSurgicalKit | | 2 (facilities) |
| consumePAK | 0 No / 1 Yes | 0 |
| consumeSurgicalKit | 0 Nothing / 1 Surgical Kit / 2 Suture | 0 |
| allowSelfPAK / allowSelfStitch | 0 No / 1 Yes / 2 Doctors | 0 / 0 |
| allowSelfIV | 0/1/2 | 1 |
| timeCoefficientPAK | 0–5 | 1 |
| woundStitchTime | 0.1–60 | 5 |
| treatmentTimeIV / Trained | 0.1–60 | 12 / 12 |
| cprSuccessChanceMin / Max | 0–1 | 0.4 / 0.4 |
| treatmentTimeCPR | 0.1–60 | 15 |
| treatmentTimeCoeffZeus | 0–10 | 1 |
| allowBodyBagUnconscious | checkbox | false |
| allowGraveDigging | 0 Disabled / 1 Only if dead / 2 Yes | 1 |
| graveDiggingMarker | checkbox (spawn `ACE_Grave`/`graveClassname`) | true |
| holsterRequired | 0 Disabled / 1 Lowered or holstered / 2 same except exam / 3 Holstered only / 4 same except exam | 0 |
| allowLitterCreation | checkbox | true |
| maxLitterObjects | 50…5000 list | 500 |
| litterCleanupDelay | −1…3600 s | 600 |

Mission variables: `ace_medical_treatment_graveClassname`, `graveRotation`, `setSpO2UponCPRSuccess`. Litter spawns server-side (`createLitterServer`), not in vehicles or over water, cleanup loop every 30 s; bodies in bags are hidden and deleted via `bodyCleanupLoop` (20 s). Treatment distance is **not** a treatment setting: interaction distance is `MEDICAL_ACTION_DISTANCE` (medical_gui) and the menu uses `ace_medical_gui_maxDistance`.

## 4. Medical GUI (`medical_gui`)

**Settings** (`ace_medical_gui_*`): `enableActions` 0 Selections (3D) / 1 Radial / 2 Disabled (default 0, client); `enableSelfActions` true; `enableMedicalMenu` 0 Disabled / 1 Enabled / 2 Vehicles only (1); `openAfterTreatment` true; `maxDistance` 0–10 m (3); `interactionMenuShowTriage` 0/1 Anyone/2 Medics (1, colours the main-action cross by triage level); `showDamageEntry` false; `showBloodlossEntry` true; `showBleeding` 0/1 yes-no/2 rate (2); `bodyPartOutlineColor` white; `peekMedicalInfoReleaseDelay` 1 s; `peekMedicalOnHit` false, `peekMedicalOnHitDuration` 1; `tourniquetWarning` false; `medicalHintEnabled` 0/1 text/2 sound only (1), `medicalHintMessage` "%1 is treating you", `medicalHintMedicIcon`; ten `bloodLossColor_N` (white→yellow→red) and ten `damageColor_N` (white→cyan→blue). Keybinds: `H` open medical menu (target = cursorTarget/cursorObject/ray up to maxDistance, else self; hold-release closes), `Shift+H` peek own patient info. `ace_medical_gui_enableZeusModule` (default true) gates the Zeus module.

**Interaction menu integration** (`CfgVehicles.hpp`, `InteractionBodyParts.hpp`, `fnc_addTreatmentActions`): on `CAManBase` six body-part actions `ACE_Head/Torso/ArmLeft/ArmRight/LegLeft/LegRight` are added (a) directly under `ACE_Actions` when `enableActions == 0` (3D selections), (b) under `ACE_MainActions > ACE_Medical_Radial` when radial or when both are in the same vehicle, and (c) under `ACE_SelfActions > ACE_Medical`. Each action's `modifierFunction` (`fnc_modifyAction`) tints the cross icon on a 10-step white→red scale by bleeding on that part (`cross_t_N.paa` variant when a tourniquet is on), and hovering runs `displayPatientInformation` for that part. `addTreatmentActions` iterates every class in `ace_medical_treatment_actions` and creates `ace_medical_gui_<Action>` child actions under the matching part paths (condition `canTreatCached`, statement `fnc_treatment`). `ACE_Torso` has a `TriageCard` child; `ACE_MainActions` also gets `ACE_Medical_Menu`, `ACE_LoadPatient` (unconscious, not in vehicle, nearby free seat; children per vehicle) and `ACE_UnloadPatient`.

**Medical menu (`ACE_Medical_Menu`, IDD 38580):** opened via `fnc_openMenu`; `canOpenMenu` needs awake player, target within `maxDistance` or same vehicle, menu setting. Layout: title, patient name header, category icon row — Triage (`IDC_TRIAGE`), Examine, Bandage, Medication, Airway (hidden; no actions have category "airway"), Advanced, Drag/Carry (only with ace_dragging: Drag/Carry entries in `collectActions`), Toggle (switch self ↔ previous target; `fnc_handleToggle`). Categories without any action are hidden and the row recentred (`fnc_onMenuOpen`); `updateCategories` greys a category whose actions all fail their condition and, if the reason is the holster rule, tooltips "You must holster your weapon first!". `updateActions` builds a button per action in the selected category whose `canTreatCached` passes; tooltip shows item counts "N medic / N patient / N vehicle" (`countTreatmentItems`/`formatItemCounts`), yellow "No effect until tourniquet removed" when `tourniquetWarning` applies to examine/medication/IV on a tourniqueted part. Clicking sets `pendingReopen` so the menu reopens after `ace_treatmentSucceded` if `openAfterTreatment`. Body image (`GVAR(BodyImage)`): six part pictures with `_S` selection outline, `_T` tourniquet overlay and `_B` bone overlay on limbs. `fnc_updateBodyImage` colours each part: if bleeding → `bloodLossToRGBA` (bleeding / `BLOOD_LOSS_RED_THRESHOLD`, 10 steps), else `damageToRGBA` of trauma relative to the unit's damage threshold (×1.25 head, ×1.5 torso, limbs vs fracture/limping threshold ×4 or `limbDamageThreshold`); bone red when fractured (1), blue when splinted (−1, only if `ace_medical_fractures` is 2/3). Six invisible select buttons pick `GVAR(selectedBodyPart)`. Injury list (`updateInjuryList`): bleeding state (Slow/Moderate/Severe/Massive bleeding vs knock-out threshold × cardiac output, coloured yellow→red), blood lost (No / some / a lot / large / fatal, from `GET_HEMORRHAGE` 0–4), IV remaining ("Receiving Blood IV [N ml]") or "No IV", pain (mild / in pain / severe relative to `painUnconsciousThreshold`), then per part: trauma (Minor/Major/Severe/Chronic if `showDamageEntry`), tourniquet, Fractured / Splint Applied, and wound lines "Nx Name" or "Partial Name" for open, `[B]` bandaged, `[S]` stitched wounds. Logs: Activity log (`ace_medical_logFile_activity`) and Quick View log (`..._quick_view`), 8-entry cap per `MED_LOG_MAX_ENTRIES` (macro in medical_engine; value not re-verified here), rows "HH:MM message". Triage status bar (`updateTriageStatus`) shows None/Minimal/Delayed/Immediate/Deceased with colours black/green/gold/red/black; Triage card lists "Nx - Item (Nm ago)" from `ace_medical_triageCard`. A separate `RscTriageCard` dialog and an IGUI `RscPatientInfo` (body image + injury list + activity log, auto-closes beyond 4 m) exist.

**Examine results:** *Diagnose* (basic): "Patient X is alive/dead; He's lost some/a lot of blood (hemorrhage >0 / >1) or hasn't; is / is not in pain". *Check Pulse*: 0 if tourniquet on that part or dead (random 25–35 if someone is doing CPR on a dead body); medics at `numericalPulse` level see "Heart Rate of N", others Weak (<60) / Normal / Strong (>100) / none; logged to quick view. *Check Blood Pressure*: medics see "N/N", others Low (>20) / Normal (>100) / High (>160) / none. *Response*: responsive; otherwise "not responsive" (advancedDiagnose 1), "+taking shallow gasps and convulsing" (cardiac arrest) / "motionless and cold" (dead) at level 2, or "is in cardiac arrest / is dead / is unconscious" at level 3.

## 5. Medical feedback (`medical_feedback`)

Settings (client): `painEffectType` 0 White flash / 1 Pulsating blur / 2 Chromatic aberration / 3 Only base blur (default 0); `bloodVolumeEffectType` 0 Colour correction / 1 Icon / 2 Both (0); `enableHUDIndicators` true. `fnc_handleEffects` runs every 1 s (and on `ace_medical_injured`, unconscious, unit/featureCamera changes) reading `GET_BLOOD_LOSS`, `GET_BLOOD_VOLUME`, `IS_UNCONSCIOUS`, `GET_HEART_RATE`, `GET_PAIN_PERCEIVED` of ACE_player:
- **Pain** (`effectPain`, pulses every 2 s): base `DynamicBlur` (layer 813) intensity `linearConversion[0.8,1,pain,0,1]`; plus per type ColorCorrections white flash (alpha up to 0.6, fade in 0.3 s/out 0.7 s), RadialBlur up to 0.008, or ChromAberration up to 0.06. Disabled while unconscious.
- **Blood volume** (`effectBloodVolume`): ColorCorrections (13503) desaturation intensity `linearConversion[5.1 L, 3.6 L, vol, 0, 1]`; **icon** (`effectBloodVolumeIcon`, `RscStanceInfo` child `bloodVolumeIndicator`): `bloodVolume_1..6.paa`, white ≤2, orange 3–4, red >4.
- **Bleeding** (`effectBleeding`): two full-screen `blood1/blood2.paa` pictures alternately faded by `linearConversion[0, 0.002, bleedRate, 1, 0]`, refreshed every 3rd tick.
- **Unconscious** (`effectUnconscious`): DynamicBlur (814) to 5 and ColorCorrections blackout (13500) with vignette; fade in 2 s, fade out 5 s in three steps; while unconscious a brief "eye-opening" vignette every 15–20 s. Also: volume set via `ace_common_fnc_setVolume`, hearing capability reduced to 0.25 (`ace_hearing_unconsciousnessVolume` override), user input disabled, gunner view exited.
- **Incapacitation** (`effectIncapacitated`): quick glare + blur 6 fading over 5 s (called from medical_status, not here).
- **Heartbeat**: when HR > 160 plays `ACE_heartbeat_fast_1` each beat (60/HR s), < 60 random `ACE_heartbeat_slow_1/2`; stops in the 60–160 band or when HR 0 (`norm_1/2` are defined but unused by this function).
- **Fracture** sound `ACE_fracture_1..4` on `ace_medical_fracture` for the player.
- **Screams/moans** (`playInjuredSound`): `ace_medical_injured`/`moan` events → `ACE_hit_<speaker>_<low|mid|high>_N` / `ACE_moan_...` from CfgSounds (≈262 hit + 287 moan classes mapped to the 18 vanilla male speakers, fallback Male08ENG), sent only to players within 50/60/70 m (hit) or 10/15/20 m (moan), timeouts 1 s (hit) / 12, 7.5, 5 s (moan), played via `ace_medical_feedback_forceSay3D` on an attached `#dynamicsound` dummy. Vanilla `SoundHitScream`/`SoundInjured` are replaced with empty sounds, vanilla `PulsationSound` muted (volume 0), vanilla blood textures (`RscHealthTextures`) blanked and `BIS_fnc_feedback_damage*` pp effects destroyed.
- **HUD indicators** (`handleHUDIndicators`): up to three `stateIndicator` icons beside stance: fracture, tourniquet, splint (splint only when fractures setting > 1).

## 6. Medical AI (`medical_ai`)

Settings: `ace_medical_ai_enabledFor` 0 Disabled / 1 Only server & HC / 2 Enabled (default 2, restart); `requireItems` 0 Disabled / 1 Enabled / 2 Enabled + auto-replace vanilla items on AI (default 0). Runs a CBA state machine over local units: Initial → Injured (`isInjured`: bleeding, perceived pain > 0.25, unconscious, leg fracture, any tourniquet, or blood < 5.1 L) → Safe (`isSafe`: > 30 s since last fired/hit/suppressed — `timeSafe_shoot/hit/suppressed`, overridable — and not handcuffed) → HealSelf; a Safe unit that is not a medic (or is unconscious) `requestMedic`s the first non-player medic in its group, which enters HealUnit (moves within 2.5 m, both `forceSpeed 0`). Group leaders get an `ace_medical_ai_heal` self-interaction to order a specific AI medic to heal a specific injured unit (`healQueue`). `healingLogic` priority: bleeding → tourniquet on heaviest-bleeding limb (if bleeding > 0.3 or no bandage) else `FieldDressing` bandage (5 s); cardiac arrest → CPR (15 s, before/after IVs by blood volume); blood < 5.1 L and healer is a medic with IVs → `SalineIV` (5 s) on a non-tourniqueted limb (waits if volume + pending IVs suffice); leg fracture → splint (6 s); unconscious or HR ≤ 50 → epinephrine (2.5 s, min 10 s apart, not if HR > 180 or ≥ 6 medications in system); then bandage limbs to remove all tourniquets (removal 7 s); pain > 0.25 or HR ≥ 180 → morphine (2.5 s, 30 s apart, not if HR < 60). Treatments are applied by firing the `*Local` target events directly (no progress bar, items only consumed when `requireItems > 0`, item lookup via `itemHash` built in `XEH_preStart`), with the config animation via `playTreatmentAnim`, and logged/triage-carded like player actions. Note: the wiki page claiming Medical AI "only deals with the basic medical system" is outdated relative to this code, which handles IVs, CPR, splints and medication.

## 7. Public API and events

**Functions others call** (`ace_medical_treatment_fnc_*`): `treatment` [medic, patient, bodyPart, actionClass] (full flow incl. progress bar), `canTreat` / `canTreatCached`, `isMedic` [unit, level], `isInMedicalFacility`, `isInMedicalVehicle`, `isMedicalVehicle`, `hasItem`, `useItem`, `fullHeal` [medic, patient] / `fullHealLocal` [patient] (Zeus/heal modules), `bandage`, `bandageLocal` [patient, part, bandageClass, effectivenessCoef], `tourniquet` / `tourniquetLocal` / `tourniquetRemove` / `hasTourniquetAppliedTo`, `splint` / `splintLocal`, `medication` / `medicationLocal` [patient, part, medClass], `ivBag` / `ivBagLocal`, `stitchWound` [patient, part, wound], `cprLocal`, `checkPulse/BloodPressure/Response`, `diagnose`, `addToLog` [unit, "activity"|"quick_view", message, args], `addToTriageCard` [unit, item], `getTriageStatus` / `setTriageStatus` [unit, 0–4], `addTrauma`, `placeInBodyBag`, `placeInGrave`, `placeBodyBagInGrave`, `placeInBodyBagOrGrave`, `loadUnit` / `unloadUnit` / `canUnloadUnit`, `createLitter`, `findMostEffectiveWounds`, `getBandageTime` / `getHealTime` / `getStitchTime`, `scanMedicalItems`. GUI: `ace_medical_gui_fnc_openMenu` [target], `displayPatientInformation` [target, partIndex], `displayTriageCard`, `canOpenMenu`. Feedback: `ace_medical_feedback_fnc_playInjuredSound` [unit, "hit"|"moan", severity 0–2, hitDist, moanDist, allowUnconscious], `effectIncapacitated`, `handleEffects`.

**Events fired:** local `ace_treatmentStarted`, `ace_treatmentSucceded` (sic), `ace_treatmentFailed` — args `[medic, patient, bodyPart, classname, itemUser, usedItem, createLitter]`; local `ace_medical_treatment_bandaged` with the raw args array (index 7 = bandage-effectiveness coefficient, mods may modify by reference); local `ace_medical_treatment_fullHealLocalMod` [patient]; local `ace_triageCardItemAdded` [unit, item]; global `ace_placedInBodyBag` [body, restingPlace, isGrave, medic] and `ace_placedInGrave` [body, grave, medic]; local status events `ace_medical_WakeUp`, `ace_medical_CPRSucceeded`, `ace_medical_FullHeal`, `ace_medical_overdose` [unit, med, dose, limit, incompatibleMed], `ace_medical_CriticalVitals`; GUI local `ace_medicalMenuOpened` [player, target, display], `ace_medical_gui_updateBodyImage`, `updateInjuryListGeneral`, `updateInjuryListPart`, `updateInjuryListWounds`, `logListAppended` (hooks for mods to add lines). **Target events handled where the patient is local:** `ace_medical_treatment_bandageLocal`, `checkPulseLocal`, `checkBloodPressureLocal`, `cprLocal`, `fullHealLocal`, `ivBagLocal`, `medicationLocal`, `placeInBodyBagOrGrave`, `splintLocal`, `tourniquetLocal`, `addToLog`, `addToTriageCard`; server event `createLitterServer`; feedback `ace_medical_feedback_forceSay3D`; GUI `ace_medical_gui_medicalHint`.

**Unclear / not verified:** exact `MED_LOG_MAX_ENTRIES` value and `BLOOD_LOSS_RED_THRESHOLD` / `BLEED_RATE_*` constants live in `medical_engine/script_macros_medical.hpp` and were not read in full; icon/texture assets are absent from the source checkout so visual appearance is inferred from control names only.

# DRP_Medical — plan from Stage 6: a quiet HUD, diagnosis in J, treatment by action, the Terje line-up

Written 2026-11-03 at the user's request, after the Terje alignment report (`reports/DRP_Medical vs Terje alignment.md`). It covers everything discussed that day:

- The HUD shows only the obvious and the urgent.
- The J menu becomes a diagnosis panel. **It never starts a treatment** (user rule, 2026-11-03).
- Treatment is done with the item in hand, on yourself or on another player. The region is chosen with vanilla's scroll-wheel action variants or picked automatically.
- The three Terje number changes, then the Terje systems we lack.

Stages are built one at a time on the shared test server. Each ends with a build that loads, and with what the user has to check in game. Nothing here is verified yet.

---

## 0. Rules this plan follows

| Rule | Source |
|---|---|
| The HUD shows what the character plainly knows and must act on now. Everything nuanced goes to the J menu | user, 2026-11-03 |
| Treatments are never started from the J menu | user, 2026-11-03 |
| Counts sit under the icon, roman numerals top-left, disease glyphs beside the badge | user, 2026-11-03 |
| Any amount of a caught condition shows as level I | user, 2026-11-03 |
| Vanilla first: use vanilla actions, items and mechanisms where they exist | user rule |
| Terje is a reference. Its icons are used with credit, and its code ideas are rewritten in our own structure | user, 2026-11-03; CC BY-NC 4.0 |
| Every new setting gets a description comment, so DRP_Admin's Mod Config page can show it (regenerate with `gen-modcfg-desc.js`) | project practice |

## 1. Decisions taken as defaults (the user can overturn them)

Two questions from the discussion are still open. The plan builds both as **settings**, so either answer is a config change rather than a rebuild.

| # | Question | Default in this plan | Setting |
|---|---|---|---|
| D1 | Does your own J menu name your diseases? | **No.** You see symptoms: fever, vomiting, cough, shaking. A disease is named once someone diagnoses it: a medic's examine with the right tool, or your own test kit. The name then stays until the disease clears | `diagnosis.selfKnowsDiseases = false` |
| D2 | Do bruises and dirty bandages leave the HUD entirely, or go quiet until bad? | **Quiet until bad.** Bruises appear at 8 or more (Terje's "bad" level). A dirty bandage never shows on the HUD. Its consequence, an infection, shows through the sick badge | `hud.bruisesFrom = 8` |
| D3 | Is the full HUD kept as an option? | **Yes.** `hud.mode` is `minimal` (default) or `full` (today's badges), as Terje's "detailed badges" switch does | `hud.mode` |

---

## 2. Stage 6a: treatment without the menu

This must come first. Removing the J buttons before treatments can choose a region would take that choice away.

### 2.1 What exists today

Every treatment is already a vanilla-style action on the item in hand, on yourself and on a target:

| Treatment | Item | Self / target action |
|---|---|---|
| Bandage | rag, dressing, our bandages | vanilla `ActionBandageSelf/Target` |
| Stitch | sewing kit | `DRPM_ActionStitchSelf/Target` |
| Splint | splint | vanilla `ActionSplintSelf/Target` (modded) |
| Tourniquet | rag | `DRPM_ActionTourniquetSelf/Target` |
| Remove tourniquet | empty hands | `DRPM_ActionRemoveTourniquetSelf/Target` |
| Disinfect | spray, alcohol, iodine | vanilla `ActionDisinfectSelf/Target` |
| Drugs | pills, injectors | vanilla consume and inject |

Without a chosen region the server already picks one: the worst bleeding wound, the limb bleeding most for a tourniquet, the largest wound for a stitch, legs before arms for a splint. The J menu only sends a chosen region ahead of the action (RPC 48813) and starts it.

### 2.2 Choosing the region with action variants

Vanilla supports **action variants**: one action with several numbered versions, cycled with the scroll wheel, each with its own text. Building uses it ("Build wall", "Build gate"), through `ActionVariantManager` with `SetActionVariantCount` and `m_VariantID`. The plan uses the same mechanism for treatment:

- **Text names the target:** "Bandage: left leg, deep cut", "Bandage: torso, puncture", "Tie tourniquet: right arm".
- **Only treatable regions are listed,** ordered by urgency, so the first entry is always the right one when you are in a hurry. The default region pick becomes "variant 0".
- **On yourself,** the client builds the list from its own snapshot, which already holds the full ledger.
- **On another player,** the client knows that player's ledger only after an Examine. The list comes from the last Examine of that player, valid for 5 minutes. Without a fresh Examine there is one variant, "Bandage (worst wound)", and the server picks as today. This keeps diagnosis meaningful: a medic who examined first can choose, anyone else treats the most obvious wound.
- **The server re-checks** that the variant's region still has something to treat, and falls back to the automatic pick when it doesn't.

Spikes before building, on the test server:

- **S1:** a variant list on a subclass of `ActionBandageSelf`. Check three things. Does the scroll wheel cycle it? Does the text update? Does `m_VariantID` reach `OnFinishProgressServer`?
- **S2:** does `ActionTarget.GetComponentIndex()` on another player give the aimed body part? If it does, aiming at the arm can pre-select that arm on another player, without an Examine. This is optional.

### 2.3 Changes

- `DRPM_Actions.c`: variant support on each treatment action. Variant text and region lists come from a shared helper in `DRPM_Data.c`, which also serves the J menu's wording.
- `DRPM_Menu.c` and `drpm_menu.layout`: remove the action buttons and the item hint. Region clicks only select what is shown.
- The chosen-region RPC 48813 becomes the variant's region, and is sent with the action instead of from the menu.

**Done when** you can bandage a chosen leg and tie a tourniquet on a chosen arm with the scroll wheel, on yourself and, after an Examine, on another player. The J menu then has no buttons left that start anything.

---

## 3. Stage 6b: the quiet HUD

### 3.1 The minimal badge set

| Badge | Shows when | Style and colour |
|---|---|---|
| **Bleeding** | any medium or large cut or puncture still open | count under the icon. Yellow, red with a large one |
| **Fracture** | any broken limb | count. Red, yellow once splinted |
| **Concussion** | concussed | level numeral, as today |
| **Tourniquet** | any tied | count. White, yellow once it hurts, red once it damages the limb |
| **Pain** | level II and III only | numeral. Yellow II, red III |
| **Sick** | any condition at level I or more | the influenza icon with the severity numeral. **No glyphs** in minimal mode |
| **Lungs** | only **while exposed**: breathing gas or standing in a radiation zone | numeral. It tells you to leave. Sickness that continues afterwards shows on the sick badge |
| **Bruises** | 8 or more | count, red |
| Incapacitated overlay | unchanged | — |

These move to the J menu in minimal mode: minor wounds, bandaged and stitched wounds, dirty bandages, the drug badges (painkiller, morphine, epinephrine), disease glyphs and names, and pain I. In `full` mode, today's set stays.

### 3.2 Changes

- `DRPM_Settings.c`: new `hud` block (`mode`, `bruisesFrom`). Settings version 7.
- The snapshot gains a "bleeding" count (open medium and large cuts and punctures) and an "exposed" flag. The server sets the flag when the last gas or radiation sample was above 0.
- `DRPM_Mission.c` chooses the badge set by mode. In minimal mode the sick badge passes no glyphs, which also hides its spacer.
- **The mode reaches clients in the snapshot**, as a small "HUD flags" field: mode, bruise threshold, the vanilla bleeding badge and the vanilla sick badges.
- **This also fixes a bug found while planning.** `wounds.vanillaBleedingBadge` and `sickness.vanillaSickBadges` are set only in the server's mission (`DRPM_Mission.c`, `MissionServer.OnInit`), so clients always use the default (off) whatever the file says. Today that matches the default, so nothing looks wrong yet.

**Done when** a zombie fight shows only bleeding and pain, a cold shows one sick badge, and walking out of a radiation zone takes the lungs badge away.

---

## 4. Stage 6c: the J menu as a diagnosis panel

### 4.1 Layout

The model is **Project Zomboid's health tab** (user, 2026-11-03). The figure is on the left with every injured part marked on it. The right side breaks everything down by body part, all at once, with no clicking needed. Mock-up: `P:\DRP_Medical_src\jmenu-mock.png`, made by `make_jmenu_mock.py` from the real layer atlas and icons.

**Left: the figure.** Skin, organs and skeleton, the Layer button and the colour rules all stay. Two things are new:

- **The skin is split per body part,** cut the same way as the bones. Each part's skin takes a colour wash: red while it bleeds, yellow for bandaged or bruised, faint white for healing.
- **Markers on the figure:** a small icon with a dark disc behind it at each injury. They use the badge icons: wound, bandage, dirty bandage, stitches, bruise, tourniquet. They come from a pool of about 12 small image widgets, placed inside the part's box.
- **Clicking a part** filters the right side to that part. Clicking again shows everything.

**Right: the breakdown.**

- **Headline:** an overall state in words ("Healthy", "Lightly injured", "Badly injured", "Critical") with blood, pain and breathing in words.
- **By body part,** worst part first. Each part is a heading in its worst colour. Under it, one line per finding: name on the left, state on the right in its colour. Examples: "Deep cut / bleeding heavily", "Puncture / bandaged, the dressing is dirty", "Fracture / not splinted", "Tourniquet / on for 2 min, starting to hurt", "Bruises / 3".
- **Three columns below:**
  - **Symptoms:** always shown.
  - **Diagnosed:** glyph, name, level, progress, cure note, and who diagnosed it (§4.2).
  - **Medication:** each active drug with strength and time left, plus the overdose risk in words.
- **Log:** the last few treatment events.

Wording follows PZ: plain words, colour for urgency, no numbers for non-medics. No line on this panel starts a treatment.

### 4.2 What you can know

| Viewer | Sees |
|---|---|
| Yourself | wounds, bones, tourniquets, pain, drugs you took, **symptoms**. Disease names only if diagnosed, or if `diagnosis.selfKnowsDiseases` is on |
| A medic examining with bare hands | the same visible injuries, pulse and breathing in words |
| ... with a **thermometer** (vanilla) in hand | fever, which points to infections: flu, sepsis, rabies |
| ... with a **stethoscope** (new item, Eyewear slot as in Terje) | lung and heart findings, which name chemical poisoning, radiation sickness, pneumonia and sepsis with their level |
| A **blood test kit** (vanilla `BloodTestKit`) used on a person | names the infections in the blood: zombie virus, sepsis, rabies, even before level I would show on the HUD |

A diagnosis is stored per condition on the patient, so their own J menu names it from then on. It is saved, and cleared when the condition clears. This adds one save record, SAVE_VERSION 6.

### 4.3 Changes

- New `diagnosis` settings block. New `DRPM_Diagnosis` per-condition flags on the patient, in the snapshot and in the save.
- The Examine action reads the item in hand: none, thermometer or stethoscope. The blood test kit gets a "Test blood" action on self and target.
- **Stethoscope item:** needs a model. The first choice is a stethoscope in the bought packs staged in `P:\DRP_Items_src`. If there is none, a retexture of a vanilla eyewear item is the fallback. To check.
- Symptom words come from the condition table: each condition gets a `symptoms` list in conditions.json (version 3).

**Done when** your own J menu shows "fever, shivering" for flu, a medic's thermometer adds "fever: suggests an infection", and a blood test names it.

---

## 5. Stage 7: the Terje line-up (numbers)

Small, server-side changes from §4 of the alignment report. They can be built alongside 6b if a build slot is free.

| Change | Detail | Files |
|---|---|---|
| **Zombie virus per wound** | Each cut or puncture from an infected rolls 5% for +0.1. A large puncture rolls 25% for +0.5. Bruises never pass it. Optional hidden incubation below 1.0, off by default. With Stage 6c, a blood test finds it | `DRPM_Patient.OnHit`, sickness settings |
| **Radiation dose and sickness** | Dose decays 0.1/s, ×10 on iodine. Sickness grows from the dose at 100, 500 and 1500 (+0.005, +0.015, +0.05 per s) and decays 0.001/s. The level is the sickness. Damage is (sickness − 2) × 1.5 HP/s | `TickConditions`, `DRPM_Conditions.c` (conditions.json version 3), one more save float |
| **Drug levels** | Each cure drug has a level. It works only on a condition at its level or lower | drugs.json version 3 |
| **Shared overdose** | One overdose value. Each dose adds its own amount, and the value decays 0.0015/s. Knockout risk above 2, health damage above 3. Replaces the per-drug dose windows | `DRPM_Drugs.c`, `DRPM_Patient.c`, the medication panel |

**Done when** the debug commands show it: `cond <name> rad 600` keeps sickness after the dose decays, and three morphine injections in a row knock you out.

---

## 6. Later stages: the Terje systems we lack

In the report's order of value. Each is a stage of its own, planned in detail when it starts.

| Stage | Content | Notes |
|---|---|---|
| **8 Hygiene and vaccines** | Bloody hands from treating wounds. Disinfected hands for 180 s and gloves for 300 s. Bandaging with dirty hands raises infection odds. Vaccines for flu, zombie virus and rabies, which halve growth and clear small amounts for hours | Vaccines are drugs.json rows. Hand state shows in J, and on the HUD only in `full` mode |
| **9 Surgery and internal wounds** | An *internal* wound type for torso punctures (bleeds inside, no bandage helps). A retained bullet in a puncture. Surgery actions with a success chance by tool (surgical kit, field kit), forced pain, blood loss on failure, infection from dirty hands | The strongest medic roleplay hook. Needs a surgical kit item |
| **10 Radiation items** | Contaminated items, cars and corpses. Dosimeters. Lead cases. Decontamination by washing or a shower | Large. Terje's design is the template |
| **11 Sleep** | A sleep stat, drained awake and refilled lying down, faster in a sleeping bag or near warmth. Low sleep blurs the screen and blocks regeneration | J shows it, and the HUD shows it only when low |
| **12 Mind** | Stress from attacks, kills and horror | Optional, and possibly never |

Medic levels, facilities and numeric vitals stay on hold for the skill system, as decided before.

---

## 7. Order, builds and testing

| # | Build | Depends on | User checks in game |
|---|---|---|---|
| 1 | Spikes S1 and S2 (variants, aimed component) | — | nothing; I read the log |
| 2 | 6a treatment by variants, J buttons removed | S1 | bandage and tourniquet a chosen limb by scroll wheel |
| 3 | 6b quiet HUD (+ Stage 7 numbers if convenient) | — | a zombie fight, a cold, a radiation zone |
| 4 | J layout preview image (first draft done: `reports/DRP_Medical J menu mock.png`) | — | approve the look |
| 5 | 6c diagnosis panel, thermometer, blood test, stethoscope | 2, 4 | own J during a cold, a medic's examine |
| 6 | Stage 8 onwards, one at a time | — | per stage |

**Progress, 2026-11-03 evening (v0.6.0):**

- **S1 settled by reading vanilla, no spike build.** `ContinuousDefaultActionInput` is a `StandardActionInput`, so the scroll wheel cycles item actions as it does F actions. Only the action ID travels to the server, so the region goes in `WriteToContext` / `ReadFromContext` (as `ActionBuildPart` sends its part name). The server sets it as the patient's chosen region in `HandleReciveData`. S2 is not done.
- **6a built** (`4_World/DRPM_Variants.c`): variants on bandage, tourniquet on/off, stitch and splint, self and target; per-region need flags (`DRPM_TF_*`) in the snapshot; the J buttons and RPC 48813 are gone. Loaded cleanly and the client registers 10 actions. **The scroll-wheel choice itself is not yet confirmed in game.**
- **6c look built ahead of diagnosis:**
  - Skin cut per body part (atlas now 2048 × 2048, plus a marker disc), three marker slots per part.
  - Headline, rows by part worst first, the three columns and the log. Layout from `DRP_Medical_src/make_menu_layout.py`.
  - The snapshot carries each region's wound records.
  - Conditions are still named, and the symptom words live in `DRPM_Menu.Symptoms` until §4.2 lands.
  - **User: "it worked fine" (2026-11-03).**
- **Also in:** the `/m`, `/medical` and `/health` chat commands open J (for DRP Skills). Next build adds the shared "DRP" Controls group in inputs.xml.

Every build follows the shared-server protocol:

- Announce to the active DRP sessions.
- Build only when nothing else is building.
- Check that all DRP mods load.
- Stop the server and client afterwards while the user is away.

Single-player checks use the debug commands (`cond`, `cure`, `sick`) and infected. Treating another player needs a second client, so it waits for a session with the user.

## 8. Files touched, at a glance

| Area | Files |
|---|---|
| Actions and variants | `4_World/DRPM_Actions.c`, `3_Game/DRPM_Data.c` |
| HUD | `5_Mission/DRPM_Hud.c`, `5_Mission/DRPM_Mission.c`, `3_Game/DRPM_Client.c` (snapshot) |
| J menu | `5_Mission/DRPM_Menu.c`, `gui/layouts/drpm_menu.layout`, `DRP_Medical_src/make_layers.py` (unchanged figure) |
| Diagnosis | new `3_Game/DRPM_Diagnosis.c`, `4_World/DRPM_Patient.c` (save version 6), `4_World/DRPM_Actions.c` (Examine, Test blood) |
| Numbers | `4_World/DRPM_Patient.c`, `3_Game/DRPM_Conditions.c`, `3_Game/DRPM_Drugs.c`, `3_Game/DRPM_Settings.c` |
| Elsewhere | DRP_Admin mod-config descriptions (regenerate), the design doc's §6 and §8, the README |

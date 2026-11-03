# DRP_Medical vs Terje: how the systems line up

Written 2026-11-03 against DRP_Medical v0.5.0 (Stages 1–5 built) and the Terje source in `C:\Users\chris\TerjeMods-study` (master e924a02). The earlier study (`reports/Terje Medicine and Radiation study.md` and `research_notes/Terje study/`) has the full Terje numbers. This report compares the two system by system and says, for each, whether to **adopt** Terje's behaviour, **keep** ours, or **build** what is missing.

## 1. The short answer

- **The foundations already line up.** Both mods use the same HUD technique: badges grafted into vanilla's row, severity colours and Terje's icons. Both have a knockout-instead-of-death state with the same finisher rules, and both keep vanilla's stats as the truth.
- **Two numbers are clearly out of line with Terje and should change:**
  - Zombie virus odds. Ours is roughly five times more likely per hit, and we show it at once.
  - The radiation model. Our dose *is* the sickness. In Terje the sickness lingers after you leave the zone.
- **Our core is deliberately different and better for roleplay.** We track wounds per region and size, with tourniquets, fractures, splints, bandage failure and the J body menu. Terje only counts wounds.
- **Terje has six whole systems we lack.** In order of value: surgery and wound types, vaccines, hand hygiene, the stethoscope and express tests, sleep, and mind. Each is a self-contained stage we could build.

## 2. System by system

| System | Terje | DRP_Medical now | Line up |
|---|---|---|---|
| **HUD badges** | Grafted into vanilla's row. Counter, level and plain styles. White, yellow and red by severity | Same technique and same styles, plus composite lungs and sick badges with coloured disease glyphs. Counts under the icon, numerals top-left | **Keep.** Already aligned, with Terje icons in use |
| **Knockout / death** | `SetCanBeDestroyed(false)`. 900 s timer, 3 s grace, 3-hit finisher, 3600 s cooldown. CPR, adrenaline or defibrillator revive | Same engine call. 1800 s timer, 3 s grace, 3-hit finisher, 1800 s cooldown. CPR freezes the timer and adds time. Epinephrine adds 60 s. Defibrillator revives | **Keep.** Ours is the same design with RP-friendlier timers |
| **Wounds** | Global counters: stub (12 blood/s), bullet (0.5 blood/s), viscera (5 blood/s). No body location | Per-region ledger with cut, puncture, blunt and burn, each minor, medium or large. Large puncture bleeds 12 blood/s, matching Terje's stub | **Keep ours.** Optionally add an *internal* wound type (Terje's viscera) for torso punctures. It would need surgery to close (see §3) |
| **Armour** | Ballistic formula against the clothing's firearm protection. A stopped bullet becomes a hematoma | A bullet whose applied damage is under 50% of its raw damage counts as stopped, and becomes a bruise | **Keep.** Same outcome, simpler test |
| **Bruises** | Hematomas 0–16. Pain at 4, "bad" at 8, health loss above 3 at 0.02/s each. Salves heal them faster | Open blunt wounds on their own badge, white, then yellow from 4 and red from 8 (Terje's thresholds) | **Adopt** Terje's health drain above 3 bruises and a salve item. Both are small additions |
| **Zombie hits** | Per unblocked hit: 50% hematoma, 5% bleed, 1% stub wound, 30% head contusion | 40% bruise, 30% cut, 30% puncture (user rule). Head blows concuss at 60% | **Keep** the user's mix |
| **Zombie virus** | Per hit about 2%, with tiny amounts (+0.1 from a bleed, +0.5 from a stub wound). Hidden below 1.0, so you only find out with a test or stethoscope | 10% of every infected hit, starting at 0.5, shown at once as level I (user rule) | **Adopt** Terje's odds (§4.1). Keep the visible badge |
| **Rabies** | 25% of wolves carry it. Bite sets 0.75. Grows +0.0001/s | 25% per wolf bite, starts at 0.75, grows +0.0001/s | **Aligned.** Optionally make it per wolf rather than per bite |
| **Sepsis** | Own value 0–5. Sources: dirty bandages and sutures, dirty hands while bandaging (25%), surgery with dirty hands (80%), dirty syringes | Vanilla's wound agent. A dirty bandage keeps rolling for infection until disinfected | **Keep** the vanilla agent. **Build** the dirty-hands source with hand hygiene (§3) |
| **Flu, food, cholera, salmonella, heavy metal, chemical** | Converts vanilla's agents into its own 0–5 values and deletes them. Flu only grows in the cold | Vanilla's agents stay the truth. We read levels from vanilla's stage thresholds | **Keep.** Ours stays compatible with vanilla medicine and every other mod |
| **Radiation** | Two values: a dose buffer (0–5000) and a sickness (0–5). The buffer feeds the sickness at 100, 500 and 1500 and decays 0.1/s. The sickness decays only 0.001/s, so it outlasts the zone. Damage is (sickness − 2) × 1.5 HP/s | One dose value is the level (I at any dose, II at 500, III at 1500). It decays 0.1/s. Level III drains a flat 1.5 HP/s | **Adopt** the two-value model (§4.2) |
| **Radiation protection** | Weighted by slot: mask 2.5, body and legs 1, feet, gloves and head 0.5. Weak zones need only a mask | Full NBC suit only by default. The weighted mode uses Terje's exact weights | **Aligned.** Add Terje's weak-zone rule to the weighted mode if wanted |
| **Radiation items** | Items, cars, zombies and animals carry radiation and contaminate. Dosimeters, lead cases, decontamination shower | Zones only | **Build later** as a separate Radiation stage |
| **Concussion** | Light 1.5 or heavy 3.0, decaying 0.002/s (12–25 min). From helmet-stopped headshots, head melee, flashbangs and explosions | Head blow or helmet-stopped bullet, 60% chance. 1200 s, stacking to 2400 s | **Aligned.** Add flashbangs and explosions as sources |
| **Pain** | 0–5, with a floor set by the worst injury and slow decay. Leveled painkillers suppress it | 0–1, the sum of wound pain. Drugs relieve with onset, duration and fade | **Keep.** Ours follows the wounds directly |
| **Drugs** | About 90 items driven by config keys. A drug works only if its level ≥ the condition's level. One shared overdose value | Six drugs in drugs.json. Overdose is counted per drug within a time window | **Adopt** the level rule for cure drugs, and move to one shared overdose value (§4.3) |
| **Fractures, splints, tourniquets** | Vanilla broken legs only | Per-limb fractures, splints, tourniquets with pain and limb damage | **Ours, ahead** |
| **Diagnosis** | Stethoscope in three detail levels, express blood tests, thermometer rises with flu and rabies | Examine action and the J body menu with organ tints | **Build** the stethoscope and tests (§3) |
| **Storage and sync** | Named records in the vanilla save, delta-synced every 0.2 s | Our own records in the vanilla save, with a snapshot RPC to the owner | **Keep** |
| **Admin tools** | COT and VPP compatibility mods expose each stat | DRP_Admin's Mod Config page edits our json files | **Keep.** Add a per-player medical block to DRP_Admin later |

## 3. What Terje has that we don't, ranked for an RP server

1. **Surgery and internal wounds.** Terje replaces sewing with surgery on stub, bullet and viscera wounds. Each operation has a success chance by tool: a surgical kit is 70% on stab wounds, and field kits range from 30% to 80%. Pain is forced high during the operation, a failure costs blood and health, and dirty hands bring sepsis. For us this means a retained bullet or internal bleed that only a medic can fix. That is the strongest medic roleplay hook missing.
2. **Vaccines.** Flu, zombie virus and rabies vaccines halve progression and clear small infections for hours. We already have the drug rows, so this is a small addition.
3. **Hand hygiene.** Bloody hands, disinfected hands for 180 s and gloves for 300 s. Bandaging or operating with dirty hands raises sepsis chances. This is small and feeds medic play.
4. **Stethoscope and express tests.** Find hidden infections, with more detail at higher skill. This pairs with the zombie-virus change in §4.1.
5. **Sleep.** A 0–14000 stat drained awake and refilled lying down, faster in a sleeping bag or near warmth. Low sleep blurs the screen and blocks regeneration.
6. **Mind.** A 0–100 stat worn down by zombie attacks, kills and skinning players. Low mind brings laughter and shaking, and at the bottom a suicide emote. It is heavy and best left to a later stage, or never.

Smaller pieces worth taking along the way:

- Blood-regeneration and hemostatic drugs.
- Syringes filled from ampoules, which go dirty after use.
- Screen effects for pain, concussion and overdose.
- Injury animation levels raised by sickness.

## 4. The three changes that line our numbers up

### 4.1 Zombie virus odds

Today every infected hit has a 10% chance to start the virus at 0.5, and level I shows at once. Terje's defaults work out to about 2% per hit, mostly +0.1, and invisible until 1.0. Fifteen minutes of incubation pass before anything shows.

Proposal:

- Roll the virus per wound rather than per hit. A cut or puncture from an infected rolls 5% for +0.1. A large puncture rolls 25% for +0.5. Bruises never pass it.
- Keep the user rule that any amount shows level I.
- Add an option for Terje-style hidden incubation, off by default.

About 60% of infected hits open a cut or puncture under the user's 40/30/30 mix. That puts the virus on roughly 3–4% of hits, close to Terje's 2%, with most cases small.

### 4.2 Radiation: dose and sickness

Split the radiation value in two:

- **Dose** takes zone exposure and decays 0.1/s, or ten times faster on iodine.
- **Sickness** grows from the dose: +0.005/s over 100, +0.015/s over 500 and +0.05/s over 1500. It decays 0.001/s, or 0.003 × (drug level − sickness level + 1) on medicine.
- The level is the sickness. Level I shows from any amount, per the user rule. Damage is (sickness − 2) × 1.5 HP/s from level II.

A player who leaves the zone stays sick for a while, as in Terje, and iodine starts to matter. The saved record grows by one float, and conditions.json gains the thresholds.

### 4.3 Drugs: the level rule and shared overdose

- **Level rule.** Give each cure drug a level (I to III). It works only on a condition at that level or lower, as in Terje. The rabies vaccine already behaves this way through "max level". This generalises it.
- **Shared overdose.** Every dose adds its own amount to one overdose value, which decays 0.0015/s. Knockout risk starts above 2 and health damage above 3. Taking morphine, painkillers and epinephrine together is then dangerous, as it should be. Today each drug counts only its own doses.

## 5. Suggested order

| Step | Content | Size |
|---|---|---|
| 1 | §4.1 zombie virus odds, §4.2 radiation split, §4.3 drug levels and shared overdose | one build |
| 2 | Hand hygiene and vaccines | one build |
| 3 | Surgery and internal wounds, with surgical kit items | one stage |
| 4 | Stethoscope and express tests | one build |
| 5 | Radiation items, dosimeters and decontamination | one stage |
| 6 | Sleep, then perhaps mind | one stage each |

Licence reminder: the Terje icons we use are CC BY-NC 4.0. That means non-commercial use only, with credit, which is already in the README. Any code idea we take is rewritten in our own words and structure, as before.

# Terje-Medicine and Terje-Radiation — study

Written 2026-11-01 for DRP_Medical. Workshop items 3649957536 (Terje-Medicine) and 3649958757 (Terje-Radiation), both requiring Terje-Core (3649957186). Source read from github.com/TerjeBruoygard/TerjeMods at master e924a02 (2026-10-14), cloned scripts-only to `C:\Users\chris\TerjeMods-study`.

Detail files (verified against the code):

- [HUD bar](../research_notes/Terje%20study/hud_bar.md) — the bottom-right icons: what they show, how they are built on vanilla's badge and tendency rows, how they are fed
- [Medicine](../research_notes/Terje%20study/medicine.md) — architecture, sync and storage, the 22 modifiers and every stat with numbers, armour → hematoma, knockout/coma, items, surgery, settings, diagnosis, integration points
- [Radiation and Core](../research_notes/Terje%20study/radiation_core.md) — the Core framework (settings, records, RPC, scriptable areas, protection, item storage), zones, accumulation, protection, sickness, dosimeters, decontamination, settings

---

## 1. What they are

| | Terje-Medicine | Terje-Radiation |
|---|---|---|
| Uploader | Streatman (the community re-upload; the original author, Terje Bruoygard, deleted his Workshop items; "all current development … by the DayZ community") | same |
| Posted / updated | 19 Jan 2026 / 12 Oct 2026 | same |
| Size | 189 MB | 113 MB |
| Ratings | 200 | 89 |
| Requires | Terje-Core | Terje-Core |
| Script size | 142 files, 13,300 lines (+ Core 142 files, 18,450 lines) | 48 files, 3,400 lines |
| Licence | CC BY-NC 4.0: free to study, modify and build on **for non-commercial use** with credit; "monetizing servers … where TerjeMods are a core component" is listed as prohibited, voluntary donations without benefits are allowed |

Terje-Medicine adds about 25 pills, 25 ampoules, 15 injectors, 3 vaccines, surgical tools, new injury types (scratches, hematomas, concussion, stab, bullet and internal-organ wounds), reworked vanilla diseases and new ones (zombie virus, sepsis, rabies, pain, overdose), sleep and mental-health systems, and a knockout-to-coma system. Terje-Radiation adds radiation zones, a radiation stat on players, items, vehicles, zombies and animals, four dosimeters with working displays, two decontamination liquids, lead containers, a protection system from gas mask to full suit, and a decontamination shower. Both are built on Terje-Core, which supplies settings files, a player-record system with sync, RPC helpers, scriptable areas, a protection framework, custom liquids and admin-tool hooks. Terje-Skills (not studied) adds XP and perks that both mods read when present.

Recent comments mention server crashes when picking up IFAK items and uncertainty about 1.30 compatibility; a "Server crash report" discussion exists. The community maintainer is active (last source merge 14 Oct 2026).

## 2. The HUD bar

What you liked is vanilla's own bottom-right status area, extended. Terje adds three tendency icons (sleep, mind, hand hygiene, each with five severity frames and the vanilla up/down arrows) and about 36 badges in three styles: plain icon, icon with a small counter (0–999: bullet wounds, stab wounds, bruises, clean and dirty bandages, clean and dirty sutures) and icon with a roman numeral I–X (pain, overdose and every disease and leveled drug). Badges are tinted white, yellow or red by severity. Two server settings collapse the detail into vanilla's single "sick" and "pills" badges for owners who want less clutter.

The mechanism is small and clean. TerjeCore's `IngameHud` adds two helpers that instantiate a 35×35 badge template or a 35×81 tendency template, register the widgets in vanilla's own badge and notifier maps, and let vanilla lay them out. A client-side loop in `MissionGameplay.OnUpdate` calls `DisplayBadge` for each badge every frame with the value read from the player's synced records; value 0 hides the badge. No new notifier enums, no `NotifiersManager`, no net-sync variables. The full mechanics and the icon legend are in the HUD detail file.

## 3. How the medicine model works

- **State** is a flat set of named records on the player: 98 in Medicine, 45 synced to the owner and 53 server-only. Diseases are a float 0–5 whose integer part is the level; wounds are plain counters (stab wounds, bullet wounds, hematomas up to 16, clean/dirty bandages, clean/dirty sutures, a viscera flag) with no body-part information. Each counter has a fixed effect per second (a stab wound 12 blood/s, a bullet wound 0.5 blood/s plus 0.01 health/s, viscera 5 blood/s, a clean bandage 0.15 blood/s). Pain is a floor set by the worst injury present and decays slowly; painkillers of a high enough level suppress it.
- **Armour matters**: a modded `BleedingSourcesManagerServer.ProcessHit` runs a ballistic penetration formula (speed × calibre × distance × weight × armour-damage) against the sum of the clothing's `Protection firearm` values for the zone; a stopped bullet becomes a hematoma (and a light concussion on the head), a penetrating one a stab plus a bullet wound with a chance of viscera on the torso. Vanilla damage is still applied by vanilla; Terje only decides the wound type.
- **Treatment** is config-driven: every consumable item has `med…Level/TimeSec` properties read by one `TerjeConsumableEffects` class, so pills, ampoules (drawn into syringes) and injectors need no script. Surgery replaces vanilla sewing: continuous actions with a success roll by tool quality (surgical kit 0.7 for stab wounds, field kits 0.3–0.8), pain forced high during the operation, sepsis risk from dirty hands, and sutures that must be kept disinfected for 30 minutes.
- **Knockout / coma**: when blood or health falls into the critical band the player is made indestructible with the vanilla engine call `SetCanBeDestroyed(false)`, shock is held at 0 (unconscious), and a 900 s timer runs; three hits after a 3 s grace (or a headshot, by setting) finish them; CPR, adrenaline or a defibrillator revive to low health and blood, and a 3600 s cooldown means a second knockout kills. This is the proven answer to the death-interception problem in our design.
- **Sync** uses exactly two net-sync integers on the player (Core's admin-state bits and Medicine's wounds bitmask for other players' interaction menus); everything else is delta-synced records to the owner every 0.2 s by RPC. Storage is inside vanilla `OnStoreSave`, self-describing by record name, so adding or removing a stat never needs a wipe.

## 4. How radiation works

Zones are `TerjeScriptableArea` objects spawned from an XML in the profile (inner radius at full power, linear falloff to the outer radius, height band), never persisted, queried by a server-side grid rather than triggers. Players sample the zone value every 2.5 s and add it to a radiation buffer (0–5000) scaled by body protection; the buffer decays 0.1/s and feeds a sickness value (0–5) at three thresholds (100 / 500 / 1500). Sickness level 1 is vomiting, level 2 adds pain, random bleeding and health damage of 1.5 per point above 2 per second, level 3 continues to death; antirad drugs (levels 1–3) speed the buffer decay tenfold and the sickness decay threefold. Items, vehicles, zombies and animals carry their own buffer, contaminate their carrier up to 25% of their own value, decay at 0.1/s, pass radiation into meat when skinned and into the eater when consumed. Protection is a weighted sum over clothing slots (mask weight 2.5, body and legs 1, feet, gloves and head 0.5) of each item's `Protection radiation` value, with free body-part protection below zone power 0.6 so a gas mask alone suffices in weak zones. Dosimeters read entirely client-side and drive digit textures or an animated needle. Decontamination is soapy water (10 rad/s) or a chemical liquid (50 rad/s) applied to items, or a powered shower tent for people.

## 5. What this means for DRP_Medical

### 5.1 Three techniques to adopt outright

1. **Death interception with `SetCanBeDestroyed(false)`.** The engine honours it (vanilla uses it only in the diag menu; Terje runs it in production). The design's section 2.5 can drop the Health-floor workaround: when a player enters the wounded state (or always, and decide death ourselves), set the player indestructible; a hit that would have killed leaves Health at 0 and the arrest timer decides. Zone health must be repaired on recovery (`SetFullHealth` then restore the global values, as Terje's `SetPlayerHealthMaxFatalZones` does) or the character dies from a zeroed zone later. Finisher rules (N hits after a grace period, headshots) are a cheap, popular addition.
2. **The HUD bar.** Replace the design's `eNotifiers`/`NotifiersManager` plan in section 6.1 with Terje's approach: badge and tendency templates grafted into vanilla's rows, three badge styles, severity colours, and a "detailed badges" setting. It costs no engine budget and looks native. Icons on fixed squares per our rule.
3. **Self-describing persistence.** Named records with a type tag inside `OnStoreSave`, unknown names skipped on load, means the stored shape can grow without a wipe. Our fixed binary layout should become this.

### 5.2 Where our design is deliberately different

- **Per-region wound ledger** (six regions × type × size × state) against Terje's global counters. Terje's model cannot say *where* a wound is, so bandaging is "the worst wound"; ours supports a body menu, tourniquets per limb and region-specific examine. That remains the point of DRP_Medical.
- **Vanilla stats stay the truth** in both; Terje confirms the layered approach works at scale (22 modifiers, 98 records) without touching vanilla's modifier framework.
- **Armour → hematoma** is a better-grounded damage classification than our "bullet always punctures": worth adding to our damage pipeline as "stopped by armour → BLUNT wound".

### 5.3 The strategic question

TerjeMedicine already delivers most of what the design wants, plus sleep, mind, diseases, radiation, skills and an admin-tool compatibility layer, and it is maintained. Three honest options:

| option | what it means | cost | risk |
|---|---|---|---|
| **A. Run Terje mods as-is** | Add Terje-Core, Medicine, Radiation (and Skills) to @DRP_Core's load list; build DRP-specific pieces (factions medic roles, Admin Tool page) as a thin compatibility mod on Terje's hooks | weeks, not months; the Admin Tool reads `TerjeAdmintoolSupport` stats | licence: non-commercial only (a monetised server cannot run it); dependency on community maintenance; current crash reports; no per-region wounds or body menu; Russian-first UX in places |
| **B. Build DRP_Medical on Terje-Core** | Use Core's records, settings, areas, protection and HUD helpers; write our ledger, arrest, roles and menu on top | saves the framework work (sync, settings, areas, HUD) | same licence constraint applies to Core; Core's design choices become ours |
| **C. Build independently** (the current design) | Our own framework in Enforce, techniques learned from Terje and ACE | the most work | none of the licence or dependency constraints; full control of sync budget and compatibility with our other mods |

The deciding fact is whether the DRP server is or will be monetised beyond donations. If it never will be, A or B are rational and A is by far the fastest. If it might be, C is the only clean path, and the design should absorb the three techniques in 5.1.

## 6. Loose ends

- Terje-Skills was not studied; Medicine and Radiation read its perks when present and fall back cleanly.
- The Workshop builds were not downloaded (Steam refuses anonymous DayZ downloads); the GitHub master is the maintainer's source and may be slightly ahead of the 12 Oct Workshop build.
- The wiki claims five dosimeters; the code has four.

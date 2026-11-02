# Terje HUD bar — how the bottom-right status icons work

Read 2026-11-01 from `C:\Users\chris\TerjeMods-study` (TerjeCore and TerjeMedicine, master at e924a02, 2026-10-14). Companion to `medicine.md` and `radiation_core.md`.

## What the player sees

The vanilla bottom-right HUD has two rows: the **tendency row** (hunger, thirst, temperature, blood, health icons with up/down arrows) and the **badge row** (stuffed, sick, wet, fracture, bleeding count, pills, heartbeat). Terje keeps both and adds its own icons to them, so the result looks native:

- Tendency row gains Sleep, Mind and (optionally) Hand hygiene, each an icon with five severity frames and the vanilla arrows.
- Badge row gains about 36 medical badges in three styles (`TerjeBadgeType`):
  - `DEFAULT`: icon only (viscera, contusion, salve, hemostatic, blood regen, vaccines A/B/C, adrenaline, immunity gain, health gain, disinfected hands).
  - `COUNTER`: icon with a small number in the corner, 0–999 (bullet wounds, stab wounds, hematomas, clean bandages, dirty bandages, clean sutures, dirty sutures).
  - `LEVELED`: icon with a roman numeral I–X (pain, overdose, zombie virus, sepsis, influenza, poison, biohazard, rabies, and each leveled drug: antipoison, painkiller, antidepressant, antibiotic, antibiohazard, rabies cure; radiation sickness and antirad from TerjeRadiation).
- Colour by severity when `Core.ColorizedHudBadges` is on: white (220,220,220) default, yellow (220,220,0) warning, red (220,0,0) critical. Rules in `GetTerjeBadgeColor`: fracture/bleeding red; sick/poisoned/legs yellow; contusion and dirty bandages/sutures yellow; bullet/viscera/stab/zombie virus red; leveled diseases yellow at level ≤ 2, red above; hematomas yellow ≤ 8, red above.
- The vanilla bleeding badge icon is swapped for Terje's "scratch" icon.
- Two server settings collapse the detail: `Core.DetailedDiseaseHudBadges` (default true) and `Core.DetailedHealingHudBadges` (default false). When off, the individual disease or drug badges are not drawn and the vanilla "sick" / "pills" badges light up instead via `HasTerjeDisease()` / `HasTerjeHealings()`.
- In a knockout (coma) a centred text line is shown (`TerjeCore/Layouts/TerjeWidgetTextCentered.layout`) if `Medicine.KnockoutShowInfo`.

The Workshop legend image (medicine): Flu/Cold/Pneumonia, Pain, Stomach poison, Bruise, Zombie virus, Rabies, Contusion, Chemical poisoning, Blood poisoning (sepsis) | Scratch (light bleed), Deep wound (heavy bleed), Bullet wound, Internal organs wound, Bandaged wound clean/dirty, Sutured wound clean/dirty, Disinfected hands | Blood regeneration, Fast blood clotting, Zombie virus vaccine, Flu vaccine, Rabies vaccine, Mental state, Sleeping state.

## How it is built (TerjeCore `Scripts/5_Mission/IngameHud.c`, 243 lines)

`modded class IngameHud` adds two registration helpers that graft new widgets into vanilla's own maps:

- `RegisterTerjeNotifierWidget(iconPath, name)`: instantiates `TerjeCore/Layouts/TendencyTemplate.layout` (a 35×81 panel: a 35×35 `ImageWidget` plus six arrow images reusing vanilla `set:dayz_gui image:iconArrowUp1..3`, flipped for down), renames its children to `Icon<name>`, `<name>ArrowUp1..3`, `<name>ArrowDown1..3` so vanilla's `DisplayTendency` finds them, measures the spacing of vanilla's Thirsty/Hungry widgets, widens `NotifiersPanel` by one slot, appends the widget at the right end, shifts `BadgesSpacer` and `BadgesPanel` right by one slot, and loads five icon frames from `iconPath` with `{ID}` replaced by 0..4. The id is the next free key in `m_StatesWidgetNames`; the widget goes into `m_StatesWidgets`. If a widget of that name already exists (HUD re-init) it is re-registered instead of duplicated.
- `RegisterTerjeBadgetWidget(iconPath, name, type)`: instantiates `TerjeCore/Layouts/BadgeTemplate.layout` (35×35 `ImageWidget`, right/bottom aligned, with a 16×14 `TextWidget` child `<name>_TerjeCounter` in font `sdf_MetronLight24` at the corner), adds it to `m_Badges`, registers in `m_BadgesWidgetNames`, `m_BadgesWidgets`, `m_BadgesWidgetDisplay` and the Terje-only `m_BadgesWidgetTerjeType`, hidden by default.
- `override DisplayBadge(key, value)`: calls vanilla (which shows/hides the badge and lays the row out), then writes the counter text ("" / number / roman numeral) and applies the colour.
- Vanilla's own layout code handles positions, so Terje never computes badge positions.

Icons come from one atlas per mod: `TerjeMedicine/Textures/icon_medicine.imageset` (`set:TerjeMedicine_icon image:tm_<name>`), `TerjeRadiation/Textures/icon_radiation.imageset`. Tendency icons use five frames `tm_sleeping_0..4`.

Registration happens in two hooks: `InitBadgesAndNotifiers()` (vanilla, overridden per mod) for badges, and a Terje-added `InitConditionalTerjeBadgesAndNotifiers()` called from `MissionGameplay.OnInit` for notifiers that depend on server settings (sleep, mind, hand), because settings are only known after connect.

## How it is fed

Client-side, every frame: TerjeCore `MissionGameplay.OnUpdate` → `OnUpdateTerjeCustomBadges(player, detailedDisease, detailedHealing)`; TerjeMedicine's override calls `m_Hud.DisplayBadge(TERJE_BADGE_X, player.GetTerjeStats().GetXLevel()/Count())` for every badge and `m_Hud.DisplayNotifier(id, tendency, level)` for the three notifiers. The values come from the player's synced Terje records (owner-only RPC deltas every 0.2 s), never from net-sync variables. `DisplayBadge` with value 0 hides the badge, so no per-badge visibility logic is needed.

Screen effects are driven in the same loop (`OnUpdateTerjeCustomGUI`): pain, overdose, concussion, sleep and psionic PPE requesters with strength settings `Medicine.*VisualEffects`.

## Why it is worth copying for DRP_Medical

- It costs no engine resources: no new `eNotifiers`, no `NotifiersManager` subclass, no net-sync variables; just widgets added to the existing HUD maps and a client loop reading the owner's snapshot.
- Three badge styles cover everything a medical mod shows: boolean states, counts (wounds, bandages) and levels (pain, drugs, diseases), with severity colour.
- It respects the vanilla HUD toggles and layout, so it works with the vanilla HUD hidden/shown and with other HUD mods that extend the same panels.
- The two "detailed" settings are a good answer to icon clutter: server owners choose between one "sick" icon and the full set.

Caveats: the badge row is a single right-aligned line; with 36 badges plus vanilla's own it can run across the screen when a player has everything at once (Terje accepts this). Badge ids are allocated at init in registration order, so two mods registering badges are fine as long as both use the helper. Icon atlases must be 35 px-friendly squares, on fixed squares (our icon rule).

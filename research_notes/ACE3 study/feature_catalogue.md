# ACE3 Component Catalogue (addons/ and optionals/, excluding medical, core/UI and map modules)

Source: `docs/wiki/feature/*.md` (144 pages), each addon's `config.cpp` CfgPatches `requiredAddons`, `initSettings.inc.sqf`, README.md and function names. "Deps" lists requiredAddons beyond `ace_common`; "Settings" lists CBA settings (abbreviated). Entries with no doc page are flagged. The medical addons are covered in `medical_core.md` and `medical_treatment_gui_feedback_ai.md`; common, interact_menu, interaction, settings, zeus, headless, spectator, respawn, ui, weather and the map addons are covered in `framework_architecture.md`.

## Weapons & ballistics

- **advanced_ballistics** - Real-world drag (ballistic coefficients), air density, altitude-varying wind, spin drift, Coriolis/Eotvos, transonic instability, barrel-length/powder-temperature muzzle velocity, bullet trace effect, and a Ctrl+Shift+K inclination protractor. Settings: enabled, ammoTemperature, barrelLengthInfluence, muzzleVelocityVariation, bulletTrace, simulationInterval. Deps: ace_ballistics, ace_weather.
- **ballistics** - Config-only realistic muzzle velocity/air friction/dispersion; silencers only remove flash/blast; adds 7.62 subsonic, AP and IR-Dim tracer ammo, M118 for the EBR. No settings. Deps: none.
- **winddeflection** - Wind deflects bullets and grenades (not shells/missiles); works alone or with advanced ballistics. Settings: enabled, vehicleEnabled, simulationInterval. Deps: none.
- **scopes** - Vertical/horizontal mil adjustment of sniper scopes via PageUp/Down (+Shift/Ctrl), zero correction, simplified zeroing, reference atmosphere. Settings: enabled, forceUseOfAdjustmentTurrets, correctZeroing, defaultZeroRange, overwriteZeroRange, simplifiedZeroing, deduceBarometricPressureFromTerrainAltitude, zeroReference*, useLegacyUI. Deps: none.
- **overheating** - Weapon temperature from mass/rounds fired: jamming (clear with Shift+R), ROF and dispersion changes, cookoff of chambered rounds, spare-barrel swapping, cooling by weather/canteens. Settings: enabled, heatCoef, coolingCoef, jamChanceCoef, overheatingDispersion/RateOfFire, cookoffCoef, unJamOnReload/SwapBarrel, unJamFailChance, particle effects. Deps: ace_interaction.
- **recoil** - Reduced upward recoil, stance/weapon-dependent camshake, extra dispersion in bursts >3 rounds. No settings. Deps: none.
- **reload** - Hides exact round count; Ctrl+R "check ammo" estimates magazine weight. Settings: displayText, showCheckAmmoSelf. Deps: ace_interaction.
- **reloadlaunchers** - Interaction to load a magazine into a buddy's launcher. Settings: displayStatusText. Deps: ace_interaction.
- **magazinerepack** - Self-interact to consolidate partial magazines of one type; timed per round/belt link. Settings: timePerAmmo, timePerMagazine, timePerBeltLink, repackLoadedMagazines, repackAnimation. Deps: ace_interaction.
- **safemode** - Ctrl+` puts any weapon on safe; changing fire mode takes it off. No settings. Deps: none.
- **weaponselect** - Holster weapon on back (0), unbound quick weapon/vehicle-weapon keys, quick engine on/off, safer grenade select keys. Settings: displayText. Deps: none.
- **smallarms** - Config tweaks: unified magazine names, no tracers in non-tracer rifle mags, real pistol/SMG capacities, ROF. No settings. Deps: none.
- **flashsuppressors** - Makes the game's hidden flash suppressor attachments available. No settings. Deps: none.
- **optics** - Animated 2D and PiP variants of RCO/MRCO/ARCO/LRPS/MOS. No settings. Deps: none.
- **realisticnames** - Renames vehicles, weapons, magazines, grenades, charges and mines to real-world names. No settings. Deps: ace_optics.
- **casings** - Spawns persistent empty casings when infantry weapons fire. Settings: enabled, maxCasings. Deps: none.
- **thermals** - Lowers human thermal signature so people are not "torches". No settings. Deps: none.
- **ai** - Config-only AI changes: burst fire at short range, longer engagement ranges, no CQB dead zones. Settings: assignNVG. Deps: none.
- **csw** (Crew Served Weapons) - Static weapons are assembled from a carried tripod plus weapon bag, loaded/unloaded manually with magazines from inventory; AI reload support. Settings: defaultAssemblyMode, handleExtraMagazines(+Type), ammoHandling, dragAfterDeploy, progressBarTimeCoefficent. Deps: ace_interaction.
- **mk6mortar** - Mk6 mortar overhaul: wind deflection, 82mm rangetable instead of computer, manual round loading at the muzzle, charge switching with F. Settings: airResistanceEnabled, allowComputerRangefinder, allowCompass, useAmmoHandling. Deps: ace_csw, ace_artillerytables.
- **artillerytables** - In-vehicle rangetables (elevation/azimuth) for artillery, optional shell wind/air friction, optional artillery computer disable. Settings: advancedCorrections, disableArtilleryComputer. Deps: ace_interaction.
- **xm157** - Framework for the XM157 smart scope (Tab rangefinding, Delete/End menus, airburst support); does not add a scope. No settings. Deps: ace_advanced_ballistics, ace_scopes.
- **milr** - IR laser attachment with rangefinder and ballistic computer; Tab ranges, shows drop in MRAD and auto-zeroes the laser. Settings: showRangeHint. Deps: ace_interaction.
- **disposable** - Makes the NLAW a one-shot disposable launcher (framework used by compat mods). No settings. Deps: none.

## Explosives & grenades

- **explosives** - Precise placement, trigger types (clacker, dead-man switch, timer, etc.), attach to vehicles, defuse with Defusal Kit, toe-popper leg damage. Settings: requireSpecialist, punishNonSpecialists, explodeOnDefuse, customTimerMin/Max/Default. Deps: ace_interaction.
- **grenades** - Throw modes (high/precision/drop) on key 8, hand flares, M84 stun, AN-M14 incendiary; separate frag/non-frag select keys. Settings: convertExplosives. Deps: none.
- **advanced_throwing** - Alternate throwing (Shift+G): cook, throw arc indicator, normal/high/drop modes, free-look aiming, pick up and rethrow grenades. Settings: enabled, showThrowArc, showMouseControls, enablePickUp(+Attached), throwStepSetting, enableTempWindInfo. Deps: ace_weaponselect.
- **frag** - Shrapnel simulation for explosives, with reflections and spalling. Settings: enabled, spallEnabled, spallIntensity, reflectionsEnabled. Deps: none.
- **minedetector** - Detector framework plus VMH3/VMM3; the active detector polls `nearestObjects` for classes registered as detectable (mines) and plays a proximity sound. Settings: BoostRadius. Deps: ace_explosives.
- **chemlights** - Throwable chemlights in six colours plus brighter "Hi" variants (8-12 h / 30 min), with IR-chemlight support and a shield menu. No settings. Deps: none.
- **attach** - Attach chemlights/IR grenades/IR strobe to yourself or a vehicle via interaction (`attachTo` on the unit or a chosen vehicle point). No settings. Deps: ace_interaction.

## Vehicles (ground)

- **vehicles** - Speed limiter (Del) and cruise control (Ins), engine start delay, reduced fuel range, shared main-gun muzzles, boat tracer colours, Fennek fixes, realistic MG ROF, no lock-on for MBT guns/mortars, optional keep-engine-running. Settings: speedLimiterStep, keepEngineRunning, showEjectAction, hideEjectAction. Deps: none.
- **vehicle_damage** - Component-based armour damage (engine, hull, turret, barrel, tracks, wheels, fuel tank, SLAT, ERA) by warhead type (AP/HEAT/tandem/HE), crew injury and cook-off chances. Settings: enabled, enableCarDamage. Deps: ace_cookoff.
- **cookoff** - Engine fires on heavy damage, ammunition cook-off on destruction, exploding ammo boxes. Settings: enableAmmoCookoff, enableFire, enableAmmobox, probabilityCoef, cookoffDuration, ammoCookoffDuration, removeAmmoDuringCookoff, destroyVehicleAfterCookoff, cookoffEnableProjectiles/Sound. Deps: none.
- **fcs** - Fire control system for tanks/helicopters: hold Tab to track moving targets, tap to lase; manual lasing required; airburst for AA cannons. No settings. Deps: ace_interaction.
- **hunterkiller** - Commander/gunner can observe (Q) or slew (E) each other's turret. No settings. Deps: none.
- **vehiclelock** - Lock/unlock vehicles and inventory with side keys (ACE_key_west/east/indp/civ/master), lockpick item; disabled by default. Settings: vehicleStartingLockState, defaultLockpickStrength, lockVehicleInventory. Deps: ace_interaction.
- **viewports** - Hold Ctrl and look at a periscope/monitor to see through it (PiP view). Settings: enabled. Deps: none.
- **quickmount** - Keybind to board the looked-at vehicle; "Get In" seat interactions. Settings: enabled, enableMenu, enable3d, distance, speed, priority. Deps: ace_interaction.
- **norearm** - Hides the vanilla rearm action on vehicles/boxes/corpses. No settings. Deps: none.
- **novehicleclanlogo** - Removes clan logos from player-controlled vehicles. Settings: enabled. Deps: none.
- **switchunits** - Mission-maker PvP tool: players click AI on the map to control them. Settings: enableSwitchUnits, switchToWest/East/Independent/Civilian, enableSafeZone, safeZoneRadius. Deps: none.

## Aircraft & missiles

- **aircraft** - Flight-model tweaks, Comanche magazines/gatling ROF, missile-lock warnings, semi-auto flare mode (Ctrl+C), pilot/copilot eject, Wildcat laser marker. No settings. Deps: none.
- **missileguidance** - Advanced Missile Guidance (AMG) framework: seekers, attack profiles (TOP/DIR via Ctrl+Tab), countermeasure effects. Settings: flareEffectivenessCoef, flareAngleCoef, chaffEffectivenessCoef. Deps: ace_laser.
- **laser** - Shared laser designation maths (codes, seeker cone, laser target objects) used by guidance components. Settings: dispersionCount, showLaserOnMap. Deps: none.
- **markinglaser** - High-power IR marking laser on aircraft (Alt+L: off/on/blink), synced to the targeting laser. No settings. Deps: ace_laser.
- **javelin** - Titan/Javelin lock on any thermal signature (hold Tab), top-down or direct mode. No settings. Deps: ace_main, ace_missileguidance.
- **nlaw** - Predicted-line-of-sight guidance: track target 2-3 s with Tab, direct or overfly-top-attack. No settings. Deps: ace_missileguidance.
- **hellfire** - AGM-114K/N laser-guided and 114L radar-homing Hellfires with LOBL/LOAL-DIR/LOW/HI profiles; pylon magazines. No settings. Deps: ace_interaction, ace_missileguidance.
- **hot** - Wire-guided SACLOS HOT 1/2/2MP/3 missiles (wire snaps past 4000-4300 m). No settings. Deps: ace_missileguidance.
- **dragon** - M47 Dragon SACLOS launcher assembled on a tripod with the SU-36/P sight; stadia ranging. No settings. Deps: ace_hot, ace_csw.
- **metis** - Converts vanilla Vorona guidance to ACE SACLOS. No settings. Deps: ace_missileguidance.
- **maverick** - Laser-guided AGM-65L and KH25ML pylon magazines. No settings. Deps: ace_missileguidance.
- **missile_clgp** - Pike 40 mm laser-guided grenade (EGLM wells) and Copperhead M712 155 mm shell programmed via a 5-digit code (trajectory, delay, laser code). No settings. Deps: ace_missileguidance.
- **missile_aim120** - AIM-120, AIM-132, R-77 active-radar missiles (README only). Deps: ace_missileguidance.
- **missile_aim9** - AIM-9 and R-73 (README only). Deps: ace_missileguidance.
- **missile_gbu** - GBU-12 laser-guided bomb (README only). Deps: ace_missileguidance.
- **missile_sdb** - GBU-39 Small Diameter Bomb (README only). Deps: ace_missileguidance.
- **missile_sam** - MIM-104 Patriot, S-400, RIM-162 (README only). Deps: ace_missileguidance.
- **missile_manpad** - ACE guidance for all vanilla MANPADs (README only). Deps: ace_missileguidance.
- **missile_vikhr** - Vikhr beam-riding ATGM (README only). Deps: ace_missileguidance.
- **missile_hud** - Draws missile seeker/GPS/laser info on the player's vehicle HUD (README only). Deps: ace_missileguidance.
- **spike** - SPIKE LR missile with its own operator camera, view modes and mid-course navigation (README only). Deps: none.
- **pylons** - In-game pylon loadout editor with saved presets; by default needs toolkit, engineer and rearm vehicle. Settings: requireEngineer, requireToolkit, enabledFromAmmoTrucks, rearmNewPylons, searchDistance, timePerPylon, enabledForZeus. Deps: ace_interact_menu.
- **parachute** - Altimeter watch replaces free-fall HUD, non-steerable chute, cut chute/reserve, smoother landing, failure chance. Settings: hideAltimeter, failureChance. Deps: none.
- **fastroping** - Fast-rope from FRIES-equipped helicopters: prepare FRIES then deploy ropes; ropes are `ropeCreate` segments from a hook attached to the FRIES point, the unit is attached to a dummy that descends at 6 m/s while the rope unwinds. Settings: requireRopeItems, autoAddFRIES. Deps: ace_interaction, ace_logistics_rope.
- **gforces** - G-force tunnel vision and blackout for aircrew. Settings: enabledFor, coef. Deps: none.

## Logistics

- **cargo** - Load/unload/deploy objects into vehicles. Mechanism: each item has an `ace_cargo_size` number (config or setVariable), each vehicle an `ace_cargo_space`; loading is allowed when size <= space left. Settings: enable, loadTimeCoefficient, paradropTimeCoefficent, enableDeploy, enableRename, carryAfterUnload, openAfterUnload, unloadOnKilled, checkSizeInteraction. Deps: ace_interaction.
- **towing** - Tow vehicles with rope items. Mechanism: the player picks a rope, `ropeCreate` runs from the chosen point on the towing vehicle to a helper in the player's hand, then the rope end is re-attached to a hook object attached at the clicked point on the towed vehicle; rope length comes from the rope item's `ace_logistics_rope_length`. Settings: enabled, addRopeToVehicleInventory. Deps: ace_interaction, ace_logistics_rope.
- **logistics_rope** - Rope items ACE_rope3/6/12/15/18/27/36 (length in metres) used by towing and fastroping. No settings. Deps: none.
- **refuel** - Refuel from trucks/pumps/jerry cans. Mechanism: take a nozzle object (attached to the hand) linked to the source by a `ropeCreate` hose of `hoseLength`; connect to a vehicle and fuel transfers in litres at `rate`, drawn from the source's fuel cargo. Settings: enabled, rate, cargoRate, hoseLength, progressDuration. Deps: ace_interaction.
- **rearm** - Rearm vehicles from supply vehicles: whole vehicle, per magazine, or per-caliber ammo boxes carried to the vehicle; supply unlimited, point-based or specific magazines; pylon alignment option. Settings: enabled, level, supply, distance, usePylonPosition. Deps: ace_interaction.
- **repair** - Wheel/track replacement using spare parts moved via cargo, hitpoint repair by engineer level, wheel patching, full repair at repair zones. Settings: enabled, engineerSetting_*, repairDamageThreshold(_engineer), fullRepairLocation/RequiredItems, patchWheel*, wheelChangeTime, miscRepairTime, addSpareParts, consumeItem_toolKit, autoShutOffEngine, and more. Deps: ace_interaction.
- **fortify** - Place fortification objects with a Fortify Tool. Mechanism: mission makers register per-side object lists `[class, cost]` and a budget (`ace_fortify_Budget_<side>`); each deployment checks and subtracts its cost. Settings: timeCostCoefficient, timeMin, markObjectsOnMap. Deps: ace_interaction.
- **trenches** - Dig small/big envelope trenches with an entrenching tool. Mechanism: a no-geometry preview is placed, then a progress bar raises the trench model and stores `progress` on it so digging can be continued, camouflaged or removed. Settings: small/bigEnvelopeDigDuration, small/bigEnvelopeRemoveDuration. Deps: ace_interaction.
- **sandbag** - Stackable physics-enabled sandbags; empty bag is filled only on grass/sand surface, then positioned with a preview object following the camera. No settings. Deps: ace_interaction.
- **concertina_wire** - Deployable coils; on contact `vehicleDamage` destroys the wheel hitpoints of cars/wheeled APCs (tanks only occasionally at speed). No settings. Deps: ace_apl, ace_interaction.
- **tacticalladder** - Backpack ladder: `ACE_TacticalLadder` is created, then positioned and extended with scroll-wheel-driven `animate` calls before confirming. No settings. Deps: ace_apl, ace_interaction.
- **logistics_wirecutter** - Wirecutter item: interaction on fences runs a timed action then a server event destroys the fence. No settings. Deps: ace_interaction.
- **logistics_uavbattery** - ACE_UAVBattery item: consumed to set a Darter quad-copter's fuel to 1. No settings. Deps: ace_interaction.
- **slideshow** - Mission-maker images on whiteboards/TVs with other objects as remotes. No settings. Deps: none.

## Player interaction & movement

- **captives** - Cable-tie restrain, escort, load/unload captives into vehicles, frisk, surrender. Settings: allowHandcuffOwnSide, allowSurrender, requireSurrender, requireSurrenderAi. Deps: ace_interaction.
- **dragging** - Drag or carry unconscious/dead units and objects; weight limits. Settings: weightCoefficient, skipContainerWeight, dragAndFire, allowRunWithLightweight. Deps: ace_interaction.
- **disarming** - Open and strip the inventory of captive/unconscious units. No settings. Deps: ace_interaction.
- **gestures** - 14 communication gestures via self-interaction/keybinds. Settings: showOnInteractionMenu. Deps: ace_interact_menu.
- **finger** - Shift+` points; nearby players (4 m) see a marker. Settings: enabled, maxRange, indicatorColor, indicatorForSelf, proximityScaling, sizeCoef. Deps: none.
- **nametags** - Nametags, ranks, vehicle crew info and VON/ACRE/TFAR soundwaves. Settings: showPlayerNames, showPlayerRanks, showNamesForAI, playerNamesViewDistance/MaxAlpha, tagSize, colours, showSoundWaves, showVehicleCrewInfo, showCursorTagForVehicles. Deps: ace_interaction.
- **dogtags** - Dog tags with name, SSN and blood type; check or take from casualties. No settings. Deps: ace_interaction.
- **sitting** - Sit on chairs via interaction. Settings: enable. Deps: ace_interaction.
- **tagging** - Spray-paint tags on static objects. Settings: quickTag. Deps: ace_interaction.
- **intelitems** - Notepad, document and photo objects carrying intel text/images for pickup. No settings. Deps: ace_interact_menu, ace_zeus.
- **field_rations** - Hunger and thirst with food/drink items and water sources; HUD indicators. Settings: hud, zeusUpdates. Deps: ace_interact_menu.
- **advanced_fatigue** - ATP-based stamina model (stance, weapon, speed, load, slope, injuries, carrying, temperature) with a fading stamina bar. Settings: enabled, performanceFactor, recoveryFactor, loadFactor, terrainGradientFactor, enableStaminaBar, fadeStaminaBar, staminaBarContainer. Deps: none.
- **hearing** - Deafness from explosions/large calibres; earplugs, electronic protection, crew helmets. Settings: enableCombatDeafness, earplugsVolume, unconsciousnessVolume, disableEarRinging, autoAddEarplugsToUnits, enabledForZeusUnits, explosionDeafnessCoefficient, enableNoiseDucking. Deps: ace_interaction.
- **goggles** - Eyewear tint, rain drops, dirt/dust from explosions and rotor wash, cracked glasses; Ctrl+Shift+T wipes. Settings: effects, drawOverlay, showInThirdPerson, showClearGlasses. Deps: none.
- **nightvision** - NVG generations (1/2/4, wide), ambient-light grain/noise, brightness adjust (Alt+PgUp/PgDn), blur when aiming. Settings: effectScaling, noiseScaling, fogScaling, aimDownSightsBlur, disableNVGsWithSights, shutterEffects, firedEHs. Deps: none.
- **overpressure** - Backblast behind launchers and recoilless guns; overpressure zones around tank/artillery muzzles. Settings: backblastDistanceCoefficient, overpressureDistanceCoefficient. Deps: none.
- **volume** - Keybind/automatic volume lowering in vehicles with reminders. Settings: (from acex prefix) in-vehicle lowering, percentages, fade, notification. Deps: none.
- **noradio** - Mutes the player's own automatic callouts. Settings: enabled. Deps: none.
- **noidle** - Removes idle animations. No settings. Deps: none.
- **viewdistance** - Separate view distances on foot/in land vehicle/in air, server limit, object VD coefficient. Settings: enabled, limitViewDistance, viewDistanceOnFoot/LandVehicle/AirVehicle, objectViewDistanceCoeff. Deps: none.
- **viewrestriction** - Restrict first/third person per foot/land/sea/air. Settings: mode, modeSelectiveFoot/Land/Sea/Air. Deps: none.
- **gunbag** - Store and swap a second weapon in a gunbag backpack. Settings: swapGunbagEnabled. Deps: ace_interaction, ace_movement.
- **backpacks** - Zipper sound when someone opens your backpack. No settings. Deps: none.
- **fire** - Units and objects catch fire and spread it; stop-drop-roll, rain/water extinguish, pat-out interaction; ties into vehicle cook-off. Settings: enabled, enableFlare, enableScreams, dropWeapon. Deps: none.
- **flags** - Carryable/placeable flags from the arsenal. Settings: enableCarrying, enablePlacing. Deps: ace_interact_menu, ace_interaction.
- **marker_flags** - Placeable small marker flags. Settings: placeAnywhere. Deps: ace_interaction, ace_interact_menu.
- **map_gestures** - Hold LMB on the map to show a pointer to nearby players/group. Settings: enabled, maxRange(+Camera), interval, colours, onlyShowFriendlys, allowCurator/Spectator, briefingMode. Deps: none.
- **fieldmanual** - In-game field manual (Escape menu) describing ACE items/mechanics. No settings. Deps: none.

## Equipment & devices

- **vector** - Vector 21 rangefinder: Tab/R key combos give slope/horizontal distance, azimuth, inclination, two-point distances and fall of shot; data can be pushed to MicroDAGR/DAGR/ATragMX. No settings. Deps: none.
- **microdagr** - Handheld GPS (Home key) with compass, map/satellite view, waypoints and Vector link; map data can be limited by module. Settings: mapDataAvailable, waypointPrecision. Deps: none.
- **dagr** - Defense Advanced GPS Receiver overlay: menu-driven waypoints, grid/elevation/heading output, receives Vector data. No settings. Deps: ace_weather.
- **kestrel4500** - Pocket weather meter: heading, wind/crosswind/headwind, pressure, humidity, temperature, density altitude, min/max/avg; reads ACE weather. No settings. Deps: ace_weather.
- **atragmx** - Horus ATragMX ballistic calculator with gun list, atmosphere, target column, truing and Vector/DAGR input. No settings. Deps: ace_advanced_ballistics, ace_weather.
- **rangecard** - Self-updating range card (drop in MRAD per range) computed for the current weapon/ammo/zero; copyable. No settings. Deps: ace_advanced_ballistics, ace_scopes.
- **huntir** - 40 mm HuntIR round deploys a parachute camera; the HuntIR monitor opens a controllable camera view (zoom, NV, rotate) until it lands. No settings. Deps: none.
- **spottingscope** - Self-interact places an `ACE_SpottingScopeObject` at your feet that you get into as a static optic. No settings. Deps: ace_apl, ace_interaction.
- **tripod** - SSWT kit places a packable tripod with adjustable legs to rest a weapon on. No settings. Deps: ace_interaction.
- **yardage450** - Bushnell Yardage Pro 450: tap R to power, hold to acquire, shows metres. No settings. Deps: ace_apl, ace_laser.
- **mx2a** - MX-2A handheld thermal imager (README only). Deps: ace_apl.
- **flashlights** - Handheld map lights (MX-991, XL50, KSF-1) toggled on the map screen; emits a glow visible to others. No settings. Deps: ace_interaction.
- **irlight** - DBAL-A3 (IR laser/illuminator/visible modes) and SPIR IR flashlight attachments, with long-range `_LR` variants and a momentary keybind. No settings. Deps: none.
- **laserpointer** - Visible-light laser attachment, mode switch Ctrl+L (also for BI lasers). No settings. Deps: none.

## Arsenal, inventory & wardrobe

- **arsenal** - ACE Arsenal: magazine selection, search, accessory tabs, favourites, default/public/shared loadouts, VA loadout import, stats. Settings: allowDefaultLoadouts, allowSharedLoadouts, enableModIcons, camInverted, enableIdentityTabs, loadoutsSaveFace/Voice/Insignia, defaultToFavorites, favoritesColor, showUnavailableItems, fontHeight, EnableRPTLog. Deps: none.
- **inventory** - Larger inventory dialog. Settings: inventoryDisplaySize. Deps: none.
- **wardrobe** - No doc page; stringtable shows self-interactions to swap uniform/headgear variants (gloves on/off, collar open/close, goggles, bandanna, foliage). Settings: enableAction. Deps: ace_goggles, ace_interact_menu.
- **fonts** - Fixed-width font asset. Deps: ace_main.
- **apl** - APL-licensed model assets used by other addons. Deps: ace_main.

## Compatibility addons (compat_*)

- **Bohemia CDLCs**: compat_csla (CSLA Iron Curtain), compat_gm (Global Mobilization), compat_sog and compat_sogns (S.O.G. Prairie Fire; Nickel Steel pack), compat_spe and compat_spex (Spearhead 1944 and its expansion), compat_ws (Western Sahara), compat_rf (Reaction Forces), compat_ef (Expeditionary Forces).
- **RHS**: compat_rhs_usf3, compat_rhs_afrf3, compat_rhs_gref3, compat_rhs_saf3.
- **CUP**: compat_cup_weapons, compat_cup_units, compat_cup_vehicles (also needs ace_interaction), compat_cup_terrains.
- **Other mods**: compat_aegis (Aegis), compat_atlas (Atlas), compat_cfp (Community Factions Project), compat_cwr3 and compat_cwr3_baf (Cold War Rearmed III, BAF expansion), compat_r3f (R3F Armes), compat_rh_acc / compat_rh_de / compat_rh_m4 / compat_rh_pdw (Robert Hammer accessories, pistols, M4s, PDWs), compat_rksl_pm_ii (RKSL S&B PM II scopes, needs ace_scopes), compat_sma3_iansky (SMA Iansky optics, needs ace_scopes).

## Optionals (opt-in PBOs)

- **noactionmenu** - Removes the weapon-select scroll action.
- **nocrosshair** - Removes the weapon crosshair.
- **nomedical** - Disables ACE medical (deps ace_main).
- **norealisticnames** - Reverts realistic names (deps ace_main).
- **nouniformrestrictions** - Removes side restrictions on vanilla uniforms.
- **particles** - More realistic smoke from hand/40 mm/artillery smoke.
- **realisticdispersion** - Realistic dispersion values (deps ace_ballistics; no README).
- **tracers** - ACE2-style ball tracers (deps ace_ballistics).

Notes: addons without a doc page (wardrobe, spike, mx2a, missile_aim120/aim9/gbu/sdb/sam/manpad/vikhr/hud, realisticdispersion optional) are described from README/stringtable/function names and flagged as such. Setting names are the CBA setting identifiers from each addon's `initSettings.inc.sqf`.

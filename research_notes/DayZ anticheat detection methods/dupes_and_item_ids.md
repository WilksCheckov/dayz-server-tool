# Item duplication (duping) in DayZ standalone and anti-dupe via persistent unique item IDs

Scope note: exploit mechanics are described only at the level needed to design detection (which state gets out of step), not as step-by-step methods. Public sources on dupe methods are thin and mostly forum or exploit-seller material. Code-level facts come from Bohemia's script dump (DayZ-Script-Diff, current master), Community Framework source, DayZ Expansion source, and this project's own anti-dupe mod (`src/main/mod/dzat_dupe.c`, verified on the user's server 2026-10-22).

## 1. Known dupe methods and why they work (1.2x to 1.30)

### Takeaway
Every documented dupe class comes down to two copies of authoritative state existing at once: the client/server inventory desync (hands vs inventory), or the player save (character DB) and the world save (storage) being written at different moments so that a crash, restart or relog restores an older character while the world keeps the newer copy. Bohemia shipped "mitigations" in 1.25 and 1.26.1 and a named dupe fix in 1.27 Patch 3, but dupes kept appearing; no public source lists the 1.28 to 1.30 state.

### Cited Findings
- A dupe-seller guide attributes the current-era method to "abusing a desync in how DayZ handles hand and inventory state changes", and says some community servers (Rearmed, Sunnyvale) detect it and may kick, log or silently flag players, while official servers did not at the time of writing — [zsoftware guide](https://zsoftware-guide.gitbook.io/guide/frequently-asked-questions/dayz-how-does-dupe-work) (low-quality source, self-interested; treat as anecdotal).
- Hotfix 1.25 (August 2024) listed a server crash fix and "Applied mitigations to game exploits"; players reported duping still worked on official servers, and Bohemia had not commented as of the article — [VideoGamer, 2024-08-19](https://www.videogamer.com/news/dayz-devs-have-finally-released-hotfix-1-25-but-duping-exploits-remain-rampant).
- 1.26.1 (Update 1.74) notes include "mitigation of duplication issues" — [MP1st](https://mp1st.com/title-updates-and-patches/dayz-update-1-74-released-for-version-1-26-1-and-here-are-the-changes).
- 1.27 Patch 3 (Update 1.77, April 2025) lists a fix for a duplication exploit, no details — [MP1st](https://mp1st.com/title-updates-and-patches/dayz-update-1-77-stable-1-27-patch-3-fixes-duplication-exploit).
- Older BI tracker reports describe a persistence dupe where, after a restart, the old hive (character) data is restored on relog while the new server-side item location is also kept, so the item exists in both places — [BI Feedback Tracker T102377 (search snippet)](https://feedback.bistudio.com/T102377); BI tracker also records dev acknowledgement that duping and cheating hurt server performance — same source.
- Community players note this class of dupe has existed since the Arma 2 DayZ mod — [r/dayz thread, June 2024](https://lr.eu.psf.lt/r/dayz/comments/1diq55h/even_the_developers_of_dayz_are_getting_sick_of/l95ho62/?context=3).
- Engine ordering on disconnect (from CF source comments, measured by the CF authors): `MissionServer::OnClientDisconnectedEvent` -> logout countdown -> `MissionServer::PlayerDisconnected` -> `PlayerBase::OnStoreSave` -> `ItemBase::OnStoreSave` for each item on the player (only if the character is not yet deleted); on connect, `PlayerBase::OnStoreLoad` and each item's `OnStoreLoad` run about 15 s after `OnClientPrepareEvent` — [CF_ModStorageModule.c](https://github.com/Arkensor/DayZ-CommunityFramework/blob/production/JM/CF/Scripts/4_World/CommunityFramework/ModStorage/CF_ModStorageModule.c). This is the window that save-timing dupes exploit: the character save happens at disconnect, the world save on its own schedule.
- Reanimation Z (Workshop) added "anti-duplication logic" that locks looting a body during its countdown, i.e. dupes via body/character handoff are a recognised class — [Reanimation Z listing](https://catalogue.smods.ru/?p=372352).

### Inferences
- Classes worth detecting, by root cause (inferred from the above plus engine structure; players.db holds characters, storage_1/data holds world objects):
  1. Save-timing / rollback: crash, kill or restart between the character save and the world save, so one copy is restored from each store. Containers (tents, barrels, vehicle cargo, stashes) are the usual "other half" because their contents are in the world save.
  2. Logout/relog: same mechanism triggered by a disconnect during the logout window (character saved with the item while the item was moved to the world).
  3. Client/server desync in hands/inventory transfers (the current-era method per the seller guide); the server momentarily has two inventory locations for one item.
  4. Split-stack / combine races and placing/hologram cancellations: these create new entities by script, so any copy is a new entity, not a restored one.
- Classes 1 and 2 restore saved state, so any per-item ID written into the save is cloned with the item: that is what hidden-ID schemes catch. Class 4 produces fresh entities that get fresh IDs, so ID schemes miss them; only quantity/economy accounting catches those.
- Item counts going up on one player or base without matching loot pickups (economy deltas) is a second signal independent of IDs.

### Gaps
- No primary source (Bohemia notes or tracker) describes the exact 1.28, 1.29 or 1.30 dupe methods or fixes; the tracker pages returned 403 to fetching.
- No source confirms whether the hologram/placing or split-stack races still work on 1.30.

## 2. Workshop / GitHub anti-dupe mods and their techniques

### Takeaway
There is no widely used, open-source, dedicated DayZ anti-dupe mod findable on GitHub or the Workshop; detection lives inside paid admin suites, server-specific private mods, or small features (Reanimation Z body lock). The building blocks that exist publicly are CF ModStorage (wipe-safe per-mod persisted fields, LGPL-2.1) and Expansion's ExpansionGlobalID (a 128-bit server-issued counter ID, CC BY-NC-ND 4.0). This project already has a working hidden-ID registry.

### Cited Findings
- Search of GitHub and Workshop turned up no dedicated open DayZ "anti dupe" mod; the closest Workshop hit is Reanimation Z's body-loot lock (listing says it was made with AI assistance) — [Reanimation Z](https://catalogue.smods.ru/?p=372352). DupeWatch on BuiltByBit is a Minecraft plugin, not DayZ — [BuiltByBit](https://builtbybit.com/resources/dupewatch-most-advanced-anti-dupe-plugin.74800/update/239897/).
- Community proposals on the BI tracker: per-inventory tracking algorithm (T112206) and a unique serial per weapon so duplicates show as repeated serials; the author notes script hacks are not covered — [T112206](https://feedback.bistudio.com/T112206), [T112205](https://feedback.bistudio.com/T112205).
- Reddit discussion of the "ID every item and scan" idea raised: scan cost, which copy is the original, ID size; one suggestion was to refuse creating an item whose ID already exists (primary key), another to limit checks to high-value items (nails, T2/T3 guns, armour, explosives, ammo) — [r/dayz](https://lr.eu.psf.lt/r/dayz/comments/1diq55h/even_the_developers_of_dayz_are_getting_sick_of/l95ho62/?context=3).
- ExpansionGlobalID: "Similar to persistent ID, but not necessarily tied to storage"; four ints, `{0,0,0,0}` reserved; a static `s_NextID` counter starting at `int.MIN` in each block; `Acquire()` is server-only and only after the mission has loaded (copies the counter then increments); `Set()` is only allowed before mission load and calls `UpdateNext()` so the counter is pushed past every loaded ID; saved/loaded through CF ModStorage (`#ifdef EXPANSION_MODSTORAGE`) — [ExpansionGlobalID.c](https://github.com/salutesh/DayZ-Expansion-Scripts/blob/experimental/DayZExpansion/Core/Scripts/3_Game/DayZExpansion_Core/ExpansionGlobalID.c). License header: CC BY-NC-ND 4.0 (no derivatives, study only) — same file.
- Expansion Core changelog (1.9.7) notes saving the item's global ID to the database when one is set — [Expansion changelog](https://steamcommunity.com/sharedfiles/filedetails/changelog/2291785308?p=3) (search snippet only).
- ZenModPack (Zenarchist) moved all persistence for vanilla items onto CF's persistence framework as of DayZ 1.29 so mods can be added/toggled without a wipe; removing mods mid-wipe can still corrupt inventories — [ZenModPack wiki](https://github.com/ZenarchistCode/ZenModPack/wiki/Zen's-Treehouse).
- This project's mod (`src/main/mod/dzat_dupe.c`): `modded class ItemBase` with a string `m_DZAT_Uid` (16 hex chars from four `Math.RandomInt(0,65536)` draws); assigned in `EEInit` on the server; saved with an extra `ctx.Write` in `OnStoreSave`; in `OnStoreLoad` the saved ID replaces the EEInit one if it validates as 16 hex chars; a static `map<string, array<EntityAI>>` registry reports the moment a second live entity registers the same ID, plus a 60 s `CallLater` scan that prunes nulls and re-reports; `EEDelete` unregisters; output to `$profile:DayZAdminTools/dupes.log` as `stamp|dupe|uid|class|holderA|holderB` (holder = `player:<id>:<name>` or `world:<rootType>:<x>,<z>`); 10-minute re-report throttle. Verified on the real server: 0 errors, 22,735 items tracked (project memory note, 2026-10-22).

### Inferences
- Expansion's counter design is a better ID generator than random hex: guaranteed unique per server lifetime (as long as every saved ID is loaded before the mission starts), and it needs CF ModStorage so it is wipe-safe. Random 64-bit IDs collide with negligible probability at ~10^5 items, so the practical difference is small.
- Paid admin suites (e.g. LBmaster, VPP, CFTools Cloud) may include dupe detection, but none of their methods are publicly documented in what I found.

### Gaps
- Could not search GitHub code further (API rate limit); private or Discord-only anti-dupe mods could not be checked.
- Where Expansion actually attaches GlobalID (items in general vs vehicles/keys/market) was not confirmed from source.

## 3. Unique IDs that survive restarts but are copied by a dupe; engine persistent ID

### Takeaway
A script-assigned ID written in OnStoreSave is restored with the item, so a rollback-style dupe yields two live entities with the same ID: exactly the signal wanted. The engine's `GetPersistentID` is documented only as "stays the same even after server restart"; whether a duped copy gets a new engine ID is undocumented, so it should not be relied on alone. Network ID is per session and CE ids are not exposed as unique keys, so neither is usable.

### Cited Findings
- `proto void GetPersistentID(out int b1, out int b2, out int b3, out int b4);` — "Returns blocks of bits of persistence id of this entity. This id stays the same even after server restart." — [entityai.c (DayZ-Script-Diff)](https://github.com/BohemiaInteractive/DayZ-Script-Diff/blob/master/scripts/3_game/entities/entityai.c).
- Vanilla itself uses persistent IDs as cross-restart references: EntityAI `OnStoreSave` writes the energy source's four persistent ID blocks so the link can be restored — same file.
- CF relies on the engine not reusing IDs: "A new entity won't take the ID of an old entity if it is in circulation" (comment in CF's OnStoreLoad) — [CF_ModStorageObject.c](https://github.com/Arkensor/DayZ-CommunityFramework/blob/production/JM/CF/Scripts/4_World/CommunityFramework/ModStorage/CF_ModStorageObject.c).
- Legit "new entity" paths in vanilla: `SplitItemToInventoryLocation` creates a new item with `GameInventory.LocationCreateEntity` then `MiscGameplayFunctions.TransferItemProperties(this, new_item)` and `SetResultOfSplit(true)`; `SplitItem` uses `player.CreateCopyOfItemInInventoryOrGroundEx(this, true)`; `CopyScriptPropertiesFrom` calls `TransferItemProperties` (used when items are replaced, e.g. by crafting/repacking) — [itembase.c](https://github.com/BohemiaInteractive/DayZ-Script-Diff/blob/master/scripts/4_world/entities/itembase.c). `CombineItems` / `OnCombine` merge quantity and delete one side — same file.
- Hooks: `EEInit()` "Called upon object creation"; `EEOnCECreate()` "Called when entity is being created as new by CE/Debug"; `AfterStoreLoad()` "Called when entity is being loaded from DB or Storage (after all children loaded)"; `EEItemLocationChanged(oldLoc, newLoc)` on every inventory move — [entityai.c](https://github.com/BohemiaInteractive/DayZ-Script-Diff/blob/master/scripts/3_game/entities/entityai.c).
- In this project's mod, a fresh item gets an ID in `EEInit`, then `OnStoreLoad` overwrites it with the saved one; items loaded from pre-mod saves keep their EEInit ID — `src/main/mod/dzat_dupe.c` (local).

### Inferences
- Legit duplicates: with IDs assigned in EEInit, split stacks, crafting results, `CreateCopyOf...`, admin spawns and CE spawns all get a fresh ID, because `TransferItemProperties` copies vanilla properties (quantity, health, temperature, etc.), not modded fields, unless a mod also overrides `CopyScriptPropertiesFrom`/`TransferItemProperties` to copy the ID. Never copy the ID in those paths. So false positives come mainly from mods that clone script state (e.g. some "repack"/"swap" mods using `OnStoreSave` streams to copy items) — check for those.
- Desync dupes (class 3) may produce a copy that never went through a save; if the copy is created by the engine from the client's view rather than restored, it might get a new ID, which ID registries would miss. Unverified.
- Engine persistent ID: if a rollback restores the same storage record twice (character DB copy + world copy), the two copies could carry the same engine ID, or the engine may reassign on conflict. Unknown; an inexpensive experiment is to log `GetPersistentID` alongside the script ID in `dupes.log` and compare when a dupe is found.
- What to do on detection: log both holders with positions and player IDs (done), keep the older copy (the one registered first, i.e. loaded from storage) and flag the holder of the newer one; automatic deletion risks hurting innocent buyers/looters of duped items, so most servers prefer log + admin review. Filtering to high-value classes reduces noise.

### Gaps
- No source states when (if ever) the engine assigns a new persistent ID to a duplicated entity; Bohemia does not document it.
- No source documents a CE id accessor usable as a unique key.

## 4. Adding a persisted field to ItemBase without a wipe

### Takeaway
A plain extra `ctx.Write` in `OnStoreSave` shifts the stream for every class below it and breaks loading of existing saves ("Scripted variables corrupted"), so it requires a wipe both to enable and to remove. The two wipe-safe options are CF ModStorage (one-time CF install needs a wipe; after that mods can be added and removed) or a side file keyed by the engine persistent ID, written from script and never touching the save stream.

### Cited Findings
- Engine passes a storage `version` to `OnStoreLoad`; vanilla gates new fields on it (e.g. ItemBase reads the quickbar index only `if (version >= 114)`, EntityAI construction data only `version >= 143`), and every read is checked (`if (!ctx.Read(x)) return false;`) — [itembase.c](https://github.com/BohemiaInteractive/DayZ-Script-Diff/blob/master/scripts/4_world/entities/itembase.c), [entityai.c](https://github.com/BohemiaInteractive/DayZ-Script-Diff/blob/master/scripts/3_game/entities/entityai.c). The `version` is the game's save version (Bohemia's number), so a mod cannot bump it for its own fields.
- Project experience: adding one `ctx.Write` broke loading of persistence saved without it: 21,776 "Scripted variables corrupted" warnings and garbage strings read as IDs; enabling or disabling the mod requires a storage wipe; the loader validates IDs (16 hex chars) to drop garbage — project memory note `dayz-anti-dupe-mod.md` (local, verified on the user's server).
- CF ModStorage: enable by giving the mod's `CfgMods` class a `storageVersion` > 0 (the class name cannot be renamed later or its data is lost); override `CF_OnStoreSave(CF_ModStorageMap storage)` / `CF_OnStoreLoad(...)`, get `auto ctx = storage["NameOfYourMod"];`, return true if `ctx` is null (mod did not exist on that item), gate fields on `ctx.GetVersion()`; only primitives can be written — [CF ModStorage docs](https://github.com/Arkensor/DayZ-CommunityFramework/blob/production/docs/ModStorage/index.md).
- How CF does it: CF writes its own version, then the number of mods with data, then each mod's block (prefixed so it can be skipped); blocks of mods that are not loaded are kept in `m_UnloadedMods` and written back unchanged, so removing a mod does not lose or corrupt its data — [CF_ModStorageObject.c](https://github.com/Arkensor/DayZ-CommunityFramework/blob/production/JM/CF/Scripts/4_World/CommunityFramework/ModStorage/CF_ModStorageObject.c). CF tracks which players' items already carry ModStorage in a `modstorageplayers` file so first load after installing CF does not misread old saves; the module "Does not support unloading CF from the mods. Once loaded it can't be removed" — [CF_ModStorageModule.c](https://github.com/Arkensor/DayZ-CommunityFramework/blob/production/JM/CF/Scripts/4_World/CommunityFramework/ModStorage/CF_ModStorageModule.c). CF license: LGPL-2.1 (GitHub API).
- Hosts and the CF Workshop guide say installing CF on an existing world requires a wipe / backup first — [Steam CF discussion](https://steamcommunity.com/workshop/filedetails/discussion/1582756848/1745605598717631020); contrast: CF's own `CF_ModStorageModule` code tries to handle freshly installed CF via the players file, so the wipe advice may be conservative (conflict noted).

### Inferences
- Side-file option (no CF, no wipe): keep `map<persistentId(4 ints as string), uid>` in `$profile:` (JSON or FileSerializer), look up in `AfterStoreLoad` (persistent ID is valid after load), assign and record new IDs at save time, flush on a timer and at mission finish. Pitfalls: entities that are never saved have no stable persistent ID; the file and storage can drift apart on a crash (the same rollback problem dupes exploit), so a crash can make IDs look missing rather than duplicated; file grows with item count and needs pruning of IDs not seen for N restarts. This also tests the engine persistent ID itself: two live entities with the same persistent ID would be a dupe signal without any script ID.
- For this project: the mod already uses a raw `ctx.Write` (wipe needed to toggle). Moving the field to CF ModStorage would make it toggle-safe, at the cost of a CF dependency (DRP mods are otherwise CF-free per project notes), or keep the raw write but add a sentinel/magic value before the ID so a missing field is detected more reliably than by 16-hex validation (still not safe against a removed mod, because the stream would contain an unread field).

### Gaps
- Whether `GetPersistentID` returns non-zero inside `EEInit` for a loaded item, or only after `AfterStoreLoad`, was not confirmed from sources.

## 5. What dupe evidence looks like in logs, and how owners catch dupers

### Takeaway
Vanilla logs (ADM, RPT) have no dupe event; "Scripted variables corrupted" is a persistence load error, not a dupe signal. Owners catch dupers with script-side ID registries, economy/count anomalies, or by watching for repeated disconnects during the logout window around container interactions.

### Cited Findings
- BI tracker commenters say a dupe cannot be seen in the logs and admins cannot know for certain — [T102377 (search snippet)](https://feedback.bistudio.com/T102377) (unverified user opinion).
- Server owners report performance drops when players start duping — same source.
- Some community servers detect the desync method and kick, log or silently flag — [zsoftware guide](https://zsoftware-guide.gitbook.io/guide/frequently-asked-questions/dayz-how-does-dupe-work).
- "Scripted variables corrupted" appears when the OnStoreSave/OnStoreLoad streams do not match (project test: 21,776 warnings after adding one field) — project memory note (local).
- This project's dupe log line format: `YYYY-MM-DD HH:MM:SS|dupe|<uid>|<class>|<holderA>|<holderB>` plus a once-a-minute heartbeat in `$profile:DayZAdminTools/dupes.log` — `src/main/mod/dzat_dupe.c` (local).

### Inferences
- Useful correlating signals from ADM logs: disconnects during the logout countdown or hard disconnects right after inventory actions on a container, followed by reconnect; server crash/restart times vs the last world save; the same item class appearing in large counts on one player/base.
- Heuristic thresholds (limit to high-value classes, ignore stackables that split) cut noise.

### Gaps
- No public example of a real server owner's dupe-catching write-up with log excerpts was found.

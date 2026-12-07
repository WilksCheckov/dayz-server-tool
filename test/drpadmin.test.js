'use strict';
// DRP_Admin server mod: the PBO is built from bridge.c + the hooks into @DayZAdminTools and is the only bridge form
// (an old init.c copy is stripped, the death log turns the mod on by itself), and its events.jsonl is read into the event list.
const fs = require('fs'); const path = require('path');
let running = false;
const t = require('./harness').setup({ name: 'drpadmin', stubs: { './server@drpadmin': { status: () => ({ running }) }, './server@deathlog': { status: () => ({ running: true }) } } });
const settings = t.settings(); const md = t.mission();
const da = t.mod('drpadmin'); da.init(t.emit);
const dl = t.mod('deathlog'); dl.init(t.emit);
const dir = path.join(settings.paths().serverDir, '@DayZAdminTools');
const pbo = path.join(dir, 'addons', 'drp_admin_server.pbo');
const initC = path.join(md, 'init.c');

// the bridge source becomes DRPA_Bridge in 4_World (the entity hooks there call it), with the mod version in it
const src = da.sources();
const bridgeFile = src.find(f => /drpa_bridge\.c$/.test(f.name));
const bridge = bridgeFile.text;
t.ok('bridge renamed for the mod, in the world module', /^class DRPA_Bridge\b/m.test(bridge) && !/DZAT_Bridge/.test(bridge) && /^scripts\\4_World\\/.test(bridgeFile.name));
t.ok('mod version in the bridge, no world size placeholder', /static const int VERSION = \d+;/.test(bridge) && !/__DZAT_WORLD__|WORLD/.test(bridge));
t.ok('no world sweep, no periodic gear walk: event hooks instead', !/GetObjectsAtPosition\(centre/.test(bridge) && /static void OnDeath\(PlayerBase/.test(bridge) && /static void OnDisconnect\(PlayerBase/.test(bridge) && /static bool Watching\(\)/.test(bridge));
const events = src.find(f => /drpa_events\.c$/.test(f.name)).text, mission = src.find(f => /drpa_mission\.c$/.test(f.name)).text;
t.ok('vehicles, flags and deaths reach the bridge from the hooks', /modded class CarScript[\s\S]*DRPA_Bridge\.Track\(this\)[\s\S]*modded class BoatScript[\s\S]*DRPA_Bridge\.Track\(this\)/.test(events) && /modded class TerritoryFlag[\s\S]*DRPA_Bridge\.Track\(this\)/.test(events) && /DRPA_Bridge\.OnDeath\(this\)/.test(events));
t.ok('mission hook ticks the bridge and hands it connects', /DRPA_Bridge\.Tick\(timeslice\)/.test(mission) && /DRPA_Bridge\.OnConnect\(player\)/.test(mission) && /DRPA_Bridge\.OnDisconnect\(player\)/.test(mission));
t.ok('config loads world and mission scripts', /DRP_Admin_Server\/scripts\/4_World/.test(src[0].text) && /DRP_Admin_Server\/scripts\/5_Mission/.test(src[0].text));

// a bridge an older version wrote into init.c, with the mod off: the start strips it and turns the mod on
fs.writeFileSync(initC, fs.readFileSync(initC, 'utf8').replace('class CustomMission: MissionServer\r\n{', '// >>> DayZ Admin Tools bridge v10 (managed by the tool: do not edit between the markers)\r\nclass DZAT_Bridge\r\n{\r\n}\r\n// <<< DayZ Admin Tools bridge\r\nclass CustomMission: MissionServer\r\n{\r\n\t// DZAT-HOOK-BEGIN (managed by DayZ Admin Tools)\r\n\toverride void OnUpdate(float timeslice)\r\n\t{\r\n\t\tsuper.OnUpdate(timeslice);\r\n\t\tDZAT_Bridge.Tick(timeslice); // DayZ Admin Tools hook\r\n\t}\r\n\t// DZAT-HOOK-END'));
t.ok('off: no launch folder yet', da.launchMod() === null && !fs.existsSync(pbo));
let r = dl.ensureBridge();
const initNow = fs.readFileSync(initC, 'utf8');
t.ok('start: old init.c bridge stripped, mod turned on and built', r.action === 'installed' && !/DZAT_Bridge|DayZ Admin Tools bridge/.test(initNow) && /class CustomMission: MissionServer/.test(initNow) && da.status().enabled && fs.existsSync(pbo), JSON.stringify(r) + initNow.slice(0, 200));
const st = da.status();
const buf = fs.readFileSync(pbo);
t.ok('on: PBO written with the prefix and every script', st.installed && st.upToDate && buf.includes(Buffer.from('DRP_Admin_Server\0')) && ['config.cpp', 'scripts\\4_World\\drpa_bridge.c', 'scripts\\4_World\\drpa_events.c', 'scripts\\5_Mission\\drpa_mission.c'].every(n => buf.includes(Buffer.from(n + '\0'))), JSON.stringify(st));
t.ok('on: -serverMod gets @DayZAdminTools', da.launchMod() === '@DayZAdminTools');
t.ok('on: second start is quiet', dl.ensureBridge().action === 'mod');
const bs = dl.bridgeStatus();
t.ok('death log reports the bridge via the mod, init.c clean', bs.installed && bs.upToDate && bs.via === 'mod' && bs.legacyInitC === false, JSON.stringify(bs));
t.ok('ensure keeps a current build', da.ensure().action === 'ok');
// the bridge switch off: the start leaves the mod alone
settings.save({ deathlog: { bridge: false } });
t.ok('bridge switched off: start does nothing', dl.ensureBridge().action === 'off');
settings.save({ deathlog: { bridge: true } });

// a stale build (bridge.c edited) is rebuilt
fs.writeFileSync(path.join(dir, 'drp_admin.txt'), 'old');
t.ok('stale build is rebuilt at start', da.ensure().action === 'updated' && da.status().upToDate);

// while the server runs the toggle only saves
running = true;
const off = da.setEnabled(false);
t.ok('server running: off is deferred', off.pendingRestart && fs.existsSync(pbo));
t.ok('the loaded mod still counts as the bridge until the restart', dl.bridgeStatus().via === 'mod');
running = false;
t.ok('next start removes it and the folder', da.ensure().action === 'removed' && !fs.existsSync(dir));
t.ok('off again: the death log turns the mod back on at the next start', dl.ensureBridge().action === 'installed' && da.status().enabled && fs.existsSync(pbo) && !/DZAT_Bridge/.test(fs.readFileSync(initC, 'utf8')));
t.ok('Remove on the Death log page turns the mod off', (dl.removeBridge(), !da.status().enabled && !fs.existsSync(pbo)));
t.ok('Install on the Death log page turns it on', (dl.installBridge(), dl.bridgeStatus().installed && da.status().enabled));

// events
const ev = path.join(settings.paths().profilesDir, 'DayZAdminTools', 'events.jsonl');
fs.mkdirSync(path.dirname(ev), { recursive: true });
fs.writeFileSync(ev, [
  '{"t":"2026-10-26 20:00:00","ev":"start","world":"chernarusplus","size":15360,"version":1}',
  '{"t":"2026-10-26 20:01:00","ev":"connect","who":{"id":"G1","steam":"7656","name":"Bob \\"B\\"","pos":[1,2,3]}}',
  'not json',
  '{"t":"2026-10-26 20:02:00","ev":"kill","victim":{"id":"G1","steam":"7656","name":"Bob","pos":[1,2,3]},"by":{"cls":"ZmbM_HermitSkinny_Beige","pos":[1,2,4]},"weapon":"","dist":1}',
  '{"t":"2026-10-26 20:03:00","ev":"build","by":{"id":"G2","name":"Ann"},"cls":"Fence","part":"wall_base_down"'
].join('\r\n'));
t.ok('complete lines read, partial line kept', da.ingest() === 3);
fs.appendFileSync(ev, ',"pos":[5,6,7]}\r\n');
t.ok('partial line finished later', da.ingest() === 1);
const all = da.list();
t.ok('newest first with parsed time', all.length === 4 && all[0].ev === 'build' && all[0].ts === new Date(2026, 9, 26, 20, 3, 0).getTime());
t.ok('escaped names survive', da.list({ ev: 'connect' })[0].who.name === 'Bob "B"');
t.ok('filter by kind and text', da.list({ ev: 'kill,build' }).length === 2 && da.list({ q: 'hermit' }).length === 1);
t.ok('server start recorded', da.status().lastStart && da.status().lastStart.world === 'chernarusplus');
fs.writeFileSync(ev, '{"t":"2026-10-26 21:00:00","ev":"start","world":"enoch"}\n');
t.ok('a new (smaller) file is read from the start', da.ingest() === 1 && da.status().lastStart.world === 'enoch');

// anticheat flags from the mod become suspicious activity (recent lines only)
const stamp = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${d.toTimeString().slice(0, 8)}`;
fs.appendFileSync(ev, JSON.stringify({ t: stamp(new Date()), ev: 'flag', by: { id: 'GCHEAT', steam: '76561198000000009', name: 'Eve' }, reason: 'melee reach', detail: 'hit Bob at 14 m with a fist' }) + '\n');
fs.appendFileSync(ev, JSON.stringify({ t: '2026-01-01 00:00:00', ev: 'flag', by: { id: 'GOLD', name: 'Old' }, reason: 'melee reach', detail: 'long ago' }) + '\n');
da.ingest();
const cf = t.mod('combat').forPlayer('GCHEAT');
t.ok('a mod flag is suspicious activity', cf && cf.flags.some(f => f.reason === 'melee reach') && cf.flagHistory[0].detail.includes('14 m'), JSON.stringify(cf && cf.flags));
t.ok('old flag lines are not replayed', !t.mod('combat').forPlayer('GOLD'));
// the game's weight (anticheat.json) replaces the app's default, and its score is kept
fs.appendFileSync(ev, JSON.stringify({ t: stamp(new Date()), ev: 'flag', by: { id: 'GW', steam: '76561198000000010', name: 'Wes' }, reason: 'beyond weapon range', detail: 'hit Bob at 900 m', weight: 3, score: 3 }) + '\n');
da.ingest();
const cw = t.mod('combat').forPlayer('GW');
t.ok('a mod flag carries its weight and score', cw && cw.flagScore === 3 && cw.gameScore === 3, JSON.stringify(cw && { s: cw.flagScore, g: cw.gameScore }));
// a game flag carries its id; dismissing it in game takes it out of the score, clearing takes the rest
fs.appendFileSync(ev, JSON.stringify({ t: stamp(new Date()), ev: 'flag', id: 41, check: 'move.speed', by: { id: 'GD', steam: '76561198000000011', name: 'Dee' }, reason: 'impossible movement', detail: '40 m in 1 s', weight: 3, score: 3 }) + '\n');
fs.appendFileSync(ev, JSON.stringify({ t: stamp(new Date()), ev: 'flag', id: 42, check: 'combat.los', by: { id: 'GD', steam: '76561198000000011', name: 'Dee' }, reason: 'shot through a wall', detail: 'through Land_Wall', weight: 2, score: 5 }) + '\n');
da.ingest();
let cd = t.mod('combat').forPlayer('GD');
t.ok('two game flags count', cd && cd.flagScore === 5 && cd.flagHistory[0].gameId === 42, JSON.stringify(cd && { s: cd.flagScore, h: cd.flagHistory }));
fs.appendFileSync(ev, JSON.stringify({ t: stamp(new Date()), ev: 'flag_dismiss', by: { id: 'GA', steam: '76561198000000001', name: 'Admin' }, id: 41, steam: '76561198000000011', check: 'move.speed', why: 'vehicle' }) + '\n');
da.ingest();
cd = t.mod('combat').forPlayer('GD');
t.ok('a flag dismissed in game stops counting and stays marked', cd.flagScore === 2 && cd.flagHistory.find(h => h.gameId === 41).dismissed, JSON.stringify({ s: cd.flagScore }));
fs.appendFileSync(ev, JSON.stringify({ t: stamp(new Date()), ev: 'flag_clear', by: { id: 'GA', steam: '76561198000000001', name: 'Admin' }, steam: '76561198000000011', check: '', why: 'tested' }) + '\n');
da.ingest();
cd = t.mod('combat').forPlayer('GD');
t.ok('clearing a player in game leaves no score', cd.flagScore === 0 && cd.flagHistory.every(h => h.dismissed), JSON.stringify({ s: cd.flagScore }));
t.ok('the app dismisses its own flags by time and reason', (() => { t.mod('combat').flagExternal('GE', 'Em', 'BattlEye kick', 'Script Restriction #58', 1000); const ok = t.mod('combat').dismissFlag({ key: 'GE', ts: 1000, reason: 'BattlEye kick', note: 'x' }); return ok && t.mod('combat').forPlayer('GE').flagScore === 0; })());
// the game reports its checks at start: the app's own copy of a reported check stays quiet
fs.appendFileSync(ev, JSON.stringify({ t: stamp(new Date()), ev: 'mod_start', mod: 'DRP_Admin', version: '0.3.0', protocol: 1, ac: ['move.speed', 'items.forbidden'] }) + '\n');
da.ingest();
t.ok('the game lists its checks', da.gameChecks().has('move.speed'));
t.mod('combat').flagExternal('GF', 'Fay', 'impossible movement', 'netwatch saw 500 m', Date.now());
t.mod('combat').flagExternal('GF', 'Fay', 'ping spikes', '3 spikes', Date.now());
const cf2 = t.mod('combat').forPlayer('GF');
t.ok('an app check the game runs is skipped, others are kept', cf2 && !cf2.flags.some(f => f.reason === 'impossible movement') && cf2.flags.some(f => f.reason === 'ping spikes'), JSON.stringify(cf2 && cf2.flags));
t.done();

'use strict';
// Dupe detection: ingests the engine persistent-ID check the bridge script does across online players
// (profiles/DayZAdminTools/dupes.log). Detections go to the alert channels and the suspicious flags. Also holds the
// PBO writer and the @DayZAdminTools folder helpers the DRP_Admin server PBO (drpadmin.js) uses.
const fs = require('fs');
const jsonstore = require('./jsonstore');
const path = require('path');
const crypto = require('crypto');
const { app } = require('electron');
const settings = require('./settings');

const MOD_FOLDER = '@DayZAdminTools';
let db = null, saveTimer = null, emitRef = () => {};
const file = () => path.join(app.getPath('userData'), 'anticheat.json');
function load() { if (db) return db; db = jsonstore.readOr(file(), null); db = { dupes: [], nextId: 1, log: { offset: 0, rest: '' }, ...(db || {}) }; return db; }
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { jsonstore.write(file(), load()); }, 500); }

// ---------- PBO writer (unpacked entries, "prefix" property, trailing SHA1 as the game tools write it) ----------
function writePbo(outFile, prefix, files) {
  const parts = [];
  const cstr = s => Buffer.from(s + '\0', 'latin1');
  const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
  const entry = (name, packing, orig, reserved, ts, size) => Buffer.concat([cstr(name), u32(packing), u32(orig), u32(reserved), u32(ts), u32(size)]);
  parts.push(entry('', 0x56657273, 0, 0, 0, 0), cstr('prefix'), cstr(prefix), cstr(''));
  const now = Math.floor(Date.now() / 1000);
  for (const f of files) parts.push(entry(f.name, 0, f.data.length, 0, now, f.data.length));
  parts.push(entry('', 0, 0, 0, 0, 0));
  for (const f of files) parts.push(f.data);
  const body = Buffer.concat(parts);
  const sha = crypto.createHash('sha1').update(body).digest();
  fs.writeFileSync(outFile, Buffer.concat([body, Buffer.from([0]), sha]));
}

// ---------- the shared @DayZAdminTools folder ----------
function modDir() { return path.join(settings.paths().serverDir, MOD_FOLDER); }
function writeModCpp(dir) { fs.writeFileSync(path.join(dir, 'mod.cpp'), 'name = "DayZ Admin Tools server mods";\nauthor = "DayZ Admin Tools";\n'); }
// the folder goes once no PBO is left in it; the old anti-dupe PBO (removed from the tool in v0.1.79) is taken out too
function pruneModDir() {
  const dir = modDir();
  for (const f of ['dzat_anticheat.pbo', 'dzat_items.pbo']) { try { fs.unlinkSync(path.join(dir, 'addons', f)); } catch { /* not there */ } }
  try { fs.unlinkSync(path.join(dir, 'version.txt')); } catch { /* not there */ }
  let left = [];
  try { left = fs.readdirSync(path.join(dir, 'addons')).filter(f => /\.pbo$/i.test(f)); } catch { /* no addons folder */ }
  if (!left.length) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ } }
}
function status() { const d = load(); return { dupes: d.dupes.length, bridgeEngineCheck: true }; }

// ---------- detections from the bridge (profiles/DayZAdminTools/dupes.log) ----------
function parseStamp(s) { const m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : Date.now(); }
function holder(s) {
  const p = String(s || '').split(':');
  if (p[0] === 'player') return { kind: 'player', id: p[1] || null, name: p.slice(2).join(':') || p[1] || 'player' };
  if (p[0] === 'world') return { kind: 'world', cls: p[1] || '?', pos: p[2] || '' };
  return { kind: 'unknown', name: s };
}
function describe(h) { return h.kind === 'player' ? h.name : h.kind === 'world' ? `${h.cls} at ${h.pos}` : h.name; }
function ingest() {
  const d = load(); const f = path.join(settings.paths().profilesDir, 'DayZAdminTools', 'dupes.log');
  let st; try { st = fs.statSync(f); } catch { return 0; }
  const meta = d.log;
  if (st.size < meta.offset) { meta.offset = 0; meta.rest = ''; }
  if (st.size === meta.offset) return 0;
  const fd = fs.openSync(f, 'r'); let added = 0;
  try {
    const len = Math.min(st.size - meta.offset, 4 * 1024 * 1024); const buf = Buffer.alloc(len);
    const n = fs.readSync(fd, buf, 0, len, meta.offset); meta.offset += n;
    const lines = (meta.rest + buf.toString('utf8', 0, n)).split(/\r?\n/); meta.rest = lines.pop() || '';
    for (const line of lines) {
      const f2 = line.split('|'); if (f2.length < 3) continue;
      if (f2[1] !== 'engine') continue; // 'stats' and 'dupe' lines came from the removed anti-dupe mod
      const ts = parseStamp(f2[0]);
      const rec = { id: d.nextId++, ts, source: 'engine', uid: f2[2], cls: f2[3] || '?', holders: [holder(f2[4]), holder(f2[5])] };
      d.dupes.push(rec); if (d.dupes.length > 2000) d.dupes.shift(); added++;
      const who = rec.holders.map(describe).join(' and ');
      try { require('./alerts').alert('duplicate-item', `Duplicate item: ${rec.cls}`, `Engine item ID ${rec.uid} exists twice: ${who}`); } catch { /* ignore */ }
      for (const h of rec.holders) if (h.kind === 'player' && h.id) { try { require('./combat').flagExternal(h.id, h.name, 'duplicate item', `${rec.cls} (engine ID ${rec.uid}) also held by ${describe(rec.holders.find(x => x !== h))}`, ts); } catch { /* ignore */ } }
    }
  } finally { fs.closeSync(fd); }
  if (added || meta.offset) { save(); if (added) emitRef('anticheat:changed', { added }); }
  return added;
}
function list({ since = 0, limit = 300 } = {}) { const d = load(); const out = []; for (let i = d.dupes.length - 1; i >= 0 && out.length < limit; i--) { const r = d.dupes[i]; if (since && r.ts < since) break; out.push({ ...r, who: r.holders.map(describe) }); } return out; }
function housekeeping() {
  try { ingest(); } catch { /* ignore */ }
  const f = path.join(settings.paths().profilesDir, 'DayZAdminTools', 'dupes.log');
  try { if (fs.statSync(f).size > 4 * 1024 * 1024) { fs.unlinkSync(f); load().log = { offset: 0, rest: '' }; save(); } } catch { /* none */ }
}
function init(emit) { emitRef = emit; load(); }
module.exports = { init, status, ingest, list, housekeeping, writePbo, writeModCpp, pruneModDir, MOD_FOLDER };

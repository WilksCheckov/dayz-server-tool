'use strict';
// The @DayZAdminTools server-mod folder and the PBO writer the DRP_Admin server PBO (drpadmin.js) uses.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const settings = require('./settings');

const MOD_FOLDER = '@DayZAdminTools';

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

// ---------- the @DayZAdminTools folder ----------
function modDir() { return path.join(settings.paths().serverDir, MOD_FOLDER); }
function writeModCpp(dir) { fs.writeFileSync(path.join(dir, 'mod.cpp'), 'name = "DayZ Admin Tools server mods";\nauthor = "DayZ Admin Tools";\n'); }
// the folder goes once no PBO is left in it; the anti-dupe PBO of versions before 0.1.79 is taken out too
function pruneModDir() {
  const dir = modDir();
  for (const f of ['dzat_anticheat.pbo', 'dzat_items.pbo']) { try { fs.unlinkSync(path.join(dir, 'addons', f)); } catch { /* not there */ } }
  try { fs.unlinkSync(path.join(dir, 'version.txt')); } catch { /* not there */ }
  let left = [];
  try { left = fs.readdirSync(path.join(dir, 'addons')).filter(f => /\.pbo$/i.test(f)); } catch { /* no addons folder */ }
  if (!left.length) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ } }
}
module.exports = { writePbo, writeModCpp, pruneModDir, MOD_FOLDER };

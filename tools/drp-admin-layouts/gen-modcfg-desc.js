// Generates P:\DRP_Admin\scripts\3_Game\DRPA_ModCfgDesc.c: the explanation of every setting the in-game Mod config
// window can edit, read from the // comments above the fields in each mod's own settings classes. Keys are
// "<mod>/<file>:<dotted path>" with list indexes stripped ("bandages[].cut"). Run after changing a mod's settings
// class: node tools/drp-admin-layouts/gen-modcfg-desc.js
'use strict';
const fs = require('fs');
const path = require('path');

const P = 'C:\\Users\\chris\\Documents\\DayZ Projects';
const OUT = path.join(P, 'DRP_Admin', 'scripts', '3_Game', 'DRPA_ModCfgDesc.c');

// mod -> file -> { root: the class JsonFileLoader reads the file into, sources: the scripts holding the classes }
const CONFIGS = {
  DRP_Medical: {
    'settings.json': { root: 'DRPM_Settings', sources: ['DRP_Medical/scripts/3_Game/DRPM_Settings.c'] },
    'wounds.json': { root: 'DRPM_WoundTables', sources: ['DRP_Medical/scripts/3_Game/DRPM_Wounds.c'] },
    'drugs.json': { root: 'DRPM_DrugTables', sources: ['DRP_Medical/scripts/3_Game/DRPM_Drugs.c'] },
    'conditions.json': { root: 'DRPM_ConditionTables', sources: ['DRP_Medical/scripts/3_Game/DRPM_Conditions.c'] },
    'radiation.json': { root: 'DRPM_RadiationZones', sources: ['DRP_Medical/scripts/3_Game/DRPM_Conditions.c'] },
  },
  DRP_Factions: {
    'settings.json': { root: 'DRPF_Settings', sources: ['DRP_Factions/scripts/3_Game/DRPF_Settings.c', 'DRP_Factions/scripts/3_Game/DRPF_Data.c'] },
    'loot_tiers.json': { root: 'DRPF_LootTiers', sources: ['DRP_Factions/scripts/3_Game/DRPF_Settings.c', 'DRP_Factions/scripts/3_Game/DRPF_Data.c'] },
    'reward_zones.json': { root: 'DRPF_RewardZoneStore', sources: ['DRP_Factions/scripts/3_Game/DRPF_Settings.c', 'DRP_Factions/scripts/3_Game/DRPF_Data.c'] },
    'admins.json': { root: 'DRPF_AdminStore', sources: ['DRP_Factions/scripts/3_Game/DRPF_Settings.c', 'DRP_Factions/scripts/3_Game/DRPF_Data.c'] },
  },
  DRP_DoorLocks: { 'settings.json': { root: 'DRPDL_Settings', sources: ['DRP_DoorLocks/scripts/3_Game/DRPDL_Settings.c'] } },
  DRP_Hacking: { 'settings.json': { root: 'DRPH_Settings', sources: ['DRP_Hacking/scripts/3_Game/DRPH_Settings.c'] } },
  DRP_Industry: { 'settings.json': { root: 'DRPI_Settings', sources: ['DRP_Industry/scripts/4_World/DRPI_Server.c'] } },
  DRP_Furniture: { 'settings.json': { root: 'DRPFU_Settings', sources: ['DRP_Furniture/scripts/4_World/DRPFU_Settings.c'] } },
  DRP_Sit: { 'settings.json': { root: 'DRPSIT_Settings', sources: ['DRP_Sit/scripts/3_Game/DRPSIT_Settings.c'] } },
  DRP_Admin: {
    'admins.json': { root: 'DRPA_AdminFile', sources: ['DRP_Admin/scripts/4_World/DRPA_Server.c'] },
    'forbidden_items.json': { root: 'DRPA_ForbiddenFile', sources: ['DRP_Admin/scripts/4_World/DRPA_Server.c'] },
    'anticheat.json': { root: 'DRPA_AcSettings', sources: ['DRP_Admin/scripts/4_World/DRPA_Anticheat.c'] },
  },
};

// ---- a small Enforce reader: classes, their fields, the comment lines right above each field
function parseClasses(text) {
  const classes = {};
  const re = /^\s*class\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s*(?:extends|:)\s*[A-Za-z_][A-Za-z0-9_<>]*)?\s*$/gm;
  let m;
  while ((m = re.exec(text))) {
    const name = m[1];
    const open = text.indexOf('{', m.index + m[0].length);
    if (open < 0) continue;
    // match braces
    let depth = 0, i = open;
    for (; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') { depth--; if (depth === 0) break; }
    }
    const body = text.slice(open + 1, i);
    classes[name] = parseFields(body);
  }
  return classes;
}

function parseFields(body) {
  const fields = [];
  const lines = body.split(/\r?\n/);
  let comment = [];
  let depth = 0;
  for (const raw of lines) {
    const line = raw.trim();
    // only top-level members of the class: skip method bodies
    const opens = (line.match(/{/g) || []).length, closes = (line.match(/}/g) || []).length;
    if (depth === 0) {
      if (line.startsWith('//')) { comment.push(line.replace(/^\/\/\s?/, '')); }
      else if (line === '') { comment = []; }
      else {
        const f = line.match(/^(?:protected\s+|static\s+|const\s+|ref\s+)*([A-Za-z_][A-Za-z0-9_<>, ]*?)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:=\s*[^;]*)?;\s*(\/\/\s*(.*))?$/);
        if (f) {
          const type = f[1].replace(/^ref\s+/, '').trim();
          const trailing = f[4] ? f[4].trim() : '';
          const text = [...comment, trailing].filter(Boolean).join(' ');
          fields.push({ name: f[2], type, comment: text });
          comment = [];
        } else if (!line.startsWith('//')) {
          comment = [];
        }
      }
    }
    depth += opens - closes;
    if (depth < 0) depth = 0;
  }
  return fields;
}

function elementType(type) {
  const a = type.match(/^array<\s*(?:ref\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*>$/);
  if (a) return { elem: a[1], list: true };
  return { elem: type, list: false };
}

function walk(classes, root, prefix, out, seen) {
  const fields = classes[root];
  if (!fields || seen.has(root)) return;
  seen.add(root);
  for (const f of fields) {
    const { elem, list } = elementType(f.type);
    const p = (prefix ? prefix + '.' : '') + f.name + (list ? '[]' : '');
    if (f.comment) out[p] = f.comment;
    if (classes[elem]) walk(classes, elem, p, out, new Set(seen));
  }
}

function esc(s) {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function main() {
  const entries = [];
  for (const [mod, files] of Object.entries(CONFIGS)) {
    for (const [file, cfg] of Object.entries(files)) {
      let classes = {};
      for (const src of cfg.sources) {
        const full = path.join(P, src);
        if (!fs.existsSync(full)) { console.log('missing', src); continue; }
        Object.assign(classes, parseClasses(fs.readFileSync(full, 'utf8')));
      }
      const out = {};
      walk(classes, cfg.root, '', out, new Set());
      const n = Object.keys(out).length;
      console.log(`${mod}/${file}: ${n} described (root ${cfg.root}${classes[cfg.root] ? '' : ' NOT FOUND'})`);
      for (const [p, c] of Object.entries(out)) entries.push([`${mod}/${file}:${p}`, c]);
    }
  }
  let code = `// GENERATED by tools/drp-admin-layouts/gen-modcfg-desc.js in the DayZ Admin Tool repo: do not edit by hand.
// The explanation of every setting the Mod config window can edit, taken from the comments above the fields in
// each mod's settings classes. Key: "<mod>/<file>:<dotted path>" with list indexes stripped ("bandages[].cut").

class DRPA_ModCfgDesc
{
	protected static ref map<string, string> s_Map;

	static string Get(string mod, string file, string path)
	{
		if (!s_Map)
			Build();
		string key = mod + "/" + file + ":" + Strip(path);
		string text;
		if (s_Map.Find(key, text))
			return text;
		return "";
	}

	// "bandages[2].cut" -> "bandages[].cut"
	static string Strip(string path)
	{
		string r = "";
		bool inIndex = false;
		for (int i = 0; i < path.Length(); i++)
		{
			string c = path.Get(i);
			if (c == "[")
			{
				inIndex = true;
				r = r + "[";
				continue;
			}
			if (c == "]")
			{
				inIndex = false;
				r = r + "]";
				continue;
			}
			if (!inIndex)
				r = r + c;
		}
		return r;
	}

	static void Build()
	{
		s_Map = new map<string, string>;
`;
  for (const [k, v] of entries) code += `\t\ts_Map.Insert("${esc(k)}", "${esc(v)}");\n`;
  code += `	}
}
`;
  fs.writeFileSync(OUT, code);
  console.log(`${entries.length} descriptions -> ${OUT}`);
}

main();

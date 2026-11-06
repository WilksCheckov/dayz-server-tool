// Generates the DRP Admin layouts in the DRP Factions style (helpers, palette, fonts from gen-admin-helpers.js,
// the helper half of the faction generator) but laid out like LBmaster's Admin Tools: a toolbar along the top and
// free windows (title bar to drag, pin, close, resize grip). Window and content sizes are set by script, so the
// content layouts only need sensible starting rects; every widget the script moves uses exact pixel geometry.
'use strict';
const fs = require('fs');
const path = require('path');
const H = require('./gen-admin-helpers.js');
const { panel, text, heading, label, multiText, multiEdit, button, edit, list, BAR, CARD, BTN_ACCENT, LINE, GOLD, MUTED, FIELD } = H;
// Our own value bar (the game's SliderWidget drew an empty outline): a dark track the script reads clicks and drags
// on, with a red fill sized by script; the fill ignores the mouse so the track gets every click.
const bar = (id, x, y, w, h) => ({ cls: 'PanelWidgetClass', name: id, props: `position ${x} ${y}
 size ${w} ${h}
 hexactpos 1
 vexactpos 1
 hexactsize 1
 vexactsize 1
 color ${FIELD}
 style DayZDefaultPanel`, children: [
  { cls: 'PanelWidgetClass', name: id + '_fill', props: `ignorepointer 1
 position 0 0
 size 0 ${h}
 hexactpos 1
 vexactpos 1
 hexactsize 1
 vexactsize 1
 color 0.62 0.1 0.1 1
 style DayZDefaultPanel`, children: [] }] });

const OUT = 'P:\\DRP_Admin\\gui\\layouts';
const render = (n, depth = 0) => {
  const pad = ' '.repeat(depth);
  const props = n.props.split('\n').map(l => pad + ' ' + l.trim()).join('\n');
  let out = `${pad}${n.cls} ${n.name} {\n${props}\n`;
  if (n.children && n.children.length) { out += `${pad} {\n`; for (const c of n.children) out += render(c, depth + 2); out += `${pad} }\n`; }
  return out + `${pad}}\n`;
};
// a top-left anchored root with exact geometry (the script moves and sizes it)
function rootPanel(name, w, h, color, children, priority) {
  return { cls: 'PanelWidgetClass', name, props: `position 0 0\n size ${w} ${h}\n hexactpos 1\n vexactpos 1\n hexactsize 1\n vexactsize 1\n color ${color}\n style DayZDefaultPanel\n priority ${priority}`, children };
}
const write = (file, node) => { fs.writeFileSync(path.join(OUT, file), render(node)); console.log('wrote', file); };
fs.mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------------ toolbar (the admin menu itself)
// Full-screen, transparent frame; the toolbar is a bar along the top, stretched by script to the screen width.
const TB = 40;
const toolbarButtons = [['tb_players', 'Players', 110], ['tb_info', 'Player info', 120], ['tb_spawner', 'Item spawner', 130], ['tb_teleports', 'Teleports', 110], ['tb_map', 'Map', 70], ['tb_tickets', 'Tickets', 110], ['tb_env', 'Environment', 120], ['tb_server', 'Server info', 110], ['tb_self', 'Cheats', 90], ['tb_editor', 'Editor', 90], ['tb_modcfg', 'Mod config', 110], ['tb_ac', 'Anticheat', 100]];
let tx = 170;
const tbChildren = [text('tb_title', 16, 0, 150, TB, 'DRP Admin', { bold: true, size: 18 })];
for (const [id, lbl, w] of toolbarButtons) { tbChildren.push(button(id, tx, 5, w, TB - 10, lbl, { size: 14 })); tx += w + 6; }
tbChildren.push(text('tb_mode', 0, 0, 220, TB, '', { align: 'right', color: GOLD, size: 15 }));
tbChildren.push(button('tb_modebtn', 0, 5, 130, TB - 10, 'Admin mode', { size: 14 }));
tbChildren.push(button('tb_reset', 0, 5, 130, TB - 10, 'Reset layout', { size: 14 }));
tbChildren.push(button('tb_close', 0, 5, 34, TB - 10, 'X', { color: BTN_ACCENT }));
write('drpa_toolbar.layout', {
  cls: 'FrameWidgetClass', name: 'drpa_toolbar',
  props: 'position 0 0\n size 1 1\n hexactpos 0\n vexactpos 0\n hexactsize 0\n vexactsize 0\n priority 1',
  children: [
    panel('tb_bar', 0, 0, 1920, TB, BAR, tbChildren),
    panel('tb_line', 0, TB, 1920, 2, LINE),
  ]
});

// ------------------------------------------------------------------ window chrome
const TITLE = 30;
write('drpa_window.layout', rootPanel('win', 520, 360, '0.07 0.07 0.07 0.97', [
  panel('win_titlebar', 0, 0, 520, TITLE, BAR, [
    text('win_title', 10, 0, 300, TITLE, 'Window', { bold: true, size: 15 }),
    button('win_pin', 520 - 70, 4, 30, TITLE - 8, 'P', { size: 13 }),
    button('win_close', 520 - 36, 4, 30, TITLE - 8, 'X', { color: BTN_ACCENT, size: 13 }),
  ]),
  panel('win_line', 0, TITLE, 520, 2, LINE),
  panel('win_body', 0, TITLE + 2, 520, 360 - TITLE - 2, CARD),
  panel('win_grip', 520 - 14, 360 - 14, 14, 14, '0.62 0.1 0.1 1'),
], 2)); // low layer: ItemPreviewWidget draws nothing at high priorities

// ------------------------------------------------------------------ window contents (children of win_body)
const content = (name, children) => ({ cls: 'FrameWidgetClass', name, props: 'position 0 0\n size 1 1\n hexactpos 1\n vexactpos 1\n hexactsize 0\n vexactsize 0', children });
write('drpa_players.layout', content('pl_root', [
  label('pl_l_search', 8, 6, 300, 'Search name or Steam id'),
  edit('pl_search', 8, 28, 300, 26),
  list('pl_list', 8, 62, 300, 200, 20),
  multiText('pl_sel', 320, 28, 180, 90, 'Pick a player in the list.', 13),
  button('pl_info', 320, 124, 180, 30, 'Player info', { color: BTN_ACCENT }),
  button('pl_tpto', 320, 160, 180, 30, 'Teleport to them'),
  button('pl_bring', 320, 196, 180, 30, 'Bring them to me'),
  button('pl_refresh', 320, 232, 180, 30, 'Refresh'),
  text('pl_count', 8, 270, 300, 20, '', { color: MUTED, size: 12 }),
]));
write('drpa_spawner.layout', content('sp_root', [
  list('sp_cats', 8, 8, 150, 400, 8),
  label('sp_l_search', 166, 6, 300, 'Search name or class'),
  edit('sp_search', 166, 28, 400, 26),
  list('sp_items', 166, 62, 400, 300, 20),
  text('sp_count', 166, 370, 400, 20, '', { color: MUTED, size: 12 }),
  // the item preview (an ItemPreviewWidget like the inventory's icons) filling its panel; drag it to turn the item
  panel('sp_preview_bg', 580, 8, 220, 170, '0.05 0.05 0.05 1', [
    { cls: 'ItemPreviewWidgetClass', name: 'sp_preview', props: 'position 0 0\n size 1 1\n hexactpos 1\n vexactpos 1\n hexactsize 0\n vexactsize 0', children: [] },
    text('sp_preview_none', 0, 0, 220, 170, '', { color: MUTED, size: 13, align: 'center' }),
  ]),
  multiText('sp_sel', 580, 8, 220, 64, 'Pick an item in the list.', 13),
  label('sp_l_amount', 580, 78, 90, 'Count'),
  edit('sp_amount', 676, 78, 124, 26),
  button('sp_cond', 580, 112, 220, 30, 'Condition: Pristine'),
  // liquid (a drop-down, only for liquid containers), how full (a bar), temperature (cycled like the condition)
  button('sp_liquid', 580, 148, 220, 30, 'Liquid: default', { align: 'left' }),
  text('sp_l_fill', 580, 186, 96, 22, 'Full 100%', { color: MUTED, size: 13 }),
  bar('sp_fill', 676, 186, 124, 24),
  button('sp_temp', 580, 218, 220, 30, 'Temperature: default'),
  // where to spawn, two by two
  button('sp_look', 580, 258, 107, 30, 'Where I look', { color: BTN_ACCENT, size: 13 }),
  button('sp_feet', 693, 258, 107, 30, 'At my feet', { size: 13 }),
  button('sp_self', 580, 294, 107, 30, 'My inventory', { size: 13 }),
  button('sp_target', 693, 294, 107, 30, 'Their inventory', { size: 13 }),
  button('sp_into', 580, 330, 220, 30, 'Into what I look at', { size: 13 }),
  // last, so it draws over the buttons below when open
  list('sp_liquid_list', 580, 180, 220, 300, 13),
]));
// the weapon loadout window: opens next to the Item spawner when a weapon is picked (placed by script)
write('drpa_loadout.layout', content('ld_root', [
  text('ld_head', 8, 8, 360, 24, 'Pick a weapon in the Item spawner', { bold: true, size: 15 }),
  label('ld_l_filter', 8, 38, 60, 'Filter'),
  edit('ld_filter', 72, 36, 296, 26),
  label('ld_l_att', 8, 68, 360, 'Attachments: click to put on or take off (one per slot)'),
  // lines = the rows shown at once, which sets how far a list scrolls: never more than fit at the window's smallest
  list('ld_att', 8, 88, 360, 220, 8),
  label('ld_l_mag', 8, 312, 360, 'Magazine'),
  list('ld_mag', 8, 332, 360, 80, 3),
  label('ld_l_ammo', 8, 416, 360, 'Ammo (into the magazine, or into the gun)'),
  list('ld_ammo', 8, 436, 360, 80, 3),
  // spawn this weapon with all of it (count, condition and Full % from the Item spawner)
  button('ld_look', 8, 524, 177, 30, 'Spawn where I look', { color: BTN_ACCENT, size: 13 }),
  button('ld_feet', 191, 524, 177, 30, 'Spawn at my feet', { size: 13 }),
  button('ld_self', 8, 560, 177, 30, 'Into my inventory', { size: 13 }),
  button('ld_target', 191, 560, 177, 30, 'Into their inventory', { size: 13 }),
  button('ld_into', 8, 596, 360, 30, 'Into what I look at', { size: 13 }),
  button('ld_clear', 8, 632, 360, 30, 'Clear all'),
  text('ld_status', 8, 666, 360, 20, '', { color: MUTED, size: 12 }),
]));
write('drpa_info.layout', content('in_root', [
  text('in_name', 8, 4, 400, 26, 'No player selected', { bold: true, size: 16 }),
  text('in_ids', 8, 30, 400, 20, '', { color: MUTED, size: 12 }),
  multiText('in_details', 8, 56, 300, 260, '', 14),
  // first column: one-off actions; second column: lasting effects (toggles), stats and sicknesses. Placed by script.
  button('in_tpto', 320, 56, 180, 30, 'Teleport to them'),
  button('in_bring', 320, 92, 180, 30, 'Bring them to me'),
  button('in_refresh', 320, 128, 180, 30, 'Refresh'),
  button('in_heal', 320, 164, 180, 30, 'Heal fully'),
  button('in_kill', 320, 200, 180, 30, 'Kill'),
  button('in_strip', 320, 236, 180, 30, 'Strip (drop gear)'),
  button('in_clear', 320, 272, 180, 30, 'Clear inventory'),
  edit('in_msg', 320, 316, 180, 28),
  button('in_msg_send', 320, 350, 180, 30, 'Send message'),
  button('in_kick', 320, 386, 180, 30, 'Kick (text = reason)'),
  button('in_moderate', 320, 422, 180, 30, 'Moderate...', { color: BTN_ACCENT }),
  button('in_spectate', 320, 458, 180, 30, 'Spectate'),
  button('in_copypos', 320, 494, 180, 30, 'Copy position'),
  button('in_fx_god', 510, 56, 180, 30, 'God mode'),
  button('in_fx_freeze', 510, 92, 180, 30, 'Freeze'),
  button('in_fx_invisible', 510, 128, 180, 30, 'Invisible'),
  button('in_fx_ammo', 510, 164, 180, 30, 'Unlimited ammo'),
  button('in_fx_stamina', 510, 200, 180, 30, 'Unlimited stamina'),
  button('in_fx_aiignore', 510, 236, 180, 30, 'AI ignores them'),
  // stat sliders under the details: label, slider (0..100 %, set by script), value
  ...['health', 'blood', 'shock', 'water', 'energy', 'wet'].flatMap((s, i) => [
    text(`in_sl_${s}_lbl`, 8, 330 + i * 30, 90, 26, { health: 'Health', blood: 'Blood', shock: 'Shock', water: 'Water', energy: 'Food', wet: 'Wetness' }[s], { size: 14 }),
    bar(`in_sl_${s}`, 100, 334 + i * 30, 160, 18),
    text(`in_sl_${s}_val`, 266, 330 + i * 30, 50, 26, '', { size: 14, align: 'right' }),
  ]),
  // third column: afflictions and repairs
  button('in_knockout', 700, 56, 180, 30, 'Knock out'),
  button('in_breaklegs', 700, 92, 180, 30, 'Break legs'),
  button('in_bleed', 700, 128, 180, 30, 'Make bleed'),
  button('in_stopbleed', 700, 164, 180, 30, 'Stop bleeding'),
  button('in_vomit', 700, 200, 180, 30, 'Vomit'),
  button('in_bloodyhands', 700, 236, 180, 30, 'Bloody hands'),
  button('in_dry', 700, 272, 180, 30, 'Dry off'),
  button('in_repairgear', 700, 308, 180, 30, 'Repair all gear'),
  button('in_repairhands', 700, 344, 180, 30, 'Repair item in hands'),
  button('in_sick', 510, 352, 180, 30, 'Sickness: Cholera'),
  button('in_sick_add', 510, 388, 87, 30, 'Give'),
  button('in_sick_clear', 603, 388, 87, 30, 'Cure all'),
]));

// ------------------------------------------------------------------ teleport manager
write('drpa_teleports.layout', content('tp_root', [
  label('tp_l_search', 8, 6, 300, 'Search places'),
  edit('tp_search', 8, 28, 300, 26),
  list('tp_list', 8, 62, 300, 300, 20),
  text('tp_count', 8, 370, 300, 20, '', { color: MUTED, size: 12 }),
  multiText('tp_sel', 320, 28, 200, 50, 'Pick a place in the list.', 13),
  button('tp_me', 320, 84, 200, 30, 'Teleport me', { color: BTN_ACCENT }),
  button('tp_player', 320, 120, 200, 30, 'Teleport selected player'),
  label('tp_l_name', 320, 164, 200, 'Save where I stand as'),
  edit('tp_name', 320, 186, 200, 26),
  button('tp_save_mine', 320, 220, 200, 30, 'Save for me'),
  button('tp_save_server', 320, 256, 200, 30, 'Save for every admin'),
  button('tp_delete', 320, 300, 200, 30, 'Delete selected spot'),
]));

// ------------------------------------------------------------------ map (live players and vehicles as map marks)
write('drpa_map.layout', content('mp_root', [
  { cls: 'MapWidgetClass', name: 'mp_map', props: 'visible 1\n clipchildren 1\n position 0 0\n size 600 400\n hexactpos 1\n vexactpos 1\n hexactsize 1\n vexactsize 1', children: [] },
  text('mp_info', 8, 404, 400, 28, '', { color: MUTED, size: 13 }),
  button('mp_vehicles', 420, 406, 120, 26, 'Vehicles', { size: 13 }),
  button('mp_center', 546, 406, 120, 26, 'Centre on me', { size: 13 }),
  // the layers panel on the right (placed by script)
  label('mp_l_layers', 680, 4, 200, 'Layers'),
  button('mp_range', 680, 28, 200, 28, 'Time: last 24 h', { size: 13 }),
  button('mp_deaths', 680, 62, 200, 28, 'Deaths', { size: 13 }),
  button('mp_heat', 680, 96, 200, 28, 'Heat: off', { size: 13 }),
  button('mp_vspawns', 680, 130, 200, 28, 'Vehicle spawns', { size: 13 }),
  button('mp_terr', 680, 164, 200, 28, 'Territories', { size: 13 }),
  button('mp_zones', 680, 198, 200, 28, 'Loot zones & caches', { size: 13 }),
  button('mp_tickets', 680, 232, 200, 28, 'Open tickets', { size: 13 }),
  button('mp_trail', 680, 266, 200, 28, 'Selected player\'s trail', { size: 13 }),
  label('mp_l_loot', 680, 304, 200, 'Where does an item spawn?'),
  edit('mp_loot', 680, 328, 200, 26),
  button('mp_loot_find', 680, 360, 97, 28, 'Find', { color: BTN_ACCENT, size: 13 }),
  button('mp_loot_clear', 783, 360, 97, 28, 'Clear', { size: 13 }),
  button('mp_items_find', 680, 396, 200, 28, 'Where are they now?', { size: 13 }),
  button('mp_wipe', 680, 430, 200, 28, 'Wipe it on the ground (300 m)', { size: 13 }),
  multiText('mp_layer_info', 680, 396, 200, 200, '', 12),
  // right-click a vehicle: its actions (last, so it draws over the map)
  panel('mp_vmenu', 0, 0, 190, 296, CARD, [
    text('mp_vm_title', 8, 4, 174, 24, '', { bold: true, size: 13 }),
    button('mp_vm_repair', 8, 32, 174, 28, 'Repair', { size: 13 }),
    button('mp_vm_refuel', 8, 64, 174, 28, 'Refuel', { size: 13 }),
    button('mp_vm_flip', 8, 96, 174, 28, 'Flip upright', { size: 13 }),
    button('mp_vm_tpto', 8, 128, 174, 28, 'Teleport to it', { size: 13 }),
    button('mp_vm_bring', 8, 160, 174, 28, 'Bring it here', { size: 13 }),
    button('mp_vm_god', 8, 192, 174, 28, 'Invulnerable: off', { size: 13 }),
    button('mp_vm_delete', 8, 224, 174, 28, 'Delete', { color: BTN_ACCENT, size: 13 }),
    button('mp_vm_close', 8, 260, 174, 28, 'Close', { size: 13 }),
  ]),
]));
// the canvas over the map (heat, territories, trails): its own top-level layout, since a canvas inside the window
// draws under the map; the script lays it over the map's rectangle every frame
fs.writeFileSync(path.join(OUT, 'drpa_mapcanvas.layout'), `FrameWidgetClass drpa_mapcanvas_root {
 ignorepointer 1
 clipchildren 1
 position 0 0
 size 100 100
 hexactpos 1
 vexactpos 1
 hexactsize 1
 vexactsize 1
 {
  CanvasWidgetClass mpc_canvas {
   ignorepointer 1
   position 0 0
   size 1 1
   hexactpos 1
   vexactpos 1
   hexactsize 0
   vexactsize 0
  }
 }
}`);
console.log('wrote drpa_mapcanvas.layout');

// ------------------------------------------------------------------ environment (weather and time)
const sliderRow = (id, label, y) => [
  text(`${id}_lbl`, 8, y, 90, 26, label, { size: 14 }),
  bar(id, 100, y + 4, 200, 18),
  text(`${id}_val`, 306, y, 60, 26, '', { size: 14, align: 'right' }),
];
write('drpa_env.layout', content('ev_root', [
  text('ev_now', 8, 4, 400, 24, '', { color: GOLD, size: 14 }),
  label('ev_l_weather', 8, 32, 200, 'Weather presets'),
  ...['clear', 'cloudy', 'rain', 'storm', 'fog'].map((id, i) => button(`ev_p_${id}`, 8 + i * 74, 54, 70, 28, id[0].toUpperCase() + id.slice(1), { size: 13 })),
  ...sliderRow('ev_overcast', 'Overcast', 92),
  ...sliderRow('ev_rain', 'Rain', 122),
  ...sliderRow('ev_fog', 'Fog', 152),
  ...sliderRow('ev_wind', 'Wind', 182),
  button('ev_apply', 8, 216, 360, 30, 'Apply weather', { color: BTN_ACCENT }),
  label('ev_l_time', 8, 262, 200, 'Time of day'),
  ...['dawn', 'noon', 'dusk', 'night'].map((id, i) => button(`ev_t_${id}`, 8 + i * 92, 284, 88, 28, id[0].toUpperCase() + id.slice(1), { size: 13 })),
  ...sliderRow('ev_hour', 'Hour', 322),
  ...sliderRow('ev_minute', 'Minute', 352),
  button('ev_settime', 8, 386, 360, 30, 'Set time', { color: BTN_ACCENT }),
]));

// ------------------------------------------------------------------ mod config (server-side JSON files of our mods)
write('drpa_modcfg.layout', content('mc_root', [
  label('mc_l_mods', 8, 6, 200, 'Mods'),
  list('mc_mods', 8, 28, 200, 120, 20),
  label('mc_l_files', 8, 156, 200, 'Files'),
  list('mc_files', 8, 178, 200, 120, 20),
  multiText('mc_status', 8, 306, 200, 120, '', 12),
  label('mc_l_keys', 220, 6, 500, 'Settings: pick one to edit it'),
  edit('mc_filter', 220, 28, 500, 26),
  list('mc_keys', 220, 62, 500, 400, 24),
  text('mc_path', 730, 28, 230, 22, '', { color: GOLD, size: 13 }),
  text('mc_kind', 730, 52, 230, 20, '', { color: MUTED, size: 12 }),
  edit('mc_value', 730, 76, 230, 26),
  button('mc_set', 730, 108, 230, 30, 'Set value', { color: BTN_ACCENT }),
  button('mc_save', 730, 160, 230, 30, 'Save to server'),
  button('mc_apply', 730, 196, 230, 30, 'Save and reload mod', { color: BTN_ACCENT }),
  button('mc_revert', 730, 232, 230, 30, 'Revert (re-read file)'),
  button('mc_refresh', 730, 276, 230, 30, 'Refresh list'),
  multiText('mc_desc', 730, 314, 230, 150, '', 12),
  multiText('mc_help', 730, 470, 230, 100, 'Pick a mod and a file, then a setting in the list. Type the new value and press Set value; Save writes the file on the server (the old one is kept as .bak). Save and reload also makes the mod re-read its files at once.', 12),
]));

// ------------------------------------------------------------------ server info
write('drpa_server.layout', content('si_root', [
  multiText('si_text', 8, 8, 300, 220, 'Waiting for the server...', 15),
  button('si_refresh', 8, 236, 140, 30, 'Refresh'),
]));

// ------------------------------------------------------------------ staff: Tickets window
write('drpa_tickets.layout', content('tk_root', [
  button('tk_filter', 8, 8, 200, 28, 'Show: Open', { size: 13 }),
  button('tk_refresh', 214, 8, 96, 28, 'Refresh', { size: 13 }),
  list('tk_list', 8, 42, 302, 300, 20),
  multiText('tk_head', 320, 8, 400, 120, 'Pick a ticket in the list.', 13),
  multiText('tk_conv', 320, 132, 400, 200, '', 13),
  multiText('tk_ctx', 320, 336, 400, 60, '', 12),
  edit('tk_text', 320, 400, 284, 26),
  button('tk_send', 610, 400, 110, 28, 'Send reply', { color: BTN_ACCENT, size: 13 }),
  button('tk_reply', 730, 8, 180, 30, 'Reply to player', { color: BTN_ACCENT }),
  button('tk_note', 730, 44, 180, 30, 'Internal note'),
  button('tk_claim', 730, 80, 180, 30, 'Claim'),
  button('tk_close', 730, 116, 180, 30, 'Close ticket'),
  button('tk_select', 730, 160, 180, 30, 'Select player'),
  button('tk_tp', 730, 196, 180, 30, 'TP to report spot'),
  button('tk_tpdeath', 730, 232, 180, 30, 'TP to death spot'),
  button('tk_map', 730, 268, 180, 30, 'Show on map'),
  button('tk_refund', 730, 312, 180, 30, 'Refund the death'),
  button('tk_death', 730, 356, 180, 30, 'Death details'),
  button('tk_context', 730, 392, 180, 30, 'Context & admin log'),
]));

// ------------------------------------------------------------------ staff: Anticheat window
write('drpa_anticheat.layout', content('ac_root', [
  button('ac_filter', 8, 8, 200, 28, 'Show: everyone', { size: 13 }),
  button('ac_refresh', 214, 8, 96, 28, 'Refresh', { size: 13 }),
  list('ac_players', 8, 42, 302, 150, 6),
  list('ac_list', 8, 198, 302, 300, 14),
  multiText('ac_detail', 318, 8, 420, 330, 'Pick a flag in the list.', 13),
  label('ac_reason_l', 318, 344, 420, 'Reason (needed to dismiss, clear or exempt)'),
  edit('ac_reason', 318, 370, 420, 28),
  button('ac_dismiss', 750, 8, 190, 30, 'Dismiss flag (false)', { color: BTN_ACCENT }),
  button('ac_clearcheck', 750, 52, 190, 30, 'Clear this check'),
  button('ac_clearall', 750, 88, 190, 30, 'Clear all their flags'),
  button('ac_exempt', 750, 132, 190, 30, 'Exempt 1 h (this check)'),
  button('ac_exemptall', 750, 168, 190, 30, 'Exempt 1 h (everything)'),
  button('ac_tp', 750, 212, 190, 30, 'TP to the flag spot'),
  button('ac_bait', 750, 264, 190, 30, 'Place bait zones'),
  button('ac_baitkind', 750, 300, 190, 30, 'Zone kind: decoy'),
  button('ac_baitr', 750, 336, 190, 30, 'Zone radius: 100 m'),
  button('ac_tpbait', 750, 372, 190, 30, 'TP to selected bait'),
  label('ac_zones_l', 318, 240, 420, 'Bait zones (pick one to teleport to its stash or decoy)'),
  list('ac_zones', 318, 264, 420, 74, 4),
]));

// ------------------------------------------------------------------ staff: Death and Ticket context (open from a ticket)
write('drpa_death.layout', content('dt_root', [
  multiText('dt_text', 8, 8, 340, 330, '', 13),
  label('dt_l_gear', 356, 4, 260, 'Gear at death'),
  list('dt_gear', 356, 28, 260, 310, 14),
  button('dt_tp', 8, 346, 196, 30, 'TP to death spot', { color: BTN_ACCENT }),
  button('dt_refund', 212, 346, 196, 30, 'Refund the death'),
  button('dt_map', 416, 346, 196, 30, 'Show on map'),
]));
// ------------------------------------------------------------------ staff: Editor mode (full screen, placed by script)
// The world shows through the middle; a canvas under the panels draws selection boxes, handles and the box-select
// rectangle. Low priority like the windows, so the object preview (ItemPreviewWidget) renders.
const EMW = 1920, EMH = 1080, EML = 340, EMR = 330, EMT = 40, EMB = 30;
const fieldRow = (id, lbl, x, y) => [text(`${id}_lbl`, x, y, 44, 26, lbl, { color: MUTED, size: 13 }), edit(id, x + 46, y, 100, 26)];
write('drpa_editmode.layout', {
  cls: 'FrameWidgetClass', name: 'em_root',
  props: 'position 0 0\n size 1 1\n hexactpos 0\n vexactpos 0\n hexactsize 0\n vexactsize 0\n priority 2',
  children: [
    { cls: 'CanvasWidgetClass', name: 'em_canvas', props: 'ignorepointer 1\n position 0 0\n size 1 1\n hexactpos 0\n vexactpos 0\n hexactsize 0\n vexactsize 0', children: [] },
    panel('em_top', 0, 0, EMW, EMT, BAR, [
      text('em_title', 12, 0, 520, EMT, 'DRP Editor', { bold: true, size: 16 }),
      button('em_undo', 540, 5, 80, 30, 'Undo', { size: 13 }),
      button('em_redo', 626, 5, 80, 30, 'Redo', { size: 13 }),
      button('em_snap', 720, 5, 130, 30, 'Grid: off', { size: 13 }),
      button('em_angle', 856, 5, 130, 30, 'Angle: 15', { size: 13 }),
      button('em_ground', 992, 5, 170, 30, 'Follow ground: on', { size: 13 }),
      button('em_loot', 1168, 5, 150, 30, 'Loot spots: off', { size: 13 }),
      button('em_help', 1324, 5, 100, 30, 'Help (H)', { size: 13 }),
      button('em_exit', 1430, 5, 120, 30, 'Exit (Esc)', { color: BTN_ACCENT, size: 13 }),
    ]),
    panel('em_topline', 0, EMT, EMW, 2, LINE),
    panel('em_left', 0, EMT + 2, EML, EMH - EMT - EMB - 2, CARD, [
      heading('em_l_browser', 10, 6, 300, 'Objects'),
      edit('em_search', 10, 34, EML - 20, 26),
      label('em_l_cats', 10, 64, 300, 'Category'),
      list('em_cats', 10, 86, EML - 20, 200, 12),
      list('em_items', 10, 292, EML - 20, 300, 16),
      text('em_count', 10, 596, EML - 20, 20, '', { color: MUTED, size: 12 }),
      panel('em_preview_bg', 10, 620, EML - 20, 220, '0.05 0.05 0.05 1', [
        { cls: 'ItemPreviewWidgetClass', name: 'em_preview', props: 'position 0 0\n size 1 1\n hexactpos 1\n vexactpos 1\n hexactsize 0\n vexactsize 0', children: [] },
        text('em_preview_none', 0, 0, EML - 20, 220, '', { color: MUTED, size: 13, align: 'center' }),
      ]),
      multiText('em_info', 10, 846, EML - 20, 60, '', 12),
    ]),
    panel('em_right', EMW - EMR, EMT + 2, EMR, EMH - EMT - EMB - 2, CARD, [
      heading('em_l_sets', 10, 6, 300, 'Sets'),
      list('em_sets', 10, 34, EMR - 20, 130, 12),
      edit('em_newname', 10, 170, EMR - 20, 26),
      button('em_new', 10, 200, 152, 28, 'New set', { size: 13 }),
      button('em_toggle', 168, 200, 152, 28, 'Switch on', { size: 13 }),
      button('em_export', 10, 232, 100, 28, 'Export', { size: 13 }),
      button('em_import', 115, 232, 100, 28, 'Import', { size: 13 }),
      button('em_delset', 220, 232, 100, 28, 'Delete set', { size: 13 }),
      heading('em_l_objs', 10, 268, 300, 'Placed objects'),
      list('em_objs', 10, 296, EMR - 20, 260, 16),
      heading('em_l_sel', 10, 564, 300, 'Selection'),
      multiText('em_sel', 10, 590, EMR - 20, 40, '', 12),
      ...fieldRow('em_fx', 'X', 10, 634), ...fieldRow('em_fyaw', 'Yaw', 166, 634),
      ...fieldRow('em_fy', 'Height', 10, 664), ...fieldRow('em_fpitch', 'Pitch', 166, 664),
      ...fieldRow('em_fz', 'Z', 10, 694), ...fieldRow('em_froll', 'Roll', 166, 694),
      button('em_apply', 10, 726, EMR - 20, 28, 'Apply numbers', { size: 13 }),
      button('em_toground', 10, 758, 100, 28, 'Ground', { size: 13 }),
      button('em_dup', 115, 758, 100, 28, 'Duplicate', { size: 13 }),
      button('em_del', 220, 758, 100, 28, 'Delete', { color: BTN_ACCENT, size: 13 }),
    ]),
    panel('em_bottom', 0, EMH - EMB, EMW, EMB, BAR, [
      text('em_status', 12, 0, 900, EMB, '', { size: 13 }),
      text('em_hint', 920, 0, 990, EMB, '', { color: MUTED, size: 13, align: 'right' }),
    ]),
    panel('em_tip', 0, 0, 260, 24, '0 0 0 0.75', [text('em_tip_text', 6, 0, 250, 24, '', { size: 13 })]),
    panel('em_importbox', 660, 240, 600, 470, '0.07 0.07 0.07 0.97', [
      heading('em_import_title', 16, 10, 560, 'Import a file as a new set'),
      multiText('em_import_note', 16, 40, 568, 64, 'Put files in the server profile folder DRP_Admin/editor/import: a JSON .dze from the DayZ Editor, an Expansion .map (keeps removed map objects) or the game object spawner JSON.', 13),
      list('em_imports', 16, 110, 568, 300, 16),
      button('em_import_go', 16, 420, 280, 34, 'Import the picked file', { color: BTN_ACCENT, size: 14 }),
      button('em_import_cancel', 304, 420, 280, 34, 'Cancel', { size: 14 }),
    ]),
    panel('em_helpbox', 500, 120, 920, 760, '0.07 0.07 0.07 0.96', [
      heading('em_help_title', 16, 10, 600, 'Editor keys and mouse'),
      multiText('em_helptext', 16, 44, 888, 700, '', 14),
    ]),
  ],
});

// ------------------------------------------------------------------ staff: ESP (overlay root, one label; its controls are in Cheats)
// the overlay: full screen, under the admin windows, never takes the mouse; the canvas draws the facing lines
fs.writeFileSync(path.join(OUT, 'drpa_esp.layout'), `FrameWidgetClass drpa_esp_root {
 ignorepointer 1
 position 0 0
 size 1 1
 hexactpos 0
 vexactpos 0
 hexactsize 0
 vexactsize 0
 priority 1
 {
  CanvasWidgetClass es_canvas {
   ignorepointer 1
   position 0 0
   size 1 1
   hexactpos 0
   vexactpos 0
   hexactsize 0
   vexactsize 0
  }
 }
}`);
fs.writeFileSync(path.join(OUT, 'drpa_esp_label.layout'), `TextWidgetClass drpa_esp_label {
 ignorepointer 1
 position 0 0
 size 200 20
 hexactpos 1
 vexactpos 1
 hexactsize 1
 vexactsize 1
 text ""
 font "${'gui/fonts/sdf_MetronBook24'}"
 "exact text" 1
 "exact text size" 13
 "text halign" center
 "text valign" center
}`);
console.log('wrote drpa_esp.layout, drpa_esp_label.layout');

// ------------------------------------------------------------------ staff: Moderate (bans, lists, watchlist)
write('drpa_moderate.layout', content('mo_root', [
  multiText('mo_head', 8, 6, 440, 54, '', 13),
  label('mo_l_reason', 8, 64, 440, 'Reason (the player sees a ban reason)'),
  edit('mo_reason', 8, 86, 440, 26),
  label('mo_l_note', 8, 118, 440, 'Private note (staff only)'),
  edit('mo_note', 8, 140, 440, 26),
  button('mo_days', 8, 178, 216, 30, 'Ban: permanent', { size: 13 }),
  button('mo_ban', 232, 178, 216, 30, 'Ban', { color: BTN_ACCENT, size: 13 }),
  button('mo_conf', 8, 214, 216, 30, 'Confidence: Medium', { size: 13 }),
  button('mo_watch', 232, 214, 216, 30, 'Add to watchlist', { size: 13 }),
  button('mo_unwatch', 232, 250, 216, 30, 'Stop watching', { size: 13 }),
  button('mo_wl_add', 8, 292, 216, 30, 'Whitelist: add', { size: 13 }),
  button('mo_wl_del', 232, 292, 216, 30, 'Whitelist: remove', { size: 13 }),
  button('mo_pq_add', 8, 328, 216, 30, 'Priority queue: add', { size: 13 }),
  button('mo_pq_del', 232, 328, 216, 30, 'Priority queue: remove', { size: 13 }),
]));
write('drpa_ticketctx.layout', content('ct_root', [
  multiText('ct_text', 8, 8, 700, 150, '', 13),
  label('ct_l_adm', 8, 162, 700, 'Server admin log, two minutes either side of the ticket'),
  list('ct_adm', 8, 186, 700, 230, 12),
]));

// ------------------------------------------------------------------ players: Help & tickets (a menu of its own)
{
  const HW = 1000, HH = 640, HEAD = 48, LX = 16, LW = 300, RX = 332, RW = HW - RX - 16;
  // a drop-down: a button showing the choice and a list (hidden) laid over what is below it
  const dropdown = (id, x, y, w, rows) => [
    button(id, x, y, w, 30, '', { align: 'left', size: 14 }),
    list(`${id}_list`, x, y + 32, w, rows * 22 + 6, rows),
  ];
  const form = panel('hp_form', RX, HEAD + 16, RW, HH - HEAD - 32, '0 0 0 0', [
    heading('hp_f_title', 0, 0, RW, 'New ticket'),
    label('hp_l_name', 0, 34, 300, 'Ticket name'),
    edit('hp_title', 0, 56, RW, 28),
    label('hp_l_type', 0, 94, 300, 'Ticket type'),
    label('hp_l_urg', 330, 94, 300, 'Urgency'),
    label('hp_l_desc', 0, 168, 300, 'Description'),
    multiEdit('hp_desc', 0, 190, RW, 250),
    button('hp_send', 0, 452, 200, 34, 'Send ticket', { color: BTN_ACCENT }),
    multiText('hp_hint', 212, 450, RW - 212, 60, 'Your in-game name, Steam id and position are added for the staff automatically. You will be told in game when they answer.', 12),
    // the drop-downs last, so their open lists cover the fields below them
    ...dropdown('hp_type', 0, 116, 310, 6),
    ...dropdown('hp_urg', 330, 116, 200, 4),
  ]);
  const view = panel('hp_view', RX, HEAD + 16, RW, HH - HEAD - 32, '0 0 0 0', [
    heading('hp_v_title', 0, 0, RW, ''),
    text('hp_v_meta', 0, 28, RW, 22, '', { color: MUTED, size: 13 }),
    multiText('hp_v_conv', 0, 56, RW, 380, '', 14),
    label('hp_l_reply', 0, 444, 300, 'Your reply'),
    edit('hp_reply', 0, 466, RW - 170, 28),
    button('hp_reply_send', RW - 160, 464, 160, 32, 'Send reply', { color: BTN_ACCENT }),
  ]);
  fs.writeFileSync(path.join(OUT, 'drpa_help.layout'), H.root('drpa_help', HW, HH, [
    panel('hp_bar', 0, 0, HW, HEAD, BAR, [
      text('hp_head', 20, 0, 600, HEAD, 'Help & tickets', { bold: true, size: 20 }),
      button('hp_closebtn', HW - 60, 8, 40, 32, 'X', { color: BTN_ACCENT }),
    ]),
    panel('hp_line', 0, HEAD, HW, 2, LINE),
    heading('hp_l_mine', LX, HEAD + 16, LW, 'My tickets'),
    list('hp_list', LX, HEAD + 48, LW, HH - HEAD - 120, 18),
    button('hp_new', LX, HH - 58, LW, 34, 'New ticket', { color: BTN_ACCENT }),
    form, view,
  ], H.BG, 1));
}

// ------------------------------------------------------------------ self (the admin's own toggles)
write('drpa_self.layout', content('sf_root', [
  button('sf_fx_god', 8, 8, 260, 30, 'God mode'),
  button('sf_fx_invisible', 8, 44, 260, 30, 'Invisible'),
  button('sf_fx_ammo', 8, 80, 260, 30, 'Unlimited ammo'),
  button('sf_fx_stamina', 8, 116, 260, 30, 'Unlimited stamina'),
  button('sf_fx_aiignore', 8, 152, 260, 30, 'AI ignores me'),
  button('sf_nv', 8, 188, 260, 30, 'Daytime (only for me)'),
  button('sf_heal', 8, 232, 260, 30, 'Heal me', { color: BTN_ACCENT }),
  button('sf_delete', 8, 268, 260, 30, 'Delete tool (Del)'),
  button('sf_freecam', 8, 304, 260, 30, 'Freecam (Ins)'),
  button('sf_body', 8, 340, 260, 30, 'Leave freecam: my body here', { color: BTN_ACCENT }),
  button('sf_copypos', 8, 380, 127, 30, 'Copy my position', { size: 13 }),
  button('sf_dupe', 141, 380, 127, 30, 'Duplicate in hands', { size: 13 }),
  // ESP (was its own window)
  text('es_head', 8, 418, 260, 22, 'ESP', { size: 14 }),
  button('es_on', 8, 442, 260, 30, 'ESP on / off', { color: BTN_ACCENT }),
  button('es_players', 8, 478, 127, 30, 'Players', { size: 13 }),
  button('es_vehicles', 141, 478, 127, 30, 'Vehicles', { size: 13 }),
  button('es_creatures', 8, 514, 127, 30, 'Infected & animals', { size: 13 }),
  button('es_base', 141, 514, 127, 30, 'Base parts & tents', { size: 13 }),
  button('es_items', 8, 550, 127, 30, 'Loose items', { size: 13 }),
  button('es_facing', 141, 550, 127, 30, 'Facing lines', { size: 13 }),
  button('es_skeleton', 8, 586, 260, 30, 'Skeleton', { size: 13 }),
  text('es_range_lbl', 8, 624, 110, 24, 'Range', { size: 13 }),
  bar('es_range', 122, 628, 146, 18),
  multiText('sf_active', 8, 658, 260, 60, '', 13),
]));

// ------------------------------------------------------------------ admin notices: one box, bottom right, never takes the mouse
// (the game's notification list leaves entries stuck when they come fast; DRPA_Notice fills this box instead)
fs.writeFileSync(path.join(OUT, 'drpa_notice.layout'), render({
  cls: 'FrameWidgetClass', name: 'drpa_notice',
  props: 'ignorepointer 1\n position 0 0\n size 1 1\n hexactpos 0\n vexactpos 0\n hexactsize 0\n vexactsize 0\n priority 999',
  children: [{
    cls: 'PanelWidgetClass', name: 'nt_panel',
    props: `ignorepointer 1\n position 24 160\n size 440 40\n halign right_ref\n valign bottom_ref\n hexactpos 1\n vexactpos 1\n hexactsize 1\n vexactsize 1\n color 0.07 0.07 0.07 0.92\n style DayZDefaultPanel`,
    children: [
      { cls: 'PanelWidgetClass', name: 'nt_line', props: `ignorepointer 1\n position 0 0\n size 4 1\n hexactpos 1\n vexactpos 1\n hexactsize 1\n vexactsize 0\n color ${LINE}\n style DayZDefaultPanel` },
      // rich text, so the script can read how tall the wrapped lines are
      Object.assign(multiText('nt_text', 14, 8, 416, 24, '', 14), { cls: 'RichTextWidgetClass' }),
    ],
  }],
}));
console.log('wrote drpa_notice.layout');

// ------------------------------------------------------------------ delete tool: the confirmation (a menu of its own)
{
  const CW = 520, CH = 230, HEAD = 44;
  fs.writeFileSync(path.join(OUT, 'drpa_confirm.layout'), H.root('drpa_confirm', CW, CH, [
    panel('cf_bar', 0, 0, CW, HEAD, BAR, [
      text('cf_head', 16, 0, CW - 32, HEAD, 'Delete tool', { bold: true, size: 18 }),
    ]),
    panel('cf_line', 0, HEAD, CW, 2, LINE),
    multiText('cf_text', 16, HEAD + 14, CW - 32, CH - HEAD - 70, '', 14),
    button('cf_yes', 16, CH - 46, 150, 32, 'Delete', { color: BTN_ACCENT }),
    button('cf_lock', 176, CH - 46, 180, 32, 'Remove the lock only'),
    button('cf_no', CW - 136, CH - 46, 120, 32, 'Cancel'),
  ], H.BG, 995));
  console.log('wrote drpa_confirm.layout');
}

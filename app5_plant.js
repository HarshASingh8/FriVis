
/* =====================================================================
   FriVis app: Plant tab. A map of the utilities and process of any factory.
   ===================================================================== */
var VCOL = { ok: 'var(--ok)', check: 'var(--warn)', poor: 'var(--bad)', nodata: 'var(--none)', na: 'var(--line)' };
var LOAD_TYPES = { compressor: 1, chiller: 1, pump: 1, fan: 1, motor: 1, lighting: 1, hvac: 1, machine: 1, oven: 1, other_elec: 1, furnace_ind: 1, ctower: 1, servo: 0 };
function nodeById(id) { return state.net ? NET.node(state.net, id) : null; }
function uniqName(type) {
  var base = NET.TYPES[type].label, names = state.net.nodes.map(function (n) { return n.name; });
  if (names.indexOf(base) < 0) return base; var i = 2; while (names.indexOf(base + ' ' + i) >= 0) i++; return base + ' ' + i;
}
function guessKind(from, to) {
  if (!from || !to) return 'power';
  var fc = NET.TYPES[from.type].cat, tc = NET.TYPES[to.type].cat;
  if (from.type === 'mat_in' || to.type === 'mat_out' || (fc === 'process' && tc === 'process')) return 'material';
  if (from.type === 'compressor') return 'air';
  if (from.type === 'ctower' || from.type === 'chiller' || (from.type === 'pump' && from.p.ptype === 'cw')) return 'cooling';
  if (from.type === 'boiler') return 'heat';
  return 'power';
}
function addEquipment(type) {
  if (!state.net) state.net = NET.newNet();
  var n = NET.addNode(state.net, type, uniqName(type)); if (!n) return;
  var panel = state.net.nodes.filter(function (x) { return x.type === 'panel' && x.id !== n.id; })[0], msg = '';
  if (panel) {
    if (type === 'dg' || type === 'solar') { NET.connect(state.net, n.id, panel.id, 'power'); msg = ' Connected to ' + panel.name + '.'; }
    else if (LOAD_TYPES[type]) { NET.connect(state.net, panel.id, n.id, 'power'); msg = ' Connected to ' + panel.name + '.'; }
  }
  state.pm.sel = n.id; state.pm.add = false; save(); render(); toast('Added ' + n.name + '.' + msg);
  setTimeout(function () { var d = document.querySelector('.drawer'); if (d && d.scrollIntoView && window.innerWidth < 1000) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
}
function plantTemplates(replace) {
  var a = state.a || {}, sug = NET.templatesFor(a.i_sector, a.i_sub);
  var list = NET.TEMPLATES.map(function (t, i) { return { t: t, i: i, s: sug.indexOf(t.id) }; });
  list.sort(function (x, y) { if (x.t.id === 'blank') return 1; if (y.t.id === 'blank') return -1; var sx = x.s < 0 ? 99 : x.s, sy = y.s < 0 ? 99 : y.s; return sx - sy || x.i - y.i; });
  return '<div class="tpl">' + list.map(function (o) { var t = o.t; return '<button type="button" data-act="tpl" data-v="' + t.id + '"' + (o.s >= 0 ? ' class="sug"' : '') + '><b>' + esc(t.name) + '</b>' + (o.s >= 0 ? '<span class="sugtag">Suggested for ' + esc(a.i_sub || 'your industry') + '</span>' : '') + '<span>' + esc(t.desc) + '</span>' + (t.nodes.length ? '<span class="refn">' + t.nodes.length + ' items to start from</span>' : '') + '</button>'; }).join('') + '</div><p class="small muted" style="margin-top:10px">None of these has a number in it. They only give you the shape of a plant, with the right kinds of equipment already joined up.</p>';
}
function plantEmptyHtml() {
  return '<div class="ltitle">Your plant</div><p class="sub">Every factory is wired differently. Pick the nearest starting point, then add, remove and connect anything so the map matches your plant. FriVis does not make up equipment data: you give the rating, the running hours and, where you have it, the measured power. If you have no bills yet, the map also gives a first estimate of the electricity you buy, clearly marked as an estimate.</p>'
    + '<div class="sect"><h3>Choose a starting point</h3>' + plantTemplates() + '</div>'
    + '<div class="panel" style="margin-top:16px"><h3>What the map does</h3><ul class="plain small"><li>Judges each utility against reference bands and your own measured values, and says plainly when it lacks the data.</li><li>Follows the energy from the supply through transformers and panels to every machine and process step, and compares the total with your bills.</li><li>Lists saving measures for each item, with the rule behind every number, so you can check it on site.</li></ul></div>';
}
function plantSummaryHtml(d) {
  var an = d.an, b = an.balance, t = an.totals, c = an.counts, h = '<div class="tiles">';
  h += '<div class="tile"><div class="tl">Electricity on the map</div><div class="tv">' + ((t.elecKwh + (t.lossKwh || 0)) > 0 ? energy(t.elecKwh + (t.lossKwh || 0)) : 'Not yet') + '</div><div class="ts">' + ((t.elecKwh + (t.lossKwh || 0)) <= 0 ? 'Select an item and enter its rating and running hours. FriVis never fills in a number for you' : t.lossKwh > 0 ? 'Equipment plus ' + energy(t.lossKwh) + ' lost in transformers and stabilisers' : 'Sum of every item') + (t.onsiteGen ? '. ' + energy(t.onsiteGen) + ' made on site' : '') + '</div></div>';
  if (b) h += '<div class="tile"><div class="tl">Against your bills</div><div class="tv">' + (b.gapPct >= 0 ? '+' : '') + fmt(b.gapPct, 1) + '<small>%</small></div><div class="ts">' + (b.verdict === 'ok' ? 'Close match: ' : b.verdict === 'check' ? 'Worth a look: ' : 'Large gap: ') + energy(b.modelled) + ' on the map, ' + energy(b.supplied) + ' supplied</div></div>';
  else h += '<div class="tile"><div class="tl">Against your bills</div><div class="tv">Not compared</div><div class="ts">Add your bills so the map can be checked against them</div></div>';
  h += '<div class="tile"><div class="tl">Measured share</div><div class="tv">' + (t.measuredShare == null ? 'None' : fmt(t.measuredShare, 0) + '<small>%</small>') + '</div><div class="ts">The rest is estimated from ratings, load and hours</div></div>';
  h += '<div class="tile"><div class="tl">Verdicts</div><div class="tv" style="font-size:20px"><span class="vd ok">' + c.ok + '</span> <span class="vd check">' + c.check + '</span> <span class="vd poor">' + c.poor + '</span> <span class="vd nodata">' + c.nodata + '</span></div><div class="ts">Working well, needs a look, under-performing, not enough data</div></div></div>';
  var warn = [];
  if (an.orphan && an.orphan.length) warn.push('Not connected to anything: ' + an.orphan.map(function (x) { return typeof x === 'string' ? (nodeById(x) ? nodeById(x).name : x) : x.name; }).join(', ') + '.');
  if (an.unfed && an.unfed.length) warn.push('No supply reaches: ' + an.unfed.map(function (x) { return typeof x === 'string' ? (nodeById(x) ? nodeById(x).name : x) : x.name; }).join(', ') + '. Connect them to a panel or supply so their energy is counted.');
  warn.forEach(function (w) { h += '<div class="msg" style="margin-top:10px" role="status">' + esc(w) + '</div>'; });
  return h;
}
function nodeBox(n, P, sel, tot) {
  var p = P[n.id]; if (!p) return '';
  var col = VCOL[n.verdict] || VCOL.nodata, nm = n.name.length > 23 ? n.name.slice(0, 22) + '…' : n.name;
  var sub = n.label; if (n.kwh != null && n.kwh > 0) sub = (n.label.length > 16 ? n.label.slice(0, 15) + '…' : n.label) + ' · ' + energy(n.kwh); else if (n.cat === 'process' && n.p && n.p.output) sub = fmt(n.p.output, 0) + ' ' + (n.p.output_unit || ''); if (sub.length > 30) sub = sub.slice(0, 29) + '…';
  var aria = n.name + ', ' + n.label + ', ' + (VERDICT_TXT[n.verdict] || '');
  return '<g class="pmn' + (sel ? ' sel' : '') + '" data-act="node" data-v="' + esc(n.id) + '" tabindex="0" role="button" aria-label="' + esc(aria) + '" aria-pressed="' + (sel ? 'true' : 'false') + '"><title>' + esc(aria) + '</title><rect class="nb" x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" rx="14"/><rect class="bar" x="' + (p.x + 8) + '" y="' + (p.y + 12) + '" width="5" height="' + (p.h - 24) + '" rx="2.5" style="fill:' + col + '"/><text class="nt1" x="' + (p.x + 22) + '" y="' + (p.y + 28) + '">' + esc(nm) + '</text><text class="nt2" x="' + (p.x + 22) + '" y="' + (p.y + 48) + '">' + esc(sub) + '</text></g>';
}
var VERDICT_TXT = { ok: 'working well', check: 'needs a look', poor: 'under-performing', nodata: 'not enough data', na: '' };
function mapHtml(d) {
  var lens = state.pm.lens, L = NET.layout(state.net, d.an, lens), byId = {}; d.an.nodes.forEach(function (n) { byId[n.id] = n; });
  var P = L.pos, ids = Object.keys(P);
  if (!ids.length) return '<div class="pmwrap"><p class="muted small" style="padding:16px">' + (lens === 'process' ? 'No process steps yet. Add process steps and join them with material flows.' : 'Nothing to draw yet.') + '</p></div>';
  var kinds = {}; L.edges.forEach(function (e) { kinds[e.kind] = 1; });
  var zoom = state.pm.zoom || (window.innerWidth < 760 ? 'full' : 'fit');
  var svg = '<svg class="pmsvg" viewBox="0 0 ' + L.width + ' ' + L.height + '" ' + (zoom === 'fit' ? 'width="100%" style="height:auto;display:block"' : 'width="' + L.width + '" height="' + L.height + '"') + ' role="group" aria-label="Plant map">';
  L.edges.forEach(function (e) { svg += '<path class="pme k-' + e.kind + '" d="' + e.d + '" stroke-width="' + e.w.toFixed(1) + '" opacity=".75"><title>' + esc(NET.KINDS[e.kind] + (e.kwh ? ': ' + energy(e.kwh) : '')) + '</title></path>'; });
  ids.forEach(function (id) { var n = byId[id]; if (n) svg += nodeBox(n, P, state.pm.sel === id); });
  svg += '</svg>';
  return '<div class="pmwrap" data-keep="pmwrap" tabindex="0" aria-label="Plant map, scrollable">' + svg + '</div><div class="pmlg">' + Object.keys(kinds).map(function (k) { return '<span><i class="k-' + k + '" style="border-top-color:currentColor"></i>' + esc(NET.KINDS[k]) + '</span>'; }).join('') + '<span>Line thickness shows the energy carried</span></div>';
}
function npField(n, f) {
  var p = n.p, id = 'np-' + n.id + '-' + f.k, v = p[f.k], lab = esc(f.l) + (f.opt ? ' <span class="muted">(optional)</span>' : ''), ctl = '', attr = 'data-np="' + esc(n.id) + '|' + f.k + '"';
  if (f.t === 'sel' || f.t === 's') ctl = '<select id="' + id + '" ' + attr + '><option value="">Choose</option>' + (f.opts || []).map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>';
  else if (f.t === 'unit') { var us = NET.unitsFor(FAC, p.fuel) || []; ctl = '<select id="' + id + '" ' + attr + '"><option value="">Choose</option>' + us.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (v === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; }
  else if (f.t === 't') ctl = '<input id="' + id + '" type="text" ' + attr + ' value="' + esc(v == null ? '' : v) + '" autocomplete="off">';
  else ctl = '<input id="' + id + '" type="number" inputmode="decimal" min="0" step="any" ' + attr + ' value="' + (typeof v === 'number' ? esc(String(v)) : '') + '">';
  return '<div class="ctlv"><label for="' + id + '">' + lab + '</label>' + ctl + (f.help ? '<span class="refn">' + esc(f.help) + '</span>' : '') + '</div>';
}
function connState(n) {
  var net = state.net, others = net.nodes.filter(function (x) { return x.id !== n.id; }), c = state.pm.conn || { dir: 'out', other: '', kind: '', kindSet: false };
  var oth = null; others.forEach(function (x) { if (x.id === c.other) oth = x; }); if (!oth) oth = others[0] || null;
  var kind = c.kindSet && c.kind ? c.kind : guessKind(c.dir === 'in' ? oth : n, c.dir === 'in' ? n : oth);
  return { c: c, oth: oth, kind: kind };
}
function connectionsHtml(n, d) {
  var net = state.net, byId = {}; net.nodes.forEach(function (x) { byId[x.id] = x; });
  var outs = net.edges.filter(function (e) { return e.from === n.id; }), ins = net.edges.filter(function (e) { return e.to === n.id; });
  function row(e, dir) {
    var o = byId[dir === 'out' ? e.to : e.from]; if (!o) return '';
    return '<li><div class="gr"><div class="t1">' + (dir === 'out' ? 'Feeds ' : 'Fed by ') + esc(o.name) + '</div><div class="t2">' + esc(NET.KINDS[e.kind]) + (d.an && d.an.flows && d.an.flows[e.id] ? ' · ' + energy(d.an.flows[e.id]) : '') + '</div></div>'
      + (dir === 'out' ? '<label class="tiny muted" style="display:flex;flex-direction:column;gap:2px;width:84px">Share %<input type="number" min="1" max="100" step="any" inputmode="decimal" data-eshare="' + esc(e.id) + '" value="' + (e.share || '') + '" placeholder="auto" aria-label="Share of ' + esc(n.name) + ' energy that goes to ' + esc(o.name) + ', percent"></label>' : '')
      + '<button type="button" class="btn ghost sm" data-act="unlink" data-v="' + esc(e.id) + '" aria-label="Remove connection with ' + esc(o.name) + '">' + ic('x') + '</button></li>';
  }
  var others = net.nodes.filter(function (x) { return x.id !== n.id; }), cs = connState(n), c = cs.c, oth = cs.oth, kind = cs.kind;
  return '<ul class="rl">' + (ins.map(function (e) { return row(e, 'in'); }).join('') + outs.map(function (e) { return row(e, 'out'); }).join('') || '<li class="muted small">Not connected yet.</li>') + '</ul>'
    + (others.length ? '<div class="fgrid" style="margin-top:6px"><div class="ctlv"><label for="cn-dir">This item</label><select id="cn-dir" data-conn="dir"><option value="out"' + (c.dir !== 'in' ? ' selected' : '') + '>feeds</option><option value="in"' + (c.dir === 'in' ? ' selected' : '') + '>is fed by</option></select></div><div class="ctlv"><label for="cn-oth">Other item</label><select id="cn-oth" data-conn="other">' + others.map(function (x) { return '<option value="' + esc(x.id) + '"' + (oth && x.id === oth.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></div><div class="ctlv"><label for="cn-kind">Carries</label><select id="cn-kind" data-conn="kind">' + Object.keys(NET.KINDS).map(function (k) { return '<option value="' + k + '"' + (kind === k ? ' selected' : '') + '>' + esc(NET.KINDS[k]) + '</option>'; }).join('') + '</select></div></div><div><button type="button" class="btn ghost sm" data-act="link">' + ic('link') + ' Add this connection</button></div>' : '');
}
function drawerHtml(d) {
  var n = state.pm.sel ? nodeById(state.pm.sel) : null;
  if (!n) return '<aside class="drawer" data-keep="drawer"><h3>Select an item</h3><p class="muted small">Choose any box on the map to see how it is working, enter its data, and see the measures that could help. Use Add equipment for anything missing.</p></aside>';
  var T = NET.TYPES[n.type], r = d.an.nodes.filter(function (x) { return x.id === n.id; })[0] || { checks: [], metrics: [], missing: [], verdict: 'na' };
  var ecms = d.an.ecms.filter(function (e) { return e.node === n.id; });
  var h = '<aside class="drawer" data-keep="drawer" aria-label="' + esc(n.name) + '"><div class="row" style="justify-content:space-between;align-items:flex-start"><div style="min-width:0"><div class="tiny muted">' + esc(NET.CATS[T.cat]) + ' · ' + esc(T.label) + '</div><h3 style="margin-top:2px">' + esc(n.name) + '</h3></div>' + (r.verdict !== 'na' ? vd(r.verdict) : '') + '</div>';
  h += '<div class="ctlv"><label for="np-name">Name on the map</label><input id="np-name" type="text" data-npname="' + esc(n.id) + '" value="' + esc(n.name) + '" maxlength="80"></div>';
  if (T.desc) h += '<p class="small muted">' + esc(T.desc) + '</p>';
  if (r.kwh != null && r.kwh > 0) h += '<div class="mchip"><b>' + energy(r.kwh) + ' a year</b><span>' + (r.basis === 'measured' ? 'From the measured figure you entered' : r.basis === 'rating' ? 'Estimated from rating, load and hours' : 'Estimated') + '</span></div>';
  if (r.gj != null && r.gj > 0) h += '<div class="mchip"><b>' + fmt(r.gj, 0) + ' GJ of fuel a year</b><span>From the fuel quantity you entered</span></div>';
  if (r.checks.length) h += '<div><h4>How it is working</h4><ul class="plain small">' + r.checks.map(function (c) { return '<li>' + vd(c.sev === 'poor' ? 'poor' : c.sev === 'ok' ? 'ok' : 'check', false) + ' ' + esc(c.msg) + '</li>'; }).join('') + '</ul></div>';
  if (r.metrics.length) h += '<div><h4>Numbers</h4><div class="fgrid">' + r.metrics.map(function (m) { return '<div class="mchip"><b>' + (typeof m.v === 'number' ? fmt(m.v, Math.abs(m.v) < 10 ? 2 : 0) : esc(m.v)) + (m.unit ? ' <small class="muted">' + esc(m.unit) + '</small>' : '') + '</b><span>' + esc(m.label) + '</span>' + (m.ref ? '<span class="refn" style="display:block;margin-top:3px">' + esc(m.ref) + '</span>' : '') + '</div>'; }).join('') + '</div></div>';
  if (r.missing.length) h += '<div class="msg"><strong>To judge this fully, add:</strong> ' + esc(r.missing.join('; ')) + '.</div>';
  var fl = NET.fieldList(n.type);
  if (fl.length) h += '<div><h4>Your data</h4><div class="fgrid">' + fl.map(function (f) { return npField(n, f); }).join('') + '</div></div>';
  if (ecms.length) h += '<div><h4>Measures for this item</h4><ul class="rl">' + ecms.map(function (e) {
    return '<li style="align-items:flex-start;flex-wrap:wrap"><label class="chk" style="flex:1 1 220px;align-items:flex-start"><input type="checkbox" data-ecm-on="' + esc(e.key) + '"' + (e.on !== false ? ' checked' : '') + '><span><span class="t1">' + esc(e.title) + '</span><br><span class="t2">' + esc(e.why) + '</span><br><span class="refn">' + esc(e.basis) + ' (' + esc(confLabel(e.conf)) + ')</span></span></label><div style="min-width:130px;text-align:right"><strong>' + (e.money ? money(e.money) : e.elecKwh ? 'Add your tariff to value it' : 'Fuel saving') + '</strong><div class="t2">' + (e.energyKwh ? energy(e.energyKwh) : e.thermalKwh ? energy(e.thermalKwh) + ' heat' : '') + '</div><label class="tiny muted" style="display:block;margin-top:4px">Cost to do it, ' + esc(d.cu.trim()) + '<input type="number" min="0" step="any" inputmode="decimal" data-ecm-inv="' + esc(e.key) + '" value="' + (e.invest > 0 ? e.invest : '') + '" style="width:110px;display:block;margin-left:auto"></label>' + (e.payback != null ? '<div class="t2">Payback ' + fmt(e.payback, 1) + ' years</div>' : '') + '</div></li>';
  }).join('') + '</ul></div>';
  h += '<div><h4>Connections</h4>' + connectionsHtml(n, d) + '</div>';
  h += '<div class="row" style="justify-content:space-between;margin-top:6px"><button type="button" class="btn ghost sm" data-act="node" data-v="">Close</button><button type="button" class="btn danger sm" data-act="rm-node" data-v="' + esc(n.id) + '">' + ic('trash') + (state.pm.confirm === n.id ? ' Click again to remove' : ' Remove from the map') + '</button></div></aside>';
  return h;
}
function paletteHtml() {
  var cats = ['source', 'dist', 'util', 'load', 'process'], h = '<div class="panel" style="margin-top:12px"><div class="row" style="justify-content:space-between"><h3>Add to the map</h3><button type="button" class="btn ghost sm" data-act="pm-add" aria-label="Close the list">' + ic('x') + '</button></div>';
  cats.forEach(function (c) {
    var ts = Object.keys(NET.TYPES).filter(function (k) { return NET.TYPES[k].cat === c; }); if (!ts.length) return;
    h += '<div><h4>' + esc(NET.CATS[c]) + '</h4><div class="palette">' + ts.map(function (k) { return '<button type="button" data-act="add" data-v="' + k + '" title="' + esc(NET.TYPES[k].desc || '') + '">' + ic('plus') + esc(NET.TYPES[k].label) + '</button>'; }).join('') + '</div></div>';
  });
  return h + '</div>';
}
function processTableHtml(d) {
  var ps = d.an.processes; if (!ps || !ps.length) return '';
  var tot = ps.reduce(function (s, p) { return s + (p.totalKwh || 0); }, 0);
  var h = '<section class="panel" style="margin-top:16px"><h3>Energy by process step</h3><div class="hint2">Each step receives the energy of the equipment feeding it, and a share of shared utilities as you stated, otherwise split evenly. Steps with no connected equipment show nothing.</div><div class="tblwrap"><table><thead><tr><th>Step</th><th class="num">Energy</th><th class="num">Share</th><th class="num">Output</th><th class="num">Energy per unit</th></tr></thead><tbody>';
  ps.forEach(function (p) { h += '<tr><td>' + esc(p.name) + '</td><td class="num">' + (p.totalKwh ? energy(p.totalKwh) : '-') + '</td><td class="num">' + (tot > 0 && p.totalKwh ? fmt(p.totalKwh / tot * 100, 0) + '%' : '-') + '</td><td class="num">' + (p.output ? fmt(p.output, 0) + ' ' + esc(p.unit || '') : '-') + '</td><td class="num">' + (p.sec != null ? fmt(p.sec, 1) + ' kWh per ' + esc(p.unit || 'unit') : '-') + '</td></tr>'; });
  h += '</tbody></table></div>';
  if (d.an.unallocated && d.an.unallocated.kwh > 1) h += '<div class="small muted">Not reaching any process step: ' + energy(d.an.unallocated.kwh) + ' (for example losses, lighting or utilities not connected to a step).</div>';
  return h + '</section>';
}
function plantHtml() {
  var d = D();
  if (!d.hasNet && !state.pm.blank) return plantEmptyHtml();
  if (!d.hasNet) return '<div class="ltitle">Your plant</div><p class="sub">The map is empty. Add the supply first, then the equipment, then connect them.</p><div class="pmtools" style="margin:14px 0"><button type="button" class="btn sm" data-act="pm-add">' + ic('plus') + ' Add equipment</button><button type="button" class="btn ghost sm" data-act="pm-tpl">Choose a starting point</button></div>' + (state.pm.tpl ? '<div class="panel" style="margin-bottom:12px"><h3>Starting points</h3>' + plantTemplates() + '</div>' : '') + paletteHtml();
  var h = '<div class="row" style="justify-content:space-between;align-items:flex-end"><div><div class="ltitle">Your plant</div><p class="sub">Select any box to see how it is working and to enter its data. The map follows the energy from the supply to every machine and process step.</p></div></div>';
  h += '<div class="pmtools" style="margin:14px 0"><div class="sgm" role="group" aria-label="Map view"><button type="button" class="sgb' + (state.pm.lens !== 'process' ? ' on' : '') + '" aria-pressed="' + (state.pm.lens !== 'process') + '" data-act="lens" data-v="utility">Utilities</button><button type="button" class="sgb' + (state.pm.lens === 'process' ? ' on' : '') + '" aria-pressed="' + (state.pm.lens === 'process') + '" data-act="lens" data-v="process">Process flow</button></div><div class="sgm" role="group" aria-label="Map size"><button type="button" class="sgb' + ((state.pm.zoom || (window.innerWidth < 760 ? 'full' : 'fit')) === 'fit' ? ' on' : '') + '" data-act="zoom" data-v="fit">Fit to screen</button><button type="button" class="sgb' + ((state.pm.zoom || (window.innerWidth < 760 ? 'full' : 'fit')) === 'full' ? ' on' : '') + '" data-act="zoom" data-v="full">Full size</button></div><button type="button" class="btn sm" data-act="pm-add">' + ic('plus') + ' Add equipment</button><button type="button" class="btn ghost sm" data-act="pm-tpl">Change starting point</button></div>';
  if (state.pm.add) h += paletteHtml();
  if (state.pm.tpl) h += '<div class="panel" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><h3>Replace the map with a starting point</h3><button type="button" class="btn ghost sm" data-act="pm-tpl" aria-label="Close">' + ic('x') + '</button></div><div class="msg">This replaces everything on the map, including the data you entered for each item. Download a backup first if you are unsure.</div>' + plantTemplates() + '</div>';
  h += plantSummaryHtml(d);
  h += '<div class="pm" style="margin-top:14px"><div style="display:flex;flex-direction:column;gap:8px;min-width:0">' + mapHtml(d) + '</div>' + drawerHtml(d) + '</div>';
  if (state.pm.lens === 'process') h += processTableHtml(d);
  return h;
}

/* ---------- events ---------- */
function plantAct(act, v, el) {
  var pm = state.pm;
  switch (act) {
    case 'tpl':
      state.net = NET.fromTemplate(v); pm.sel = ''; pm.tpl = false; pm.conn = null; pm.confirm = ''; pm.blank = !state.net.nodes.length; pm.add = pm.blank;
      save(); render(); toast(v === 'blank' ? 'Blank plant. Add your equipment.' : 'Loaded. Now edit it to match your plant.'); return true;
    case 'node': pm.sel = v || ''; pm.conn = null; pm.confirm = ''; render();
      if (v && window.innerWidth < 1000) setTimeout(function () { var d = document.querySelector('.drawer'); if (d && d.scrollIntoView) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); return true;
    case 'zoom': pm.zoom = v === 'full' ? 'full' : 'fit'; render(); return true;
    case 'lens': pm.lens = v === 'process' ? 'process' : 'utility'; render(); return true;
    case 'pm-add': pm.add = !pm.add; if (pm.add) pm.tpl = false; render(); return true;
    case 'pm-tpl': pm.tpl = !pm.tpl; if (pm.tpl) pm.add = false; render(); return true;
    case 'add': addEquipment(v); return true;
    case 'unlink': NET.disconnect(state.net, v); save(); render(); return true;
    case 'link': {
      var n = nodeById(pm.sel); if (!n) return true; var cs = connState(n); if (!cs.oth) return true;
      var from = cs.c.dir === 'in' ? cs.oth.id : n.id, to = cs.c.dir === 'in' ? n.id : cs.oth.id;
      NET.connect(state.net, from, to, cs.kind); pm.conn = null; save(); render(); toast('Connected.'); return true;
    }
    case 'rm-node':
      if (pm.confirm !== v) { pm.confirm = v; render(); return true; }
      NET.removeNode(state.net, v); pm.sel = ''; pm.confirm = ''; pm.conn = null; save(); render(); toast('Removed.'); return true;
  }
  return false;
}
function plantChange(el, type) {
  var np = el.getAttribute('data-np'), nn = el.getAttribute('data-npname'), es = el.getAttribute('data-eshare'), cn = el.getAttribute('data-conn'), eo = el.getAttribute('data-ecm-on'), ei = el.getAttribute('data-ecm-inv');
  if (np != null) {
    var parts = np.split('|'), n = nodeById(parts[0]); if (!n) return true; var k = parts[1], f = NET.fieldList(n.type).filter(function (x) { return x.k === k; })[0]; if (!f) return true;
    if (f.t === 'n') { var x = num0(el.value); if (el.value.trim() === '' || x == null) delete n.p[k]; else n.p[k] = x; }
    else { if (el.value === '') delete n.p[k]; else n.p[k] = el.value; if (k === 'fuel') delete n.p.fuel_unit; }
    save(); if (type === 'change') { state.focus = el.id; render(); } return true;
  }
  if (nn != null) { var m = nodeById(nn); if (!m) return true; m.name = el.value.trim().slice(0, 80) || NET.TYPES[m.type].label; save(); if (type === 'change') { state.focus = el.id; render(); } return true; }
  if (es != null) {
    var e = state.net.edges.filter(function (z) { return z.id === es; })[0]; if (!e) return true; var sv = num0(el.value);
    if (el.value.trim() === '' || sv == null || sv <= 0 || sv > 100) delete e.share; else e.share = sv;
    save(); if (type === 'change') { state.focus = el.id; render(); } return true;
  }
  if (cn != null) {
    if (type !== 'change') return true;
    var c = state.pm.conn || { dir: 'out', other: '', kind: '', kindSet: false }; c = Object.assign({}, c);
    var sel = nodeById(state.pm.sel), cs0 = sel ? connState(sel) : null;
    if (cs0) { if (!c.other && cs0.oth) c.other = cs0.oth.id; }
    c[cn] = el.value; if (cn === 'kind') c.kindSet = true; else if (!c.kindSet) c.kind = '';
    state.pm.conn = c; state.focus = el.id; render(); return true;
  }
  if (eo != null) { if (type !== 'change') return true; state.net.ecm = state.net.ecm || {}; state.net.ecm[eo] = Object.assign({}, state.net.ecm[eo], { on: el.checked }); save(); state.focus = el.id; render(); return true; }
  if (ei != null) {
    state.net.ecm = state.net.ecm || {}; var iv = num0(el.value), cur = Object.assign({}, state.net.ecm[ei]);
    if (el.value.trim() === '' || iv == null || iv <= 0) delete cur.invest; else cur.invest = iv; state.net.ecm[ei] = cur; save();
    if (type === 'change') { state.focus = el.id; render(); } return true;
  }
  return false;
}

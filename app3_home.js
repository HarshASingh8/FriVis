
/* =====================================================================
   FriVis app: shell and Home dashboard
   ===================================================================== */
function navTo(tab, o) {
  o = o || {};
  if (tab === 'data') { state.room = o.room || ''; }
  if (tab === 'audit' && o.step != null && o.step !== '') { var six = parseInt(o.step, 10); state.au.step = isFinite(six) && AU_STEPS[six] ? AU_STEPS[six][0] : (AU_STEPS.some(function (x) { return x[0] === o.step; }) ? o.step : 'bills'); }
  if (tab === 'plant' && o.node) state.pm.sel = o.node;
  if (tab === 'reports') { state.rp.sel = o.rep || ''; state.rp.view = 'summary'; }
  if (tab === 'comply' && o.cert) state.cm.open = o.cert;
  go(tab);
}
function sectorLabel() {
  var a = state.a; if (a.i_sub) return a.i_sub;
  var q = F.qById('i_sector'); if (q && a.i_sector) { var o = F.optionsOf(q, a).filter(function (x) { return x.v === a.i_sector; })[0]; if (o) return o.label; }
  return '';
}
function confLabel(c) { return { formula: 'Calculated from physics', rule: 'Rule of thumb', measured: 'From your measurement' }[c] || 'Estimate'; }
function shortFuel(r) { return String(r.fuel || '').split(' (')[0].replace(/^Furnace oil or heavy fuel oil$/, 'Furnace oil') + (r.use === 'mobile' ? ' (vehicles)' : ''); }

/* ---------- next best actions ---------- */
function nextActions() {
  var d = D(), out = [], a = state.a;
  function add(t, s, tab, o) { out.push({ t: t, s: s, tab: tab, o: o || {} }); }
  var pr = d.prog.rooms;
  if (!profileDone()) { var r0 = pr[0]; add('Finish your company profile', 'FriVis needs this to choose the reports and rules that apply to you.', 'data', { room: 'company' }); }
  else { var nx = pr.filter(function (r) { return r.allowed && !r.done; })[0]; if (nx) add('Continue: ' + nx.rm.name.toLowerCase(), nx.needs ? 'Next question: ' + (nx.needs.label || '').replace(/\?$/, '') : nx.rm.desc, 'data', { room: nx.rm.id }); }
  if (!state.bills.length) add('Add your electricity bills', 'Paste or photograph a bill and confirm what FriVis reads. This anchors every energy figure.', 'audit', { step: 0 });
  else if (d.sum && d.sum.n < 12) add('Add the remaining months of bills (' + d.sum.n + ' of 12 so far)', 'A full year shows the seasonal pattern and the true annual use.', 'audit', { step: 0 });
  if (!d.hasNet) add('Draw your plant', 'Pick the nearest starting point and add your transformer, compressors, chillers, furnaces and process steps.', 'plant');
  else {
    var nod = d.an ? d.an.nodes.filter(function (n) { return n.verdict === 'nodata'; }).length : 0;
    if (nod) add('Complete data for ' + plural(nod, 'utility', 'utilities'), 'These cannot be judged yet. Add the missing inputs so each gets a verdict.', 'plant');
    if (d.an && d.an.balance && (d.an.balance.verdict === 'check' || d.an.balance.verdict === 'poor')) add('Resolve the energy balance gap (' + fmt(Math.abs(d.an.balance.gapPct), 1) + '%)', 'The plant map and the bills disagree. Either a load is missing or a figure is off.', 'audit', { step: 2 });
    if (d.an && d.an.totals && d.an.totals.measuredShare != null && d.an.totals.measuredShare < 30) add('Measure your biggest loads', 'Only ' + fmt(d.an.totals.measuredShare, 0) + '% of the energy on your map comes from measured power. A clamp meter log turns estimates into evidence.', 'plant');
    var noinv = d.an ? d.an.ecms.filter(function (e) { return e.on && !(e.invest > 0); }).length : 0;
    if (noinv) add('Add cost to ' + plural(noinv, 'measure') + ' to see payback', 'Savings are shown already; payback and return need your quoted cost.', 'audit', { step: 3 });
  }
  if (d.gs && !d.gs.ok && d.gs.steelLike) add('Enter the tonnes of finished steel', 'The green steel self-assessment divides your emissions by this figure.', 'comply', { cert: 'greensteel' });
  var low = (d.certs || []).filter(function (c) { return c.pct < 85; }).sort(function (x, y) { return y.pct - x.pct; })[0];
  if (low) add('Raise your readiness: ' + low.title.replace(/: readiness$/, ''), 'Now ' + low.pct + '%. The checklist shows what is missing.', 'comply', { cert: low.id });
  return out.slice(0, 5);
}

/* ---------- pieces ---------- */
function donutHtml(parts, centerLabel, centerSub) {
  var tot = parts.reduce(function (s, p) { return s + (p.v > 0 ? p.v : 0); }, 0);
  if (!(tot > 0)) return '<p class="muted small">No emissions are calculated yet. Add fuel and electricity data.</p>';
  parts = parts.filter(function (p) { return p.v > 0; }).sort(function (x, y) { return y.v - x.v; });
  if (parts.length > 5) { var rest = parts.slice(4).reduce(function (s, p) { return s + p.v; }, 0); parts = parts.slice(0, 4).concat([{ n: 'Other sources', v: rest, other: true }]); }
  var R = 62, C = 2 * Math.PI * R, off = 0, svg = '<svg viewBox="0 0 160 160" width="170" height="170" role="img" aria-label="Emissions by source">';
  parts.forEach(function (p, i) { var len = p.v / tot * C, col = p.other ? 'var(--c0)' : SERIES[i]; svg += '<circle cx="80" cy="80" r="' + R + '" fill="none" stroke="' + col + '" stroke-width="22" stroke-dasharray="' + Math.max(0, len - 2).toFixed(2) + ' ' + (C - Math.max(0, len - 2)).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 80 80)"/>'; off += len; });
  svg += '<text x="80" y="76" text-anchor="middle" class="ringtxt" style="font-size:22px">' + esc(centerLabel) + '</text><text x="80" y="96" text-anchor="middle" style="font-size:10.5px;fill:var(--muted)">' + esc(centerSub) + '</text></svg>';
  return '<div class="donut">' + svg + '<div class="dleg2">' + parts.map(function (p, i) { return '<div><span class="sw" style="background:' + (p.other ? 'var(--c0)' : SERIES[i]) + '"></span>' + esc(p.n) + ' <strong>' + fmt(p.v, p.v >= 100 ? 0 : 1) + '</strong> <span class="muted">(' + fmt(p.v / tot * 100, 0) + '%)</span></div>'; }).join('') + '</div></div>';
}
function monthsChartHtml(d) {
  var m = d.months || [], vals = m.filter(function (x) { return x.kwh != null; });
  if (!vals.length) return '<p class="muted small">No monthly electricity yet. Add bills in the Energy audit tab, or type the months in Data.</p>';
  var mx = vals.reduce(function (s, x) { return Math.max(s, x.kwh); }, 0) || 1, flag = {}; (d.anom || []).forEach(function (x) { flag[x.m] = x; });
  var h = '<div class="months" role="img" aria-label="Electricity use by month">' + m.map(function (x) {
    var ht = x.kwh == null ? 0 : Math.max(2, x.kwh / mx * 100);
    return '<div class="mcol' + (flag[x.m] ? ' flag' : '') + '" title="' + esc(x.m + ': ' + (x.kwh == null ? 'no data' : fmt(x.kwh, 0) + ' kWh')) + '"><i style="height:' + ht.toFixed(1) + '%"></i><span>' + esc(x.m) + '</span></div>';
  }).join('') + '</div>';
  var tot = vals.reduce(function (s, x) { return s + x.kwh; }, 0), costs = vals.filter(function (x) { return x.cost != null; });
  h += '<div class="small muted">' + vals.length + ' of 12 months. Total ' + energy(tot) + (costs.length === vals.length && tot > 0 ? '. Average price ' + d.cu + fmt(costs.reduce(function (s, x) { return s + x.cost; }, 0) / tot, 2) + ' per kWh.' : '.') + '</div>';
  if ((d.anom || []).length) h += '<ul class="plain small" style="margin-top:8px">' + d.anom.map(function (x) { return '<li>' + esc(x.why) + ' Ask what happened that month before drawing a conclusion.</li>'; }).join('') + '</ul>';
  return h;
}
function truckSvg(c) { return '<svg viewBox="0 0 70 34" width="70" height="34" class="truck ' + c + '" aria-hidden="true"><rect x="0" y="3" width="42" height="21" rx="3" fill="currentColor" opacity=".92"/><path d="M44 9h12l10 10v5H44z" fill="currentColor"/><path d="M48 12h7l6 6h-13z" fill="var(--surface)" opacity=".85"/><circle cx="12" cy="27" r="5" fill="var(--none-bg)" stroke="currentColor" stroke-width="3"/><circle cx="55" cy="27" r="5" fill="var(--none-bg)" stroke="currentColor" stroke-width="3"/></svg>'; }
function freightHtml(d) {
  var inv = d.inv, a = state.a, cats = inv && inv.s3 ? inv.s3.cats : [], c4 = cats.filter(function (c) { return c.n === 4; })[0], c9 = cats.filter(function (c) { return c.n === 9; })[0];
  var rows = (a.s3_c4_act || []).concat(a.s3_c9_act || []), tkm = rows.reduce(function (s, r) { return s + (typeof r.tonnes === 'number' && typeof r.km === 'number' ? r.tonnes * r.km : 0); }, 0);
  var t4 = c4 && c4.t > 0 ? c4.t : null, t9 = c9 && c9.t > 0 ? c9.t : null, tot = (t4 || 0) + (t9 || 0);
  var msg = tot > 0 ? 'Freight you pay for or receive moves about ' + fmt(tkm, 0) + ' tonne-km and gives ' + tco(tot) + ' a year (Scope 3, categories 4 and 9, from the factors in your report).' : 'Add your inbound and outbound freight in Data, under Value chain, and the emissions of your trucks appear here.';
  return '<div class="road" aria-hidden="true"><div class="lane"></div>' + truckSvg('') + '<span class="puff"></span>' + truckSvg('t2') + '</div><p class="small" style="margin-top:6px">' + esc(msg) + '</p>';
}
function utilityHealthHtml(d) {
  if (!d.an) return '<p class="muted small">Draw your plant to see how each utility is working.</p>';
  var ns = d.an.nodes.filter(function (n) { return n.verdict !== 'na' && n.cat !== 'process'; }).sort(function (x, y) { var r = { poor: 0, check: 1, nodata: 2, ok: 3 }; return (r[x.verdict] - r[y.verdict]) || ((y.kwh || 0) - (x.kwh || 0)); }).slice(0, 8), tot = d.an.totals.elecKwh || 0;
  return '<div class="ucards">' + ns.map(function (n) {
    return '<button type="button" class="ucard ' + n.verdict + '" data-act="nav" data-tab="plant" data-node="' + esc(n.id) + '" style="text-align:left;border:0;cursor:pointer;color:inherit;font:inherit"><h4><span>' + esc(n.name) + '</span>' + vd(n.verdict) + '</h4><div class="small muted">' + esc(n.label) + (n.kwh != null && tot > 0 ? ' · ' + fmt(n.kwh / tot * 100, 0) + '% of electricity' : '') + '</div>' + (n.checks && n.checks[0] ? '<div class="small">' + esc(n.checks[0].msg || '') + '</div>' : '') + '</button>';
  }).join('') + '</div>';
}
function homeHtml() {
  var d = D(), a = state.a, inv = d.inv, an = d.an, u = state.user, h = '';
  var next = nextActions(), name = shortName(a.c_name || u.name);
  var billed = d.env && d.env.billedKwh;
  h += '<div class="hero"><div><div class="tiny" style="opacity:.85;letter-spacing:.04em;text-transform:uppercase">' + (u.demo ? 'Sample company' : 'Your company') + '</div><h2>' + esc(name) + '</h2><p>' + (profileDone() ? 'Here is where your plant stands today. Everything below is built from the data you have given FriVis.' : 'Tell FriVis about your company first. It uses your answers to decide which reports and rules apply.') + '</p><div>'
    + [sectorLabel(), a.c_state ? a.c_state + (a.c_country ? ', ' + a.c_country : '') : (a.c_country || ''), a.g_period || ''].filter(Boolean).map(function (x) { return '<span class="pill">' + esc(x) + '</span>'; }).join('') + (u.demo ? '<span class="pill">Invented data</span>' : '') + '</div>'
    + '<div class="row" style="margin-top:16px">' + (next[0] ? '<button type="button" class="btn" data-act="nav" data-tab="' + next[0].tab + '"' + (next[0].o.room ? ' data-room="' + next[0].o.room + '"' : '') + (next[0].o.step != null ? ' data-step="' + next[0].o.step + '"' : '') + (next[0].o.cert ? ' data-cert="' + next[0].o.cert + '"' : '') + '>' + esc(next[0].t) + '</button>' : '') + '</div></div>'
    + '<div class="ringbox" style="color:#fff">' + ring(d.prog.p, 96, 'Questions answered') + '<span>Questions answered</span></div></div>';
  /* headline numbers */
  var t = [];
  function tile(icon, l, v, s, tab, o) { return '<button type="button" class="tile" data-act="nav" data-tab="' + tab + '"' + (o || '') + '><div class="ti">' + ic(icon) + '</div><div class="tl">' + esc(l) + '</div><div class="tv">' + v + '</div><div class="ts">' + esc(s) + '</div></button>'; }
  var s1 = inv && inv.scope1 != null ? inv.scope1 : null, s2 = inv && inv.elec && inv.elec.ok ? inv.scope2loc : null;
  t.push(tile('flame', 'Direct emissions (Scope 1)', s1 == null ? 'Not calculated' : fmt(s1, 0) + ' <small>tCO2e</small>', s1 == null ? 'Add your fuel use' : (inv.fuels && inv.fuels.fromPlant ? 'Estimate: fuel typed into the plant map' : 'Fuel burned on site'), 'reports', ' data-rep="ghg"'));
  t.push(tile('bolt', 'Electricity emissions (Scope 2)', s2 == null ? 'Not calculated' : fmt(s2, 0) + ' <small>tCO2e</small>', s2 == null ? 'Add your electricity use' : (inv.elec.screening ? 'Estimate from the plant map. File bills to firm it up' : 'Location-based, ' + (inv.elec.efLabel || 'grid factor') + (inv.elec.screeningEf ? ' (screening value)' : '')), 'reports', ' data-rep="ghg"'));
  var cost = d.hasBills && d.sum.tariff != null ? d.sum.kwh * d.sum.tariff : (inv && inv.audit && inv.audit.nCost > 0 ? inv.audit.cost : null);
  var plantElec = !billed && inv && inv.elec && inv.elec.screening ? inv.elec.mwh * 1000 : null;
  t.push(tile('gauge', 'Electricity used', billed ? energy(billed).replace(' ', ' <small>') + '</small>' : (plantElec ? energy(plantElec).replace(' ', ' <small>') + '</small>' : 'Not calculated'), plantElec ? 'Estimated from the plant map, not billed' : billed ? (cost != null ? money(cost) + ' paid in the months with bills' : (d.hasBills && d.sum.annualIsEstimate ? 'Projected from ' + d.sum.n + ' months' : 'From your bills')) : 'Add your bills', 'audit', ' data-step="0"'));
  var unit = (a.d_prod_unit || 'unit'), ints = inv && inv.intensity != null ? inv.intensity : null;
  t.push(tile('leaf', 'Emissions per unit made', ints == null ? 'Not calculated' : fmt(ints, 3) + ' <small>tCO2e</small>', ints == null ? 'Add your production in Data' : 'per ' + String(unit).replace(/^tonnes? of /, 'tonne of '), 'data', ' data-room="energy"'));
  var pot = an && an.potential;
  t.push(tile('spark', 'Savings found', pot && pot.n ? money(pot.money) + ' <small>a year</small>' : 'None yet', pot && pot.n ? plural(pot.n, 'measure') + ', ' + tco(pot.tco2) + ' avoided' : 'Draw your plant to find them', 'audit', ' data-step="3"'));
  var c = an ? an.counts : null;
  t.push(tile('plant', 'Utilities checked', c ? (c.ok + c.check + c.poor) + ' <small>of ' + (c.ok + c.check + c.poor + c.nodata) + '</small>' : 'None yet', c ? c.ok + ' working well, ' + c.check + ' need a look, ' + c.poor + ' under-performing' : 'Plant map is empty', 'plant'));
  h += '<div class="tiles" style="margin-top:16px">' + t.join('') + '</div>';

  /* emissions by source + next actions */
  var src = [];
  if (inv) { if (inv.fuels && inv.fuels.rows) inv.fuels.rows.forEach(function (r) { if (r.ok && r.co2e > 0) src.push({ n: shortFuel(r), v: r.co2e }); }); if (inv.elec && inv.elec.ok && inv.scope2loc > 0) src.unshift({ n: 'Purchased electricity', v: inv.scope2loc }); if (inv.refrig && inv.refrig.total > 0) src.push({ n: 'Refrigerant leaks', v: inv.refrig.total }); }
  var merged = {}; src.forEach(function (x) { merged[x.n] = (merged[x.n] || 0) + x.v; }); src = Object.keys(merged).map(function (k) { return { n: k, v: merged[k] }; });
  var stot = src.reduce(function (s, x) { return s + x.v; }, 0);
  h += '<div class="cols" style="margin-top:16px"><section class="panel c7" aria-labelledby="h-src"><h3 id="h-src">Where your emissions come from</h3>' + donutHtml(src, stot > 0 ? fmt(stot, 0) : '', 'tCO2e a year') + '<div class="hint2">Scope 1 and location-based Scope 2. Scope 3 is in Reports.' + (inv && inv.quality && inv.quality.s12.total > 0 && inv.quality.s12.estimatedPct > 0 ? ' About ' + fmt(inv.quality.s12.estimatedPct, 0) + '% of these tonnes rest on estimates (plant map, money spent, or your own figures). The report lists each one under Assumptions.' : '') + '</div></section>'
    + '<section class="panel c5" aria-labelledby="h-next"><h3 id="h-next">Next best actions</h3>' + (next.length ? next.map(function (x, i) { return '<button type="button" class="act" data-act="nav" data-tab="' + x.tab + '"' + (x.o.room ? ' data-room="' + x.o.room + '"' : '') + (x.o.step != null ? ' data-step="' + x.o.step + '"' : '') + (x.o.cert ? ' data-cert="' + x.o.cert + '"' : '') + '><span class="n">' + (i + 1) + '</span><span><span class="t1">' + esc(x.t) + '</span><br><span class="t2">' + esc(x.s) + '</span></span></button>'; }).join('') : '<p class="muted">Nothing is waiting. Your data, plant and checklists are in good shape.</p>') + '</section></div>';
  /* months + compliance */
  h += '<div class="cols" style="margin-top:16px"><section class="panel c7" aria-labelledby="h-mo"><h3 id="h-mo">Electricity by month</h3>' + monthsChartHtml(d) + '</section>'
    + '<section class="panel c5" aria-labelledby="h-cp"><h3 id="h-cp">Reports and certificates</h3><div class="hint2">How ready you are for each. Readiness counts the items FriVis can prepare; it is not a rating.</div>' + (d.certs || []).map(function (c) { return '<button type="button" class="act" data-act="nav" data-tab="comply" data-cert="' + esc(c.id) + '" style="align-items:center"><span style="color:' + (c.pct >= 85 ? 'var(--ok)' : c.pct >= 40 ? 'var(--warn)' : 'var(--bad)') + '">' + ring(c.pct, 46, c.title) + '</span><span><span class="t1">' + esc(c.title.replace(/: readiness$/, '')) + '</span><br><span class="t2">' + (c.status === 'ready' ? 'Ready to prepare' : c.status === 'partial' ? 'Partly ready' : 'Just starting') + '</span></span></button>'; }).join('') + '</section></div>';
  /* plant flow + measures */
  var bt = an && an.totals && an.totals.byType ? Object.keys(an.totals.byType).filter(function (k) { return !/\(fuel\)$/.test(k); }).map(function (k) { return { n: k, v: an.totals.byType[k] }; }).filter(function (x) { return x.v > 0; }).sort(function (x, y) { return y.v - x.v; }).slice(0, 7) : [];
  h += '<div class="cols" style="margin-top:16px"><section class="panel c6" aria-labelledby="h-pf"><h3 id="h-pf">Where the electricity goes in your plant</h3>' + (bt.length ? hbars(bt, null, function (v) { return energy(v); }) + '<div class="hint2">' + (an.balance ? 'Plant map ' + energy(an.balance.modelled) + ' against ' + energy(an.balance.supplied) + ' supplied (' + (an.balance.gapPct >= 0 ? '+' : '') + fmt(an.balance.gapPct, 1) + '%).' : '') + (an.totals.measuredShare != null ? ' ' + fmt(an.totals.measuredShare, 0) + '% measured, the rest estimated.' : '') + '</div><div><button type="button" class="btn ghost sm" data-act="nav" data-tab="plant">Open the plant map</button></div>' : '<p class="muted small">Your plant map is empty. Pick a starting point and FriVis will show the split here.</p><div><button type="button" class="btn sm" data-act="nav" data-tab="plant">Draw your plant</button></div>') + '</section>'
    + '<section class="panel c6" aria-labelledby="h-ecm"><h3 id="h-ecm">Biggest saving measures</h3>' + (an && an.ecms.length ? '<ul class="rl">' + an.ecms.filter(function (e) { return e.on !== false && e.money > 0; }).sort(function (x, y) { return (y.money || 0) - (x.money || 0); }).slice(0, 5).map(function (e) { return '<li><div class="gr"><div class="t1">' + esc(e.title) + '</div><div class="t2">' + esc(e.nodeName) + (e.conf ? ' · ' + esc(confLabel(e.conf)) : '') + '</div></div><div style="text-align:right"><strong>' + money(e.money) + '</strong><div class="t2">' + (e.tco2 ? tco(e.tco2) : '') + '</div></div></li>'; }).join('') + '</ul><div class="hint2">Estimates from your entered figures and the named rule behind each. Check them on site before you commit money.</div><div><button type="button" class="btn ghost sm" data-act="nav" data-tab="audit" data-step="3">See all measures</button></div>' : '<p class="muted small">Measures appear once your plant has data. Each shows the rule behind its number.</p>') + '</section></div>';
  /* utility health */
  h += '<section class="panel" style="margin-top:16px" aria-labelledby="h-uh"><h3 id="h-uh">Utility health</h3>' + utilityHealthHtml(d) + '</section>';
  /* freight */
  h += '<section class="panel" style="margin-top:16px" aria-labelledby="h-fr"><h3 id="h-fr">Freight and logistics</h3>' + freightHtml(d) + '</section>';
  if (d.errs.length) h += '<div class="msg" style="margin-top:16px" role="status">Some figures could not be calculated: ' + esc(d.errs.join(' ')) + '</div>';
  return h;
}

/* ---------- shell ---------- */
function shellHtml() {
  var u = state.user; if (!u) { state.view = 'auth'; return authHtml(); }
  var t = state.tab, body = '';
  try {
    body = t === 'home' ? homeHtml() : t === 'data' ? dataHtml() : t === 'plant' ? plantHtml() : t === 'audit' ? auditHtml() : t === 'reports' ? reportsHtml() : t === 'comply' ? complyHtml() : homeHtml();
  } catch (e) { body = '<div class="msg" role="alert">This screen could not be drawn: ' + esc(e && e.message) + '. Your data is safe. Try another tab, or reload.</div>'; try { console.error(e); } catch (x) { } }
  var nav = TABS.map(function (x) { return '<button type="button" data-act="tab" data-v="' + x[0] + '"' + (t === x[0] ? ' aria-current="page"' : '') + '>' + esc(x[1]) + '</button>'; }).join('');
  var bar = TABS.map(function (x) { return '<button type="button" class="tbi" data-act="tab" data-v="' + x[0] + '"' + (t === x[0] ? ' aria-current="page"' : '') + '>' + ic(x[2]) + '<span>' + esc(x[1] === 'Energy audit' ? 'Audit' : x[1]) + '</span></button>'; }).join('');
  return '<header class="hdr"><div class="in"><button type="button" class="brand" data-act="tab" data-v="home" aria-label="FriVis home"><i></i>FriVis</button><span class="cotag">' + esc(shortName(state.a.c_name || u.name)) + (u.demo ? ' · sample' : '') + '</span><nav class="tabsnav" aria-label="Main">' + nav + '</nav>' + accountMenuHtml() + '</div></header>'
    + '<main class="page' + (t === 'plant' && ((state.net && state.net.nodes && state.net.nodes.length) || (state.pm && state.pm.blank)) ? ' wide' : '') + '" id="main" tabindex="-1">' + body + '</main><nav class="tabbar" aria-label="Main">' + bar + '</nav>';
}


/* =====================================================================
   FriVis app: core. State, saving, derived figures, routing, small helpers.
   This file continues the scope opened by old_parts.js (the older question controls).
   ===================================================================== */
var MON12 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var IC = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  plant: '<path d="M3 21h18"/><path d="M5 21V11l5 3v-3l5 3V5h4v16"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  report: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4"/><path d="M10 12h6M10 16h6"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5L16 9.5"/>',
  book: '<path d="M4 5h6a3 3 0 0 1 2 1v14a3 3 0 0 0-2-1H4z"/><path d="M20 5h-6a3 3 0 0 0-2 1v14a3 3 0 0 1 2-1h6z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18.5v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/>',
  upload: '<path d="M12 16V5"/><path d="M7 9l5-5 5 5"/><path d="M5 20h14"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
  leaf: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19l8-8"/>',
  truck: '<path d="M2 6h11v10H2z"/><path d="M13 9h4l4 4v3h-8z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  spark: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  drop: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
  pdf: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4"/><path d="M9.5 16.5h5"/>'
};
function ic(n, cls) { return '<svg class="ic ' + (cls || '') + '" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>'; }

/* ---------- state ---------- */
var state = {
  view: 'landing', tab: 'home', user: null, boot: false,
  a: {}, net: null, bills: [], stage: 'about', ver: 1,
  hint: {}, msg: '', focus: '', refOpen: {}, scrollTo: '', upMsg: '', dlMsg: '', copyText: '',
  ar: 'ar6', hz: '100', gas: 'co2', qty: '1', unit: 'tonne', refTab: 'rules',
  dl: null, sample: null, assets: null, db: null,
  auth: { mode: 'signin', err: '', busy: false, info: '', user: '', name: '' },
  room: '', pm: { sel: '', lens: 'utility', add: false, tpl: false, conn: null, cat: '', confirm: '', blank: false },
  au: { step: 'bills', mode: 'paste', draft: [], text: '', csvText: '', msg: '', err: '', busy: false, fuelText: '' },
  rp: { sel: '', view: 'summary', master: null, msg: '' }, cm: { open: '' },
  dash: null, menu: false, pwForm: false, pwMsg: '', saved: '', theme: ''
};

/* ---------- small helpers ---------- */
function cur() { var c = state.a.r_en_currency; return !c || /^(inr|rs\.?|₹)$/i.test(String(c).trim()) ? '₹' : String(c).trim().toUpperCase() + ' '; }
function money(n) {
  if (n == null || !isFinite(n)) return 'Not calculated';
  var s = cur(), x = Math.abs(n), sg = n < 0 ? '-' : '';
  if (s === '₹') { if (x >= 1e7) return sg + '₹' + fmt(x / 1e7, 2) + ' crore'; if (x >= 1e5) return sg + '₹' + fmt(x / 1e5, 2) + ' lakh'; return sg + '₹' + fmt(x, 0); }
  if (x >= 1e6) return sg + s + fmt(x / 1e6, 2) + ' million'; return sg + s + fmt(x, 0);
}
function energy(kwh) { if (kwh == null || !isFinite(kwh)) return 'Not calculated'; var x = Math.abs(kwh); if (x >= 1e6) return fmt(kwh / 1e6, 2) + ' GWh'; if (x >= 1e3) return fmt(kwh / 1e3, 0) + ' MWh'; return fmt(kwh, 0) + ' kWh'; }
function tco(n) { if (n == null || !isFinite(n)) return 'Not calculated'; return fmt(n, n >= 100 ? 0 : 1) + ' tCO2e'; }
function pct(n, d) { return n == null || !isFinite(n) ? '-' : fmt(n, d == null ? 0 : d) + '%'; }
function plural(n, w, p) { return n + ' ' + (n === 1 ? w : (p || w + 's')); }
function initials(s) { var w = String(s || 'F').replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean); return ((w[0] || 'F')[0] + ((w[1] || '')[0] || '')).toUpperCase(); }
function shortName(s) { return String(s || 'Your company').replace(/\s*\(demo\)\s*$/i, '').slice(0, 60); }
function toast(m) {
  var t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 3400);
}
function vd(v, long) {
  var m = { ok: ['check', 'Working well'], check: ['alert', 'Needs a look'], poor: ['alert', 'Under-performing'], nodata: ['info', 'Not enough data'], na: ['info', 'No check'] }[v] || ['info', ''];
  return '<span class="vd ' + v + '">' + ic(m[0]) + esc(long === false ? '' : m[1]) + '</span>';
}
function ring(p, size, label, sub) {
  size = size || 84; var r = size / 2 - 7, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, p || 0));
  return '<svg class="ringsvg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(label || 'Progress') + ': ' + Math.round(v) + ' percent"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="7"/><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + (c * v / 100).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="ringtxt" style="font-size:' + Math.round(size / (v >= 99.5 ? 5.4 : 4.2)) + 'px">' + Math.round(v) + '%</text></svg>';
}
function hbars(rows, colors, fmtv) {
  var mx = rows.reduce(function (m, r) { return Math.max(m, r.v || 0); }, 0) || 1;
  return '<div class="hb">' + rows.map(function (r, i) {
    return '<div class="hbr"><span class="nm">' + esc(r.n) + '</span><span class="hbt" aria-hidden="true"><i style="width:' + Math.max(1.5, (r.v || 0) / mx * 100).toFixed(1) + '%;background:' + (r.c || (colors && colors[i % colors.length]) || 'var(--c1)') + '"></i></span><span class="vl">' + esc(fmtv ? fmtv(r.v, r) : fmt(r.v, 1)) + '</span></div>';
  }).join('') + '</div>';
}
var SERIES = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)'];

/* ---------- persistence ---------- */
function payload() { return { v: 2, a: state.a, stage: state.stage, net: state.net, bills: state.bills }; }
function save() {
  state.ver++;
  if (state.user) { STORE.save(payload(), 500); state.saved = state.user.demo ? 'demo' : 'saving'; clearTimeout(save.t); save.t = setTimeout(function () { state.saved = state.user && state.user.demo ? 'demo' : 'saved'; var el = document.getElementById('syncnote'); if (el) el.textContent = syncText(); }, 900); }
}
function syncText() {
  if (!state.user) return '';
  if (state.user.demo) return 'Sample data. Changes are not stored.';
  var s = STORE.status(); return s.hasDb && s.db === 'ok' ? 'Saved on this device and in your account' : 'Saved on this device' + (s.hasDb ? ' (account sync pending)' : '');
}
function loadWs(data) {
  data = data || {};
  var a = data.a && typeof data.a === 'object' ? data.a : {};
  try { a = F.prune(JSON.parse(JSON.stringify(a))); } catch (e) { a = {}; }
  state.a = a; state.stage = typeof data.stage === 'string' ? data.stage : 'about';
  state.net = data.net ? NET.clean(data.net) : null;
  state.bills = Array.isArray(data.bills) ? data.bills.filter(function (b) { return b && typeof b === 'object'; }).slice(0, 600) : [];
  state.hint = {}; state.msg = ''; state.room = ''; state.pm = { sel: '', lens: 'utility', add: false, tpl: false, conn: null, cat: '' };
  state.au = { step: 0, mode: 'paste', draft: null, text: '', msg: '', err: '', busy: false, fuelText: '' };
  state.rp = { sel: '', view: 'summary', master: null, msg: '' }; state.au = { step: 'bills', mode: 'paste', draft: [], text: '', csvText: '', msg: '', err: '', busy: false, fuelText: '' }; state.pm = { sel: '', lens: 'utility', add: false, tpl: false, conn: null, cat: '', confirm: '', blank: false }; state.cm = { open: '' }; state.dash = null; state.ver++;
}

/* ---------- progress through the data rooms ---------- */
var ROOMS = [
  { id: 'company', name: 'Company and operations', desc: 'Who you are, what you make and where.', icon: 'plant', stages: ['about', 'company', 'industry', 'ops'] },
  { id: 'goal', name: 'What you need to report', desc: 'The reports and rules that apply to you.', icon: 'report', stages: ['goal', 'details'] },
  { id: 'energy', name: 'Energy, fuels and production', desc: 'Fuel, electricity, refrigerants and output.', icon: 'bolt', stages: ['data'] },
  { id: 'chain', name: 'Value chain and extras', desc: 'Scope 3, targets, risks, water, waste and people.', icon: 'truck', stages: ['scope3', 'extra'] },
  { id: 'evidence', name: 'Evidence and review', desc: 'Documents you hold, and who signs off.', icon: 'shield', stages: ['evidence', 'plan'] }
];
function stageProg(id) {
  var a = state.a; if (F.stageComplete(id, a)) return 1;
  var r = F.reachable(id, a), qs = r.shown.filter(function (q) { return q.type !== 'note'; });
  if (!qs.length) return 0;
  return Math.min(0.95, qs.filter(function (q) { return F.isAnswered(q, a); }).length / qs.length);
}
function roomInfo(rm) {
  var vis = VS().map(function (s) { return s.id; }), ids = rm.stages.filter(function (s) { return vis.indexOf(s) >= 0; });
  if (!ids.length) return null;
  var first = stIndex(ids[0]), allowed = first <= allowedIndex(), done = allowed && ids.every(function (s) { return F.stageComplete(s, state.a); });
  var p = ids.reduce(function (s, id) { return s + stageProg(id); }, 0) / ids.length;
  return { rm: rm, ids: ids, allowed: allowed, done: done, p: !allowed ? 0 : done ? 100 : Math.round(p * 100), needs: allowed && !done ? F.reachable(ids.filter(function (s) { return !F.stageComplete(s, state.a); })[0], state.a).active : null };
}
function progressAll() {
  var rs = ROOMS.map(roomInfo).filter(Boolean), n = rs.length || 1;
  return { rooms: rs, p: Math.round(rs.reduce(function (s, r) { return s + r.p; }, 0) / n), done: rs.filter(function (r) { return r.done; }).length, total: rs.length };
}
function profileDone() { return ['about', 'company', 'industry', 'ops'].every(function (s) { return stIndex(s) < 0 || F.stageComplete(s, state.a); }); }

/* ---------- derived figures (cached until anything is saved) ---------- */
var _dc = { ver: -1, val: null };
function D() {
  if (_dc.val && _dc.ver === state.ver) return _dc.val;
  var a = state.a, v = { a: a, errs: [] };
  v.order = CA.monthOrder(a.c_fy || '31 March');
  v.sum = state.bills.length ? BILLS.summarise(state.bills, v.order) : null;
  v.hasBills = !!(v.sum && v.sum.n > 0); v.hasNet = !!(state.net && state.net.nodes && state.net.nodes.length); v.env = {}; v.an = null; v.screening = null;
  try {
    var rs = NET.resolve(a, state.net, v.sum, { DATA: DATA, convert: convert, FACTORS: FAC, CALC: CA });
    v.inv = rs.inv; v.env = rs.env; v.an = rs.an; v.screening = rs.screening;
    if (rs.err) v.errs.push('Plant analysis: ' + rs.err);
  } catch (e) { v.inv = null; v.errs.push('Inventory: ' + e.message); }
  try { v.gs = CERTS.greenSteel(a, v.inv); v.certs = CERTS.all(a, v.inv, { gs: v.gs, an: v.an, sum: v.sum, inv: v.inv }, F); } catch (e) { v.gs = { ok: false, thresholds: CERTS.GS, flags: [], why: 'Not calculated.' }; v.certs = []; v.errs.push('Certificates: ' + e.message); }
  v.months = v.hasBills ? v.sum.months : (v.inv && v.inv.audit ? v.inv.audit.months : []);
  v.anom = v.hasBills ? BILLS.anomalies(v.sum.months) : [];
  v.prog = progressAll();
  v.cu = cur();
  _dc = { ver: state.ver, val: v };
  return v;
}

/* ---------- navigation ---------- */
var TABS = [['home', 'Home', 'home'], ['data', 'Data', 'data'], ['plant', 'Plant', 'plant'], ['audit', 'Energy audit', 'bolt'], ['reports', 'Reports', 'report'], ['comply', 'Compliance', 'shield']];
function setHash(h) { try { history.replaceState(null, '', '#/' + h); } catch (e) { try { location.hash = '/' + h; } catch (x) { } } }
function go(tab) {
  state.view = 'app'; state.tab = tab; state.menu = false; state.pwForm = false; state.msg = ''; state.dlMsg = ''; state.copyText = '';
  if (tab !== 'data') state.room = '';
  setHash(tab); render(); try { window.scrollTo(0, 0); } catch (e) { }
}
function setView(v) {
  state.menu = false; state.view = v; state.msg = '';
  setHash(v === 'landing' ? 'start' : v === 'auth' ? 'signin' : v === 'app' ? state.tab : v); render(); try { window.scrollTo(0, 0); } catch (e) { }
}
function fromHash() {
  var h = (location.hash || '').replace(/^#\/?/, '');
  if (h === 'library' || h === 'reference') { state.view = 'library'; return; }
  if (h === 'signin') { state.view = state.user ? 'app' : 'auth'; return; }
  var t = TABS.filter(function (x) { return x[0] === h; })[0];
  if (t && state.user) { state.view = 'app'; state.tab = t[0]; return; }
  if (state.user && h !== 'start') { state.view = 'app'; return; }
  state.view = state.user && h === '' ? 'app' : 'landing';
}

/* ---------- starting a session ---------- */
function openSession(info, opts) {
  opts = opts || {};
  state.user = { id: info.id, user: info.user, name: info.name, demo: !!info.demo, secure: info.secure !== false };
  loadWs(info.data);
  state.view = 'app';
  state.tab = (info.demo || profileDone()) ? 'home' : 'data';
  if (!info.demo && !profileDone()) { var first = ROOMS[0]; state.room = first.id; }
  state.saved = info.demo ? 'demo' : 'saved'; state.menu = false;
  setHash(state.tab); render(); try { window.scrollTo(0, 0); } catch (e) { }
}
function signOutNow() {
  var p = STORE.flush();
  Promise.resolve(p).catch(function () { }).then(function () {
    STORE.signOut(); state.user = null; state.a = {}; state.net = null; state.bills = []; state.menu = false; state.pwForm = false;
    state.auth = { mode: 'signin', err: '', busy: false, info: 'You are signed out.', user: '', name: '' };
    state.view = 'landing'; setHash('start'); state.ver++; render();
  });
}

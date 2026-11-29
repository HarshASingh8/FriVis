
/* =====================================================================
   FriVis app: reference library, rendering, events and start-up
   ===================================================================== */
var REFTABS = [['rules', 'Rules register', viewRules], ['guide', 'Question guide', viewGuide], ['gases', 'Gas library', viewGases], ['calculator', 'CO2e calculator', viewCalc], ['coverage', 'Coverage check', viewCoverage], ['issues', 'Open issues', viewIssues]];
function libraryHtml() {
  var t = REFTABS.filter(function (x) { return x[0] === state.refTab; })[0] || REFTABS[0], body;
  try { body = t[2](); } catch (e) { body = '<div class="msg" role="alert">This page could not be drawn. (' + esc(e && e.message) + ')</div>'; }
  return '<header class="hdr"><div class="in"><button type="button" class="brand" data-act="lib-back" aria-label="FriVis, go back"><i></i>FriVis</button><span class="cotag">Reference library</span><span style="flex:1"></span><button type="button" class="btn ghost sm" data-act="lib-back">' + (state.user ? 'Back to your dashboard' : 'Back') + '</button></div></header>'
    + '<main class="page" id="main" tabindex="-1"><div class="sgm" role="group" aria-label="Reference pages" style="flex-wrap:wrap;margin-bottom:18px">' + REFTABS.map(function (x) { return '<button type="button" class="sgb' + (t[0] === x[0] ? ' on' : '') + '" aria-pressed="' + (t[0] === x[0]) + '" data-act="library-tab" data-v="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div><div id="stage-col">' + body + '</div></main>';
}

/* ---------- rendering ---------- */
var _lastKey = '', _lastActive = '';
function viewKey() { return [state.view, state.tab, state.room, state.rp.sel, state.rp.view, state.au.step, state.refTab, state.cm.open, state.pm.lens].join('|'); }
function render() {
  var app = document.getElementById('app'); if (!app) return;
  var key = viewKey(), same = key === _lastKey, y = window.pageYOffset || 0, keep = {};
  Array.prototype.forEach.call(app.querySelectorAll('[data-keep]'), function (el) { keep[el.getAttribute('data-keep')] = [el.scrollLeft, el.scrollTop]; });
  var html;
  try {
    html = state.view === 'landing' ? landingHtml() : state.view === 'auth' ? authHtml() : state.view === 'library' ? libraryHtml() : shellHtml();
  } catch (e) {
    try { console.error(e); } catch (x) { }
    html = '<main class="page"><div class="msg" role="alert">Something went wrong drawing this page: ' + esc(e && e.message) + '. Your data is safe. Reload the page, or open another tab.</div></main>';
  }
  app.innerHTML = html;
  Object.keys(keep).forEach(function (k) { var el = app.querySelector('[data-keep="' + k + '"]'); if (el) { el.scrollLeft = keep[k][0]; el.scrollTop = keep[k][1]; } });
  var f = state.focus || ''; state.focus = '';
  if (f) { var fe = document.getElementById(f); if (fe) { try { fe.focus({ preventScroll: true }); } catch (e) { fe.focus(); } if (fe.setSelectionRange && /^(text|number|search|)$/.test(fe.type || '')) { try { var l = fe.value.length; fe.setSelectionRange(l, l); } catch (e2) { } } } }
  if (same) { try { window.scrollTo(0, y); } catch (e) { } }
  if (state.view === 'app' && state.tab === 'data' && state.room && state.activeId && state.activeId !== _lastActive && same && !state.scrollTo) { var na = document.getElementById('q-' + state.activeId); if (na && na.scrollIntoView) na.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  _lastActive = state.activeId || ''; _lastKey = key;
  if (state.scrollTo) { var st = document.getElementById(state.scrollTo); state.scrollTo = ''; if (st && st.scrollIntoView) st.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
function topOfPage() { try { window.scrollTo(0, 0); } catch (e) { } }

/* ---------- actions ---------- */
function dispatch(act, v, el, ev) {
  switch (act) {
    case 'library': state.menu = false; state.view = 'library'; setHash('library'); render(); topOfPage(); return true;
    case 'library-tab': state.refTab = v; state.menu = false; if (state.view !== 'library') { state.view = 'library'; setHash('library'); } render(); topOfPage(); return true;
    case 'lib-back': setView(state.user ? 'app' : 'landing'); return true;
    case 'to-auth': state.auth.mode = v === 'create' ? 'create' : 'signin'; state.auth.err = ''; state.auth.info = ''; state.menu = false; setView('auth'); return true;
    case 'to-landing': setView('landing'); return true;
    case 'demo': state.menu = false; startDemo(); return true;
    case 'pick-co': state.auth.user = v; state.auth.mode = 'signin'; state.auth.err = ''; state.auth.info = ''; state.view = 'auth'; setHash('signin'); state.focus = 'au-pass'; render(); return true;
    case 'auth-mode': state.auth.mode = v; state.auth.err = ''; state.auth.info = ''; render(); return true;
    case 'menu': state.menu = !state.menu; state.pwForm = false; render(); return true;
    case 'theme': setTheme(v); return true;
    case 'backup': doBackup(); return true;
    case 'pw-form': state.pwForm = !state.pwForm; state.pwMsg = ''; render(); return true;
    case 'signout': signOutNow(); return true;
    case 'tab':
      if (state.view === 'app' && state.tab === v) { if (v === 'data') state.room = ''; else if (v === 'reports') { state.rp.sel = ''; state.rp.view = 'summary'; } else if (v === 'comply') state.cm.open = ''; }
      go(v); return true;
    case 'nav': navTo(el.getAttribute('data-tab'), { room: el.getAttribute('data-room') || '', step: el.getAttribute('data-step'), node: el.getAttribute('data-node') || '', rep: el.getAttribute('data-rep') || '', cert: el.getAttribute('data-cert') || '' }); return true;
    case 'room': state.room = v; state.msg = ''; render(); topOfPage(); if (v) setTimeout(function () { var h = document.getElementById('stage-h'); if (h) h.focus({ preventScroll: true }); }, 0); return true;
    case 'jump': {
      var p = v.split('|'), rm = ROOMS.filter(function (r) { return r.stages.indexOf(p[0]) >= 0; })[0];
      if (rm && stIndex(p[0]) <= allowedIndex()) { state.room = rm.id; state.scrollTo = 'q-' + p[1]; render(); }
      return true;
    }
    case 'use-bills': applyBills(); return true;
  }
  return plantAct(act, v, el) || auditAct(act, v, el) || reportsAct(act, v, el) || complyAct(act, v, el);
}

/* ---------- legacy question controls (reference views and data rooms) ---------- */
function validRows(qn) { var v = state.a[qn.id] || []; return v.every(function (r) { return F.rowOk(qn, r, state.a); }); }
function legacyClick(t) {
  var el = t.closest('[data-pick],[data-ok],[data-addrow],[data-delrow],[data-mxnone],[data-rmfile],[data-ar],[data-hz],[data-gas-row],[data-dscope],[data-dmo],[data-ds3],[data-dcf],[data-drf],[data-dsel]');
  if (!el) return false;
  var d = el.dataset;
  if (d.dscope || d.dmo || d.ds3 || d.dcf || d.drf || d.dsel) { if (DASH.handle(el, state)) render(); return true; }
  if (d.pick) { var p = d.pick.split('|'), qn = F.qById(p[0]), o = F.optionsOf(qn, state.a)[parseInt(p[1], 10)]; if (o && state.a[p[0]] !== o.v) setAnswer(p[0], o.v, 'o-' + p[0] + '-' + p[1]); return true; }
  if (d.ok) {
    var qo = F.qById(d.ok);
    if (qo.type === 'text') { var v = (state.a[qo.id] || '').trim(); if (!v && qo.req !== false) { state.hint[qo.id] = 'Please type an answer.'; render(); return true; } state.hint = {}; setAnswer(qo.id, v, ''); return true; }
    if (qo.type === 'rows') {
      var rows = state.a[qo.id] || [];
      if (!rows.length && qo.req !== false) { state.hint = {}; state.a = F.prune(state.a); render(); return true; }
      if (!rows.length) { state.hint[qo.id] = 'Add at least one line.'; render(); return true; }
      if (!validRows(qo)) { state.hint[qo.id] = 'Fill in every field in each line, or remove lines you do not need. Incomplete lines are left out of the report.'; render(); return true; }
      state.hint = {}; state.a = F.prune(state.a); save(); render(); return true;
    }
    return true;
  }
  if (d.addrow) { var qa = F.qById(d.addrow), cur = (state.a[d.addrow] || [Object.assign({}, qa.rowDefault || {})]).slice(); cur.push(Object.assign({}, qa.rowDefault || {})); quietSet(d.addrow, cur); render(); return true; }
  if (d.delrow) { var pr = d.delrow.split('|'), arr = (state.a[pr[0]] || []).slice(); arr.splice(parseInt(pr[1], 10), 1); quietSet(pr[0], arr.length ? arr : null); state.hint = {}; render(); return true; }
  if ('mxnone' in d) { var qm = F.qById('s3_matrix'), m = Object.assign({}, state.a.s3_matrix || {}); Object.keys(qm.cats).forEach(function (c) { if (!m[c]) m[c] = 'none'; }); setAnswer('s3_matrix', m, ''); return true; }
  if (d.rmfile) { var rf = d.rmfile.split('|'), ev = JSON.parse(JSON.stringify(state.a.ev || {})); if (ev[rf[0]] && ev[rf[0]].files) { ev[rf[0]].files.splice(parseInt(rf[1], 10), 1); quietSet('ev', ev); render(); } return true; }
  if (d.ar) { state.ar = d.ar; render(); return true; }
  if (d.hz) { state.hz = d.hz; render(); return true; }
  if (d.gasRow) { state.gas = d.gasRow; render(); var dd = document.getElementById('detail'); if (dd && dd.scrollIntoView) dd.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return true; }
  return false;
}
function repSet(t, commit) {
  var p = t.dataset.rep.split('|'), qid = p[0], ri = parseInt(p[1], 10), k = p[2], qn = F.qById(qid);
  var arr = (state.a[qid] || [Object.assign({}, qn.rowDefault || {})]).map(function (r) { return Object.assign({}, r); });
  while (arr.length <= ri) arr.push(Object.assign({}, qn.rowDefault || {}));
  var f = qn.fields.filter(function (x) { return x.k === k; })[0];
  if (f.type === 'number') { var n = parseFloat(t.value); if (t.value === '' || !isFinite(n)) delete arr[ri][k]; else arr[ri][k] = n; }
  else if (t.value === '') delete arr[ri][k]; else arr[ri][k] = t.value;
  quietSet(qid, arr);
  if (commit) { state.a = F.prune(state.a); save(); state.focus = t.id; render(); }
}
function legacyInput(t) {
  if (t.matches('input[data-text]')) { var q = F.qById(t.dataset.text); if (q.req === false) quietSet(t.dataset.text, t.value.trim() ? t.value : null); else { state.a[t.dataset.text] = t.value; save(); } return true; }
  if (t.matches('input[data-rep]')) { repSet(t, false); return true; }
  if (t.matches('input[data-num]')) { var n = parseFloat(t.value); quietSet(t.dataset.num, (t.value === '' || !isFinite(n) || n < 0) ? null : n); return true; }
  if (t.matches('input[data-numunit]')) { quietSet(t.dataset.numunit, t.value.trim() ? t.value : null); return true; }
  if (t.matches('input[data-gas]')) { var g = Object.assign({}, state.a.r_refrig_qty || {}), x = parseFloat(t.value); if (t.value === '' || !isFinite(x) || x < 0) delete g[t.dataset.gas]; else g[t.dataset.gas] = x; quietSet('r_refrig_qty', Object.keys(g).length ? g : null); return true; }
  if (t.matches('input[data-mo]')) { var pp = t.dataset.mo.split('|'), i = parseInt(pp[0], 10), arr = (state.a.e_months || []).slice(); for (var z = 0; z < 12; z++) arr[z] = Object.assign({}, arr[z] || {}); var xv = parseFloat(t.value); if (t.value === '' || !isFinite(xv) || xv < 0) delete arr[i][pp[1]]; else arr[i][pp[1]] = xv; quietSet('e_months', arr.some(function (r) { return typeof r.kwh === 'number' || typeof r.cost === 'number'; }) ? arr : null); return true; }
  if (t.id === 'f-qty') { state.qty = t.value; var pos = t.selectionStart; render(); var q2 = document.getElementById('f-qty'); if (q2) { q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (x2) { } } return true; }
  return false;
}
function legacyChange(t) {
  if (t.matches('[data-dash]')) { if (DASH.change(t, state)) render(); return true; }
  if (t.matches('select[data-sel]')) { var qn = F.qById(t.dataset.sel), opts = F.optionsOf(qn, state.a); if (t.value === '') return true; var o = opts[parseInt(t.value, 10)]; if (o && state.a[qn.id] !== o.v) setAnswer(qn.id, o.v, 's-' + qn.id); return true; }
  if (t.matches('select[data-rep]')) { repSet(t, true); return true; }
  if (t.matches('select[data-mx]')) { var m = Object.assign({}, state.a.s3_matrix || {}); if (t.value === '') delete m[t.dataset.mx]; else m[t.dataset.mx] = t.value; setAnswer('s3_matrix', Object.keys(m).length ? m : null, t.id); return true; }
  if (t.matches('select[data-ev]')) { var ev = JSON.parse(JSON.stringify(state.a.ev || {})); ev[t.dataset.ev] = ev[t.dataset.ev] || {}; if (t.value) ev[t.dataset.ev].status = t.value; else delete ev[t.dataset.ev].status; quietSet('ev', ev); return true; }
  if (t.matches('input[data-up]')) { doUpload(t.dataset.up, t.files && t.files[0]); return true; }
  if (t.matches('input[data-multi]')) {
    var p = t.dataset.multi.split('|'), qn2 = F.qById(p[0]), opts2 = F.optionsOf(qn2, state.a), o2 = opts2[parseInt(p[1], 10)];
    var cur = (state.a[qn2.id] || []).slice(), i = cur.indexOf(o2.v);
    if (t.checked) { if (i < 0) cur.push(o2.v); if (o2.ex) cur = [o2.v]; else cur = cur.filter(function (x) { var oo = opts2.filter(function (y) { return y.v === x; })[0]; return !(oo && oo.ex); }); }
    else if (i >= 0) cur.splice(i, 1);
    if (cur.length) setAnswer(qn2.id, cur, t.id);
    else { var nx = JSON.parse(JSON.stringify(state.a)); delete nx[qn2.id]; state.a = F.prune(nx); state.hint = {}; state.msg = ''; state.focus = t.id; save(); render(); }
    return true;
  }
  if (t.id === 'f-gas') { state.gas = t.value; render(); return true; }
  if (t.id === 'f-unit') { state.unit = t.value; render(); return true; }
  return false;
}

/* ---------- listeners ---------- */
function safely(fn) { try { return fn(); } catch (e) { try { console.error(e); } catch (x) { } toast('Something went wrong: ' + (e && e.message ? e.message : 'unknown error') + '. Your data is safe.'); return true; } }
document.addEventListener('click', function (e) {
  safely(function () {
    var t = e.target; if (!t || !t.closest) return;
    var actEl = t.closest('[data-act]');
    if (state.menu && !t.closest('.acct')) { state.menu = false; if (!actEl) { render(); return; } }
    if (actEl) {
      if (actEl.disabled || actEl.getAttribute('aria-disabled') === 'true') return;
      if (actEl.tagName === 'A') e.preventDefault();
      if (dispatch(actEl.getAttribute('data-act'), actEl.getAttribute('data-v') || '', actEl, e)) return;
    }
    legacyClick(t);
  });
});
document.addEventListener('keydown', function (e) {
  safely(function () {
    var t = e.target; if (!t || !t.matches) return;
    if (e.key === 'Escape' && state.menu) { state.menu = false; state.focus = ''; render(); var av = document.querySelector('.avatar'); if (av) av.focus(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && t.matches('g[data-act], tr[data-gas-row]')) { e.preventDefault(); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
    if (e.key === 'Enter' && t.matches('input[data-text]')) { e.preventDefault(); var b = document.querySelector('[data-ok="' + t.dataset.text + '"]'); if (b) b.click(); }
  });
});
function onField(e, type) {
  safely(function () {
    var t = e.target; if (!t || !t.matches) return;
    if (type === 'change' && t.matches('input[data-restore]')) { doRestore(t.files && t.files[0]); try { t.value = ''; } catch (x) { } return; }
    if (type === 'change' && t.type === 'file' && auditFile(t)) { try { t.value = ''; } catch (x) { } return; }
    if (plantChange(t, type) || auditChange(t, type) || reportsChange(t, type) || complyChange(t, type)) return;
    if (type === 'input') legacyInput(t); else legacyChange(t);
  });
}
document.addEventListener('input', function (e) { onField(e, 'input'); });
document.addEventListener('change', function (e) { onField(e, 'change'); });
document.addEventListener('submit', function (e) {
  var f = e.target; if (!f || !f.matches) return;
  var k = f.getAttribute('data-form'); if (!k) return;
  e.preventDefault();
  safely(function () { if (k === 'auth') doAuth(f); else if (k === 'pw') doChangePw(f); });
});
function showTip(e) { var t = e.target && e.target.closest ? e.target.closest('[data-tip]') : null; if (!t) return; var box = t.closest('.dmod') || t.closest('.dchart'); var tb = box && box.querySelector('.dtip'); if (tb) tb.textContent = t.dataset.tip; }
document.addEventListener('mouseover', showTip); document.addEventListener('focusin', showTip);
document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.matches && d.matches('details.ref')) { state.refOpen[d.dataset.refid] = d.open; } }, true);
window.addEventListener('hashchange', function () { fromHash(); render(); });
function flushNow() { try { var p = STORE.flush(); if (p && p.catch) p.catch(function () { }); } catch (e) { } }
window.addEventListener('pagehide', flushNow);
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushNow(); });

/* ---------- start-up ---------- */
function boot() {
  var loc = null, ses = null;
  try { loc = window.localStorage; loc.getItem('frivis-probe'); } catch (e) { loc = null; }
  try { ses = window.sessionStorage; ses.getItem('frivis-probe'); } catch (e) { ses = null; }
  try { var th = loc && loc.getItem('frivis-theme'); if (th) { state.theme = th; document.documentElement.setAttribute('data-theme', th); } } catch (e) { }
  STORE.init({ local: loc, session: ses, onRemote: function (n) { if (state.view === 'auth' || state.view === 'landing') render(); } });
  fromHash(); render();
  STORE.resume().then(function (info) {
    if (!info) return;
    openSession(info); fromHash(); render();
  }, function () { });
  try {
    if (typeof claude !== 'undefined' && claude && claude.use) {
      var again = function () { if (state.view === 'app' && state.tab === 'audit' && state.au.mode === 'photo') render(); };
      claude.use('downloads').then(function (ns) { if (ns) state.dl = ns; }, function () { });
      claude.use('sample').then(function (ns) { if (ns) { state.sample = ns; again(); } }, function () { });
      claude.use('assets').then(function (ns) { if (ns) { state.assets = ns; } }, function () { });
      Promise.all([claude.use('db'), claude.use('user')]).then(function (r) {
        var db = r[0], u = r[1]; if (!db || !u) return;
        return Promise.resolve(u.id()).then(function (uid) {
          if (!uid) return;
          state.db = db; STORE.attachDb(db, uid);
          return STORE.pull().then(function () { if (state.view === 'auth' || state.view === 'landing') render(); });
        });
      }).catch(function () { });
    }
  } catch (e) { }
}
boot();
})();


/* =====================================================================
   FriVis app: Data tab (rooms of questions)
   ===================================================================== */
function billsStatusHtml(d) {
  if (!state.bills.length) return '<div class="panel" style="flex-direction:row;align-items:center;gap:16px"><div class="ti" style="width:44px;height:44px;border-radius:12px;background:var(--acc-bg);color:var(--accent);display:grid;place-items:center">' + ic('camera') + '</div><div style="flex:1"><div class="t1" style="font-weight:600">Electricity and diesel bills</div><div class="muted small">Paste or photograph your bills. FriVis shows what it reads and you confirm it. This is the fastest way to fill the monthly figures.</div></div><button type="button" class="btn sm" data-act="nav" data-tab="audit" data-step="0">Add bills</button></div>';
  var s = d.sum;
  return '<div class="panel" style="flex-direction:row;align-items:center;gap:16px"><div class="ti" style="width:44px;height:44px;border-radius:12px;background:var(--ok-bg);color:var(--ok);display:grid;place-items:center">' + ic('check') + '</div><div style="flex:1"><div class="t1" style="font-weight:600">' + plural(state.bills.length, 'bill') + ' loaded' + (s ? ', ' + s.n + ' of 12 months' : '') + '</div><div class="muted small">' + (s && s.n ? energy(s.kwh) + ' so far. ' : '') + 'Use them to fill the monthly electricity table and the annual figures below.</div></div><button type="button" class="btn ghost sm" data-act="use-bills">Use in my data</button><button type="button" class="btn sm" data-act="nav" data-tab="audit" data-step="0">Open bills</button></div>';
}
function dataHtml() {
  if (state.room) return roomHtml(state.room);
  var d = D(), P = d.prog, h = '<div class="ltitle">Your data</div><p class="sub">Answer in any order that suits you, one room at a time. Each room opens the next questions as you go, and FriVis only asks what your earlier answers make relevant.</p>';
  h += '<div class="panel" style="margin-top:18px;flex-direction:row;align-items:center;gap:20px"><span style="color:var(--accent)">' + ring(P.p, 84, 'Data complete') + '</span><div><div class="t1" style="font-weight:600;font-size:18px">' + P.done + ' of ' + P.total + ' rooms finished</div><div class="muted small">' + (P.done === P.total ? 'Everything FriVis asks for is answered. You can still change any answer.' : 'Finish them all and every report reaches its fullest form.') + '</div></div></div>';
  h += '<div class="sect"><div class="rooms">' + P.rooms.map(function (r) {
    var col = r.done ? 'var(--ok)' : r.allowed ? 'var(--accent)' : 'var(--none)';
    return '<button type="button" class="room" data-act="room" data-v="' + r.rm.id + '"' + (r.allowed ? '' : ' disabled aria-disabled="true"') + ' style="' + (r.allowed ? '' : 'opacity:.55;cursor:not-allowed') + '"><span style="color:' + col + '">' + ring(r.done ? 100 : r.p, 62, r.rm.name) + '</span><span><span class="t1">' + esc(r.rm.name) + '</span><br><span class="t2">' + (r.allowed ? esc(r.rm.desc) : 'Finish the earlier rooms first.') + '</span></span></button>';
  }).join('') + '</div></div>';
  h += '<div class="sect"><h3>Other ways to give data</h3><div class="cols"><button type="button" class="tile c4" data-act="nav" data-tab="audit" data-step="0"><div class="ti">' + ic('camera') + '</div><div class="t1" style="font-weight:600">Electricity and diesel bills</div><div class="ts">' + (state.bills.length ? plural(state.bills.length, 'bill') + ' loaded' : 'Paste, photograph or import') + '</div></button><button type="button" class="tile c4" data-act="nav" data-tab="plant"><div class="ti">' + ic('plant') + '</div><div class="t1" style="font-weight:600">Plant map</div><div class="ts">' + (d.hasNet ? plural(state.net.nodes.length, 'item') + ' on the map' : 'Draw your utilities and process') + '</div></button><button type="button" class="tile c4" data-act="library-tab" data-v="guide"><div class="ti">' + ic('book') + '</div><div class="t1" style="font-weight:600">Question guide</div><div class="ts">What every question means and where to find the answer</div></button></div></div>';
  return h;
}
function answersHtml() {
  var a = state.a, h = '', any = false;
  VS().forEach(function (s) {
    if (s.id === 'report') return;
    var items = F.questionsFor(s.id, a).filter(function (q) { return q.type !== 'note' && F.validValue(q, a) && (q.type !== 'text' || (a[q.id] || '').trim()); });
    if (!items.length) return; any = true;
    h += '<h4>' + esc(s.name) + '</h4>' + items.map(function (q) { return '<button type="button" data-act="jump" data-v="' + s.id + '|' + q.id + '"><span class="tl">' + esc((q.label || '').replace(/\?$/, '')) + '</span><span class="tv">' + esc(F.labelOf(q, a) || '') + '</span></button>'; }).join('');
  });
  return '<aside class="trail" aria-label="Your answers"><h3>Your answers</h3>' + (any ? h : '<p class="small muted">Answers appear here as you go. Select one to change it.</p>') + '</aside>';
}
function roomHtml(id) {
  var rm = ROOMS.filter(function (r) { return r.id === id; })[0], info = rm && roomInfo(rm);
  if (!rm || !info) { state.room = ''; return dataHtml(); }
  var a = state.a, vs = VS(), h = '<div class="crumb"><button type="button" class="link" data-act="room" data-v="">All data</button><span aria-hidden="true">/</span><span>' + esc(rm.name) + '</span></div>';
  h += '<div class="row" style="justify-content:space-between;margin-top:8px"><div><div class="ltitle" style="font-size:clamp(24px,4vw,32px)" id="stage-h" tabindex="-1">' + esc(rm.name) + '</div><p class="sub">' + esc(rm.desc) + '</p></div><span style="color:' + (info.done ? 'var(--ok)' : 'var(--accent)') + '">' + ring(info.done ? 100 : info.p, 72, rm.name) + '</span></div>';
  if (state.msg) h += '<div class="msg" role="status" style="margin-top:12px">' + esc(state.msg) + '</div>';
  var main = '', active = '';
  info.ids.forEach(function (sid) {
    var st = vs[stIndex(sid)]; if (!st) return;
    if (stIndex(sid) > allowedIndex()) { main += '<div class="msg">Finish the questions above first. ' + esc(st.name) + ' opens after that.</div>'; return; }
    var r = F.reachable(sid, a);
    main += '<div class="stagehead" style="margin-top:6px"><h3>' + esc(st.name) + '</h3><p class="help muted small">' + esc(st.intro) + '</p></div>';
    if (sid === 'plan') main += guidelinesHtml();
    if (sid === 'data') main += billsStatusHtml(D());
    if (r.active && !active) active = r.active.id;
    main += r.shown.map(function (q) { return qHtml(q, r.active && q.id === r.active.id); }).join('');
  });
  state.activeId = active;
  var idx = ROOMS.map(function (r) { return roomInfo(r); }).filter(Boolean), pos = idx.map(function (x) { return x.rm.id; }).indexOf(id), nxt = idx[pos + 1];
  if (info.done) main += '<div class="panel" style="flex-direction:row;align-items:center;gap:14px;flex-wrap:wrap"><span style="color:var(--ok)">' + ic('check') + '</span><div style="flex:1"><div class="t1" style="font-weight:600">This room is finished</div><div class="muted small">You can change any answer above or in the list on the right, and everything that depends on it updates.</div></div>' + (nxt && nxt.allowed ? '<button type="button" class="btn" data-act="room" data-v="' + nxt.rm.id + '">Next: ' + esc(nxt.rm.name) + '</button>' : '<button type="button" class="btn" data-act="tab" data-v="home">See your dashboard</button>') + '</div>';
  else main += '<p class="tiny muted">Answer the highlighted question to continue. If you do not have an answer, the reference under each question says what to do.</p>';
  h += '<div class="layout" style="margin-top:14px"><div class="col" id="stage-col">' + main + '</div>' + answersHtml() + '</div>';
  return h;
}

/* ---------- bills into the answers: explicit, and said out loud ---------- */
function applyBills() {
  var d = D(); if (!d.sum || !d.sum.n) { toast('There are no confirmed bills to use yet.'); return; }
  var next = JSON.parse(JSON.stringify(state.a)), did = [];
  var rows = BILLS.toMonthRows(d.sum), old = next.e_months || [];
  next.e_months = rows.map(function (r, i) { var o = old[i] || {}; var m = {}; if (r.kwh != null) m.kwh = r.kwh; else if (o.kwh != null) m.kwh = o.kwh; if (r.cost != null) m.cost = r.cost; else if (o.cost != null) m.cost = o.cost; return m; });
  did.push('monthly electricity (' + d.sum.n + ' months)');
  if (d.sum.n >= 12 && !(next.d_elec && next.d_elec.length)) { next.d_elec_have = 'yes'; next.d_elec = [{ site: '', mode: 'qty', qty: Math.round(d.sum.kwh), unit: 'kWh', basis: 'Measured (meters or bills)' }]; did.push('annual electricity ' + fmt(d.sum.kwh, 0) + ' kWh'); }
  else if (d.sum.n >= 12 && next.d_elec && next.d_elec.length) { /* the person already gave an annual figure: not overwritten */ }
  if (d.sum.dg && d.sum.dg.litres > 0) {
    var has = (next.d_fuels || []).some(function (r) { return r.fuel === 'diesel' && r.use === 'stationary'; });
    if (!has) { next.d_fuels_have = 'yes'; next.d_fuels = (next.d_fuels || []).concat([{ fuel: 'diesel', use: 'stationary', unit: 'litre', mode: 'qty', qty: Math.round(d.sum.dg.litres), basis: 'From purchase records' }]); did.push('diesel for the generator ' + fmt(d.sum.dg.litres, 0) + ' litres'); }
  }
  state.a = F.prune(next); save(); render();
  toast('Added to your data: ' + did.join('; ') + '.');
}

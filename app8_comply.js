
/* =====================================================================
   FriVis app: Compliance tab. Certificates and filing packs, each with a
   checklist of what you have and what you still need.
   ===================================================================== */
var CM_STATUS = { ready: ['ok', 'Pack ready to review'], partial: ['check', 'Partly ready'], start: ['nodata', 'Just starting'] };
var CM_ITEM = { have: ['✓', 'Have it', 'have'], part: ['!', 'Partly', 'part'], need: ['×', 'Needed', 'need'], yours: ['→', 'Your action', 'yours'] };
function cmOpen(d) { var c = state.cm.open; if (d.certs.some(function (x) { return x.id === c; })) return c; return d.certs.length ? d.certs[0].id : ''; }
function packTile(p, on) {
  var st = CM_STATUS[p.status] || CM_STATUS.start;
  return '<button type="button" class="rcard" data-act="cm-open" data-v="' + esc(p.id) + '" aria-pressed="' + on + '" style="text-align:left;border:0;cursor:pointer;color:inherit;font:inherit;' + (on ? 'outline:3px solid var(--accent);' : '') + '"><div class="row" style="justify-content:space-between;align-items:flex-start"><h4>' + esc(p.title) + '</h4>' + '<span style="color:' + (st[0] === 'ok' ? 'var(--ok)' : st[0] === 'check' ? 'var(--warn)' : 'var(--accent)') + '">' + ring(p.pct, 56, p.title + ' readiness') + '</span>' + '</div><span class="vd ' + st[0] + '">' + ic(st[0] === 'ok' ? 'check' : st[0] === 'check' ? 'alert' : 'info') + esc(st[1]) + '</span><span class="small muted">' + esc(p.body) + '</span></button>';
}
function gaugeHtml(gs) {
  var max = Math.max(3, gs.ok ? gs.intensity * 1.15 : 0), T = gs.thresholds;
  function pc(x) { return Math.min(100, x / max * 100); }
  var h = '<div class="bands" role="img" aria-label="' + (gs.ok ? 'Intensity ' + fmt(gs.intensity, 2) + ' tonnes of CO2e per tonne of steel. ' + esc(gs.rating) : 'Intensity not calculated') + '">';
  h += '<span class="bd" style="left:0;width:' + pc(T.five) + '%;background:var(--ok);border-radius:7px 0 0 7px"></span><span class="bd" style="left:' + pc(T.five) + '%;width:' + (pc(T.four) - pc(T.five)) + '%;background:var(--ok);opacity:.55"></span><span class="bd" style="left:' + pc(T.four) + '%;width:' + (pc(T.three) - pc(T.four)) + '%;background:var(--warn)"></span><span class="bd" style="left:' + pc(T.three) + '%;width:' + (100 - pc(T.three)) + '%;background:var(--bad);border-radius:0 7px 7px 0;opacity:.8"></span>';
  if (gs.ok) h += '<span class="mk" style="left:calc(' + pc(gs.intensity) + '% - 1px)"><b>' + fmt(gs.intensity, 2) + '</b></span>';
  h += '</div><div class="bandl"><span>0</span><span>5-star below ' + T.five + '</span><span>4-star below ' + T.four + '</span><span>3-star up to ' + T.three + '</span><span>Not eligible above</span></div>';
  return h;
}
function greenSteelPanel(d) {
  var gs = d.gs, a = state.a, unit = String(a.d_prod_unit || ''), tonneOk = /tonne|\bton|\bt\b|tfs|mt/i.test(unit) && typeof a.d_prod_qty === 'number' && a.d_prod_qty > 0;
  var h = '<div class="panel"><h3>Green steel rating, self-assessed</h3><p class="small">The taxonomy rates steel by tonnes of CO2e per tonne of finished steel. FriVis divides your Scope 1 and 2, plus the upstream figure you give, by your tonnes, and places the result on the bands. It does not issue or verify a rating.</p>';
  if (gs.ok) {
    h += '<div class="row" style="justify-content:space-between;align-items:flex-end;flex-wrap:wrap"><div><div class="tl small muted">Your intensity</div><div style="font-size:34px;font-weight:800;letter-spacing:-.03em">' + fmt(gs.intensity, 2) + '<small style="font-size:16px;font-weight:500"> tCO2e per tonne</small></div></div><div><span class="vd ' + (gs.stars >= 4 ? 'ok' : gs.stars === 3 ? 'check' : 'poor') + '">' + ic(gs.stars >= 3 ? 'check' : 'alert') + esc(gs.rating) + '</span></div></div>' + gaugeHtml(gs);
    h += '<div class="mrow"><span>Direct (Scope 1)</span><b>' + fmt(gs.parts.s1, 2) + '</b></div><div class="mrow"><span>Electricity (Scope 2, location-based)</span><b>' + fmt(gs.parts.s2, 2) + '</b></div><div class="mrow"><span>Upstream materials you entered</span><b>' + (gs.parts.s3 ? fmt(gs.parts.s3, 2) : 'None entered') + '</b></div><div class="mrow"><span>Tonnes of finished steel used</span><b>' + fmt(gs.tfs, 0) + '</b></div>';
    if (gs.next) h += '<p class="small">' + (gs.stars === 0 ? 'To qualify at the 3-star level' : 'To reach ' + gs.next.stars + ' stars') + ', cut about ' + fmt(gs.next.cut, 2) + ' tCO2e per tonne (' + fmt(gs.next.pct, 0) + '% of your current figure).</p>';
  } else h += '<div class="msg" role="status">' + esc(gs.why) + '</div>';
  (gs.flags || []).forEach(function (f) { h += '<div class="msg" role="status">' + esc(f) + '</div>'; });
  h += '<div class="fgrid">';
  if (!tonneOk) h += '<div class="ctlv"><label for="cm-tfs">Tonnes of finished steel made in the year</label><input id="cm-tfs" type="number" min="0" step="any" inputmode="decimal" data-cm="cert_tfs" value="' + (typeof a.cert_tfs === 'number' ? esc(String(a.cert_tfs)) : '') + '"><span class="refn">Your production figure is not in tonnes, so enter the tonnes here.</span></div>';
  h += '<div class="ctlv"><label for="cm-s3">Upstream emissions of raw materials, tCO2e for the year</label><input id="cm-s3" type="number" min="0" step="any" inputmode="decimal" data-cm="cert_s3" value="' + (typeof a.cert_s3 === 'number' ? esc(String(a.cert_s3)) : '') + '"><span class="refn">Iron ore, coking coal, scrap, ferro-alloys and fluxes, from supplier data or published factors. Leave blank if unknown, and the result is lower than the truth.</span></div></div></div>';
  return h;
}
function packDetail(p, d) {
  var st = CM_STATUS[p.status] || CM_STATUS.start;
  var h = '<div class="panel"><div class="row" style="justify-content:space-between;align-items:center"><div><h3 style="justify-content:flex-start">' + esc(p.title) + '</h3><div class="small muted">' + esc(p.body) + '</div></div><div style="display:flex;gap:10px;align-items:center">' + '<span style="color:' + (st[0] === 'ok' ? 'var(--ok)' : st[0] === 'check' ? 'var(--warn)' : 'var(--accent)') + '">' + ring(p.pct, 64, p.title + ' readiness') + '</span>' + '<span class="vd ' + st[0] + '">' + ic(st[0] === 'ok' ? 'check' : st[0] === 'check' ? 'alert' : 'info') + esc(st[1]) + '</span></div></div>';
  h += '<ul class="cl">' + p.items.map(function (it) { var c = CM_ITEM[it.st] || CM_ITEM.need; return '<li><span class="ci2 ' + c[2] + '" aria-hidden="true">' + c[0] + '</span><div><div class="t1">' + esc(it.t) + ' <span class="small muted">· ' + c[1] + '</span></div>' + (it.note ? '<div class="t2">' + esc(it.note) + '</div>' : '') + '</div></li>'; }).join('') + '</ul>';
  if (p.note) h += '<div class="msg">' + esc(p.note) + '</div>';
  h += '<div class="row"><button type="button" class="btn" data-act="cm-pdf" data-v="' + esc(p.id) + '">' + ic('pdf') + ' Download checklist (PDF)</button><button type="button" class="btn ghost" data-act="tab" data-v="data">Add data</button></div>';
  if (state.dlMsg) h += '<div class="okm" role="status">' + esc(state.dlMsg) + '</div>';
  return h + '</div>';
}
function complyHtml() {
  var d = D(), sel = cmOpen(d), h = '<div class="ltitle">Compliance and certificates</div><p class="sub">Packs for the certificates and filings your buyers, regulators and lenders ask about. Each shows what you already have and what to collect. FriVis prepares the evidence; it does not certify, verify or file anything.</p>';
  if (!d.certs.length) return h + '<div class="msg">The packs could not be built from the current data.</div>';
  var p = d.certs.filter(function (x) { return x.id === sel; })[0];
  h += '<div class="rcat" style="margin-top:14px">' + d.certs.map(function (x) { return packTile(x, x.id === sel); }).join('') + '</div>';
  h += '<div class="sect">' + packDetail(p, d) + (sel === 'greensteel' ? greenSteelPanel(d) : '') + '</div>';
  return h;
}

/* a minimal report object so a pack can be written as a PDF */
function packRep(p, d) {
  var blocks = [{ t: 'p', text: p.body + '. Readiness from your data: ' + p.pct + '%.' }, { t: 'note', text: p.note || 'FriVis prepares the evidence. It does not certify, verify or file anything.' }];
  var secs = [{ id: 'status', title: 'Where you stand', blocks: blocks }];
  secs.push({ id: 'list', title: 'Checklist', blocks: [{ t: 'table', head: ['Item', 'Status', 'What to provide or do'], rows: p.items.map(function (it) { return [it.t, (CM_ITEM[it.st] || CM_ITEM.need)[1], it.note || '']; }) }] });
  if (p.id === 'greensteel' && d.gs && d.gs.ok) {
    var gs = d.gs;
    secs.push({ id: 'gs', title: 'Self-assessed intensity', blocks: [{ t: 'kv', rows: [['Intensity', fmt(gs.intensity, 2) + ' tCO2e per tonne of steel'], ['Rating on these figures', gs.rating], ['Direct (Scope 1)', fmt(gs.parts.s1, 2)], ['Electricity (Scope 2)', fmt(gs.parts.s2, 2)], ['Upstream you entered', gs.parts.s3 ? fmt(gs.parts.s3, 2) : 'none'], ['Tonnes of steel', fmt(gs.tfs, 0)]] }].concat((gs.flags || []).map(function (f) { return { t: 'note', text: f }; })) });
  }
  return { title: p.title + ': ' + (state.a.c_name || 'your company'), company: state.a.c_name || 'Your company', period: state.a.g_period || 'not set', generated: F.CHECKED, sections: secs };
}
function complyAct(act, v) {
  if (act === 'cm-open') { state.cm.open = v; state.dlMsg = ''; render(); return true; }
  if (act === 'cm-pdf') {
    var d = D(), p = d.certs.filter(function (x) { return x.id === v; })[0]; if (!p) return true;
    var out; try { out = PDFW.build(packRep(p, d)); } catch (e) { state.dlMsg = 'The PDF could not be built: ' + e.message; render(); return true; }
    var name = 'frivis-' + slug(state.a.c_name) + '-' + slug(p.id) + '-checklist.pdf';
    state.dlMsg = ''; saveFile(name, new Blob([out.bytes], { type: 'application/pdf' }), 'application/pdf', 'Saved ' + name + '.'); return true;
  }
  return false;
}
function complyChange(el, type) {
  var k = el.getAttribute('data-cm'); if (k == null) return false;
  if (type === 'change') {
    var n = el.value.trim() === '' ? null : num0(el.value);
    quietSet(k, n); state.focus = el.id; render();
  }
  return true;
}

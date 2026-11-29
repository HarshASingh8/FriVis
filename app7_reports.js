
/* =====================================================================
   FriVis app: Reports tab. What can be made from your data, how complete
   each report is, a preview, and downloads.
   ===================================================================== */
var _rc = { ver: -1, items: null };
function repCards() {
  if (_rc.ver === state.ver && _rc.items) return _rc.items;
  var items = F.REPORT_OPTIONS.filter(function (o) { return o.v !== 'master'; }).map(function (o) {
    var r = null, err = '';
    try { r = repSel(o.v); } catch (e) { err = e.message; }
    var t = r ? r.tally : null, rel = t ? t.done + t.estimate + t.gap + t.notcalc : 0;
    return { v: o.v, label: o.label, desc: o.desc, rep: r, err: err, rel: rel, reach: r ? r.reach : 0, tally: t, actions: r ? (r.actions || []).length : 0 };
  });
  _rc = { ver: state.ver, items: items }; return items;
}
function repStatus(c) {
  if (c.err) return ['nodata', 'Not built', 'The report could not be built from the current answers.'];
  if (!c.rel) return ['na', 'Information only', 'A screening report: it says whether a rule reaches you and what to do.'];
  if (c.reach >= 80) return ['ok', 'Ready as a draft', c.tally.done + c.tally.estimate + ' of ' + c.rel + ' components are quantified.'];
  if (c.reach >= 35) return ['check', 'Partly ready', c.tally.done + c.tally.estimate + ' of ' + c.rel + ' components are quantified. The rest are listed with what to submit.'];
  return ['nodata', 'Needs data', 'Only ' + (c.tally.done + c.tally.estimate) + ' of ' + c.rel + ' components are quantified. Add data to make it useful.'];
}
function repCardHtml(c, mainPart) {
  var st = repStatus(c), pdfOk = !c.err;
  return '<div class="rcard"><h4>' + esc(c.label) + '</h4><div class="row" style="gap:8px">' + '<span class="vd ' + (st[0] === 'na' ? 'nodata' : st[0]) + '">' + ic(st[0] === 'ok' ? 'check' : st[0] === 'check' ? 'alert' : 'info') + esc(st[1]) + '</span>' + (mainPart === c.v ? '<span class="vd nodata">Your main report</span>' : '') + '</div><p class="small muted">' + esc(c.desc) + '</p><p class="small">' + esc(st[2]) + '</p>'
    + (c.rel ? '<div class="meter" role="img" aria-label="' + c.reach + ' percent quantified" style="height:8px;border-radius:99px;background:var(--none-bg);overflow:hidden"><i style="display:block;height:100%;width:' + c.reach + '%;background:var(--accent)"></i></div>' : '')
    + '<div class="row"><button type="button" class="btn sm" data-act="rp-open" data-v="' + c.v + '"' + (c.err ? ' disabled' : '') + '>Open</button><button type="button" class="btn ghost sm" data-act="rp-pdf" data-v="' + c.v + '"' + (pdfOk ? '' : ' disabled') + '>' + ic('pdf') + ' PDF</button></div></div>';
}
function masterPanel(items) {
  var rp = state.rp, sel = rp.master || items.filter(function (c) { return c.rel && c.reach >= 35; }).map(function (c) { return c.v; });
  if (!sel.length) sel = ['ghg'];
  var names = F.PART_NAMES;
  return '<div class="panel"><h3>Combine reports into one</h3><div class="hint2">Tick the parts to put in one document, for example for a buyer, a lender or your board.</div><div class="fgrid">' + Object.keys(names).map(function (k) { return '<label class="chk"><input type="checkbox" data-rp-master="' + k + '"' + (sel.indexOf(k) >= 0 ? ' checked' : '') + '><span>' + esc(names[k]) + '</span></label>'; }).join('') + '</div><div class="row"><button type="button" class="btn" data-act="rp-open" data-v="master">Open the combined report</button><button type="button" class="btn ghost" data-act="rp-pdf" data-v="master">' + ic('pdf') + ' PDF</button></div></div>';
}
function reportsListHtml() {
  var d = D(), items = repCards(), main = state.a.g_report, ready = items.filter(function (c) { return c.rel && c.reach >= 35; }).sort(function (a, b) { return b.reach - a.reach; });
  var h = '<div class="ltitle">Reports</div><p class="sub">Everything FriVis can make from the data you have given, and how complete each report is today. Add data and the figures here move.</p>';
  h += '<div class="tiles"><div class="tile"><div class="tl">Reports available</div><div class="tv">' + items.filter(function (c) { return !c.err; }).length + '</div><div class="ts">Each one is a draft you can open or download</div></div><div class="tile"><div class="tl">Ready or partly ready</div><div class="tv">' + ready.length + '</div><div class="ts">' + (ready.length ? esc(ready.slice(0, 2).map(function (c) { return c.label.split(' (')[0]; }).join('; ')) : 'Add your data to start') + '</div></div><div class="tile"><div class="tl">Questions answered</div><div class="tv">' + d.prog.p + '<small>%</small></div><div class="ts"><button type="button" class="link" data-act="tab" data-v="data">Add more data</button></div></div></div>';
  if (ready.length) h += '<div class="sect"><h3>Suggested for you</h3><div class="rcat">' + ready.slice(0, 3).map(function (c) { return repCardHtml(c, main); }).join('') + '</div></div>';
  var rest = items.filter(function (c) { return ready.indexOf(c) < 0; });
  if (rest.length) h += '<div class="sect"><h3>' + (ready.length ? 'Other reports' : 'All reports') + '</h3><div class="rcat">' + rest.map(function (c) { return repCardHtml(c, main); }).join('') + '</div></div>';
  h += '<div class="sect">' + masterPanel(items) + '</div>';
  h += '<div class="sect"><h3>Certificates and filing packs</h3><div class="panel"><p class="small">Green steel certificate, ISO 50001, ISO 14064, CBAM, CCTS and BRSR packs are built from the same data, with a checklist of what you still need.</p><div class="row"><button type="button" class="btn ghost" data-act="tab" data-v="comply">Open Compliance</button></div></div></div>';
  if (state.dlMsg) h += '<div class="okm" role="status">' + esc(state.dlMsg) + '</div>';
  return h;
}
function repDetailHtml() {
  var rp = state.rp, sel = rp.sel, rep, err = '';
  try { rep = repSel(sel); } catch (e) { err = e.message; }
  var h = '<div class="crumb"><button type="button" class="btn ghost sm" data-act="rp-back">' + ic('chev', 'flip') + ' All reports</button></div>';
  if (err) return h + '<div class="msg" role="alert">The report could not be built from these answers. (' + esc(err) + ')</div>';
  var a = state.a, tl = rep.tally, rel = tl.done + tl.estimate + tl.gap + tl.notcalc, view = rp.view || 'summary';
  h += '<div class="ltitle" style="font-size:clamp(24px,4vw,32px)">' + esc(rep.title) + '</div>';
  h += '<div class="msg" role="status"><strong>Generated draft.</strong> Built from your data on ' + esc(rep.generated) + '. It has not been reviewed, approved or assured, and nothing has been filed.</div>';
  if (rel) h += '<div class="panel"><h3>How close is this report to a full one?</h3><div class="meter" role="img" aria-label="' + rep.reach + ' percent of relevant components quantified" style="height:10px;border-radius:99px;background:var(--none-bg);overflow:hidden"><i style="display:block;height:100%;width:' + rep.reach + '%;background:var(--accent)"></i></div><p class="small">' + (tl.done + tl.estimate) + ' of ' + rel + ' relevant components are quantified (' + rep.reach + '%): ' + tl.done + ' from your data, ' + tl.estimate + ' with estimates, ' + tl.gap + ' with no data, ' + tl.notcalc + ' that FriVis cannot calculate yet.</p></div>';
  h += '<div class="row" style="margin:6px 0"><div class="sgm" role="group" aria-label="View">' + [['summary', 'Summary'], ['report', 'Full report'], ['explore', 'Explore the numbers']].map(function (x) { return '<button type="button" class="sgb' + (view === x[0] ? ' on' : '') + '" aria-pressed="' + (view === x[0]) + '" data-act="rp-view" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
  h += '<div class="row"><button type="button" class="btn" data-act="rp-pdf" data-v="' + esc(sel) + '">' + ic('pdf') + ' Download PDF</button><button type="button" class="btn ghost" data-act="rp-csv" data-v="' + esc(sel) + '">' + ic('download') + ' Calculation lines (CSV)</button><button type="button" class="btn ghost" data-act="rp-copy" data-v="' + esc(sel) + '">Copy as text</button></div>';
  if (state.dlMsg) h += '<div class="okm" role="status">' + esc(state.dlMsg) + '</div>';
  if (state.copyText === 'ok') h += '<div class="okm" role="status">Copied.</div>';
  if (state.copyText === 'fail') h += '<div class="panel"><p class="small">Copying was blocked here. Select the text below and copy it.</p><textarea class="ta" id="copybox" readonly aria-label="Report text">' + esc(R.toText(rep)) + '</textarea></div>';
  if (view === 'summary') {
    var acts = (rep.actions || []).slice(0, 10), fnd = (rep.findings || []);
    h += '<div class="panel"><h3>What to do next</h3>' + (acts.length ? '<ul class="rl">' + acts.map(function (x) { return '<li><div class="gr"><div class="t1">' + esc(x.what) + '</div><div class="t2">' + esc(x.why || '') + '</div></div></li>'; }).join('') + '</ul>' + ((rep.actions || []).length > 10 ? '<p class="small muted">' + ((rep.actions || []).length - 10) + ' more are in the full report.</p>' : '') : '<p class="small muted">Nothing outstanding from the data you have given.</p>') + '</div>';
    if (fnd.length) h += '<div class="panel"><h3>Rules that apply to you</h3><ul class="rl">' + fnd.slice(0, 12).map(function (x) { return '<li><div class="gr"><div class="t1">' + esc(x.title) + '</div><div class="t2">' + esc(x.why || '') + '</div></div></li>'; }).join('') + '</ul></div>';
    h += '<details class="panel"><summary><strong>Limits of this draft</strong></summary><ul class="plain small" style="margin-top:8px">' + (rep.open || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>';
  } else if (view === 'explore') {
    var dh = ''; try { dh = DASH.html(a, rep, state, ctxFor()); } catch (e) { dh = '<div class="msg">The explorer could not be built from these answers. (' + esc(e.message) + ')</div>'; }
    h += dh;
  } else h += '<article class="report" aria-label="Report">' + R.toHtml(rep) + '</article>';
  return h;
}
function reportsHtml() { return state.rp.sel ? repDetailHtml() : reportsListHtml(); }

function reportsAct(act, v, el) {
  var rp = state.rp;
  switch (act) {
    case 'rp-open': rp.sel = v; rp.view = 'summary'; state.dlMsg = ''; state.copyText = ''; render(); try { window.scrollTo(0, 0); } catch (e) { } return true;
    case 'rp-back': rp.sel = ''; state.dlMsg = ''; state.copyText = ''; render(); try { window.scrollTo(0, 0); } catch (e) { } return true;
    case 'rp-view': rp.view = v; render(); return true;
    case 'rp-pdf': savePdf(v); return true;
    case 'rp-csv': saveCsv(v); return true;
    case 'rp-copy': doCopy(v); return true;
  }
  return false;
}
function reportsChange(el, type) {
  var m = el.getAttribute('data-rp-master');
  if (m != null && type === 'change') {
    var items = repCards(), cur = state.rp.master || items.filter(function (c) { return c.rel && c.reach >= 35; }).map(function (c) { return c.v; });
    cur = cur.slice(); var i = cur.indexOf(m); if (el.checked && i < 0) cur.push(m); if (!el.checked && i >= 0) cur.splice(i, 1);
    state.rp.master = cur.length ? cur : [m]; render(); return true;
  }
  return false;
}


/* =====================================================================
   FriVis app: Energy audit tab. Bills in, each utility judged, findings
   shown on the dashboard BEFORE any PDF is made.
   ===================================================================== */
var AU_STEPS = [['bills', 'Bills and fuel'], ['utilities', 'Utilities'], ['findings', 'Findings'], ['measures', 'Measures'], ['report', 'Report']];
var AU_MODES = [['paste', 'Paste text'], ['photo', 'Photo'], ['csv', 'Spreadsheet'], ['manual', 'Type in'], ['fuel', 'Diesel or fuel']];
var BILL_IMG = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
function auS() { var s = state.au; if (!s.step) s.step = 'bills'; if (!s.mode) s.mode = 'paste'; if (!s.draft) s.draft = []; return s; }
function num0(x) { var n = typeof x === 'number' ? x : parseFloat(String(x).replace(/,/g, '')); return isFinite(n) && n >= 0 ? n : null; }
function monthOpts(d, sel) {
  return '<option value="">Choose a month</option>' + d.order.map(function (nm) { var ix = BILLS.MONN.indexOf(nm); return '<option value="' + ix + '"' + (String(sel) === String(ix) ? ' selected' : '') + '>' + esc(nm) + '</option>'; }).join('');
}
function monthName(ix) { return ix >= 0 && ix < 12 ? BILLS.MONN[ix] : '-'; }

/* ---------- making a draft from each kind of input ---------- */
function draftFromParse(r, src) {
  var f = r.fields, mi = r.period ? BILLS.monthOf(r.period) : -1;
  return { kind: 'grid', src: src, month: mi >= 0 ? mi : '', kwh: f.kwh, kvah: f.kvah, md: f.md, cd: f.cd, pf: f.pf, amount: f.amount, days: r.period ? r.period.days : null, period: r.period ? r.period.start.iso + ' to ' + r.period.end.iso : '', found: r.found, notes: r.notes || [] };
}
function scanText() {
  var s = auS(), txt = s.text || ''; s.err = ''; s.msg = '';
  var r = BILLS.parseText(txt);
  if (!r.ok) { s.err = r.notes.join(' '); render(); return; }
  s.draft = [draftFromParse(r, 'text')]; s.msg = 'Scanned. Check each value against your bill, then confirm.'; render();
}
function scanFuel() {
  var s = auS(), r = BILLS.parseFuelText(s.fuelText || ''); s.err = ''; s.msg = '';
  if (!r.ok) { s.err = r.notes.join(' '); render(); return; }
  var mi = r.date ? new Date(r.date.t).getUTCMonth() : '';
  s.draft = [{ kind: 'dg', src: 'fuel', month: mi, litres: r.fields.litres, amount: r.fields.amount, rate: r.fields.rate, found: r.found, notes: r.notes || [], period: r.date ? r.date.iso : '' }];
  s.msg = 'Scanned. Check the quantity and amount against the invoice, then confirm.'; render();
}
function scanCsv() {
  var s = auS(), r = BILLS.parseCsv(s.csvText || ''); s.err = ''; s.msg = '';
  if (!r.ok) { s.err = r.warnings.join(' '); render(); return; }
  s.draft = r.rows.map(function (x) { return { kind: x.kwh == null && x.cost == null && x.litres != null ? 'dg' : 'grid', src: 'csv', month: x.month, kwh: x.kwh, kvah: x.kvah, md: x.md, pf: x.pf, amount: x.cost, litres: x.litres, found: [], notes: [], period: x.monthText }; });
  s.msg = 'Read ' + plural(s.draft.length, 'row') + '.' + (r.warnings.length ? ' ' + r.warnings.join(' ') : ''); render();
}
function addManual(kind) {
  var s = auS(); s.err = ''; s.msg = '';
  s.draft = s.draft.concat([{ kind: kind || 'grid', src: 'manual', month: '', found: [], notes: [] }]); render();
}
async function readPhoto(file) {
  var s = auS();
  if (!state.sample) { s.err = 'Reading a photo is not available in this copy of FriVis. Paste the text or type the figures instead.'; render(); return; }
  if (!file) { s.err = 'Choose a photo first.'; render(); return; }
  if (BILL_IMG.indexOf(file.type) < 0) { s.err = 'Use a JPEG, PNG, WebP or GIF image. For a PDF, paste its text, or screenshot the page.'; render(); return; }
  s.busy = true; s.err = ''; s.msg = ''; s.draft = []; render();
  try {
    var lim = state.sample.limits ? await state.sample.limits() : {};
    if (!lim || !lim.images) { s.err = 'Image reading is not available in this view.'; s.busy = false; render(); return; }
    var prompt = 'You are reading a photo of ONE electricity bill. Return only JSON with these keys: "start" (billing period start as YYYY-MM-DD or null), "end" (billing period end as YYYY-MM-DD or null), "kwh" (units consumed in kWh as a number, or null; never use kVAh here), "kvah" (kVAh units or null), "md" (maximum demand recorded in kVA or null), "cd" (contract demand in kVA or null), "pf" (power factor as a fraction between 0 and 1, or null), "amount" (total amount payable as a number, or null), "currency" (3-letter code or symbol seen, or null), "note" (one short sentence about anything unclear). Do not guess: use null for anything you cannot read.';
    var res = await state.sample.json(prompt, { images: [file], cache: false });
    if (!res || typeof res !== 'object') throw { message: 'The answer could not be understood.' };
    var mi = '', days = null;
    if (typeof res.end === 'string' && /^\d{4}-\d{2}-\d{2}/.test(res.end)) {
      mi = parseInt(res.end.slice(5, 7), 10) - 1;
      if (typeof res.start === 'string' && /^\d{4}-\d{2}-\d{2}/.test(res.start)) { var t0 = Date.parse(res.start.slice(0, 10)), t1 = Date.parse(res.end.slice(0, 10)); if (isFinite(t0) && isFinite(t1) && t1 >= t0) { days = Math.round((t1 - t0) / 864e5) + 1; var st = new Date(t0), en = new Date(t1); mi = BILLS.monthOf({ start: { t: t0 }, end: { t: t1 } }); } }
    }
    var pf = num0(res.pf); if (pf != null && pf > 1 && pf <= 100) pf = pf / 100; if (pf != null && (pf <= 0 || pf > 1)) pf = null;
    s.draft = [{ kind: 'grid', src: 'photo', month: mi, kwh: num0(res.kwh), kvah: num0(res.kvah), md: num0(res.md), cd: num0(res.cd), pf: pf, amount: num0(res.amount), days: days, period: (res.start || '?') + ' to ' + (res.end || '?'), found: [], notes: ['Claude read these values from your photo and can misread digits, units or the period. Check every value against the bill.'].concat(typeof res.note === 'string' && res.note ? [res.note.slice(0, 300)] : []) }];
    s.msg = 'Read. Check each value against your bill, then confirm.';
  } catch (e) {
    s.err = e && e.code === 'not_granted' ? 'Permission was not given, so the bill was not read.' : e && e.code === 'rate_limited' ? 'Too many requests. Wait a moment and try again.' : 'The bill could not be read. ' + (e && e.message ? e.message : '') + ' You can paste its text or type the figures instead.';
  }
  s.busy = false; render();
}

/* ---------- confirming ---------- */
function draftBill(x) {
  var b = { kind: x.kind, month: x.month === '' ? -1 : Number(x.month), use: true };
  ['kwh', 'kvah', 'md', 'cd', 'pf', 'amount', 'litres', 'days'].forEach(function (k) { if (typeof x[k] === 'number' && isFinite(x[k])) b[k] = x[k]; });
  return b;
}
function draftWarnings(x) {
  var w = BILLS.check(draftBill(x)).slice();
  var dup = state.bills.filter(function (b) { return b.kind === x.kind && b.month === Number(x.month) && ((x.kind === 'grid' && typeof x.kwh === 'number' && b.kwh === x.kwh) || (x.kind !== 'grid' && typeof x.litres === 'number' && b.litres === x.litres)); })[0];
  if (dup) w.push('A ' + (x.kind === 'grid' ? 'bill' : 'fuel entry') + ' for ' + monthName(Number(x.month)) + ' with the same quantity is already in the list. Add it only if it is a second bill.');
  else if (x.kind === 'grid' && x.month !== '' && x.month != null) {
    var same = state.bills.filter(function (b) { return b.kind === 'grid' && b.month === Number(x.month) && b.use !== false; });
    if (same.length) w.push(monthName(Number(x.month)) + ' already has ' + (same.length > 1 ? same.length + ' electricity bills' : 'an electricity bill') + ' in the list. Adding this one counts both in the annual total. If it replaces the earlier bill, delete or untick that one afterwards. Two bills in one month are right only for a site with two meters or connections.');
  }
  return w;
}
function confirmDraft() {
  var s = auS(), bad = null;
  s.draft.forEach(function (x, i) {
    if (bad) return;
    if (x.month === '' || x.month == null) bad = 'Choose the month for ' + (s.draft.length > 1 ? 'row ' + (i + 1) : 'this bill') + '.';
    else if (x.kind === 'grid' && x.kwh == null && x.amount == null) bad = 'Enter at least the kWh or the amount' + (s.draft.length > 1 ? ' for row ' + (i + 1) : '') + '.';
    else if (x.kind !== 'grid' && x.litres == null && x.amount == null) bad = 'Enter the litres or the amount' + (s.draft.length > 1 ? ' for row ' + (i + 1) : '') + '.';
  });
  if (bad) { s.err = bad; render(); return; }
  var base = Date.now();
  var add = s.draft.map(function (x, i) { var b = draftBill(x); b.id = 'b' + base.toString(36) + i; b.src = x.src; return b; });
  state.bills = state.bills.concat(add);
  s.draft = []; s.err = ''; s.msg = plural(add.length, 'entry', 'entries') + ' added. The month chart and the checks below are updated.'; s.text = ''; s.fuelText = ''; s.csvText = '';
  save(); render();
}

/* ---------- the list of confirmed bills ---------- */
function billsSummaryTiles(d) {
  var sm = d.sum; if (!sm || !sm.n) return '<div class="msg" role="status">No bills yet. Add one below: paste its text, or use a photo, a spreadsheet, or type the figures. FriVis shows what it read and you confirm it.</div>';
  var h = '<div class="tiles">';
  h += '<div class="tile"><div class="tl">Months covered</div><div class="tv">' + sm.n + '<small> of 12</small></div><div class="ts">' + (sm.n < 12 ? 'Add the rest for a full year' : 'A full year') + '</div></div>';
  h += '<div class="tile"><div class="tl">' + (sm.annualIsEstimate ? 'Annual electricity (scaled)' : 'Annual electricity') + '</div><div class="tv">' + energy(sm.annualKwh) + '</div><div class="ts">' + (sm.annualIsEstimate ? 'Months with data, scaled to 12' : 'Sum of the 12 months') + '</div></div>';
  h += '<div class="tile"><div class="tl">Average price</div><div class="tv">' + (sm.tariff != null ? d.cu + fmt(sm.tariff, 2) : 'Not known') + '</div><div class="ts">' + (sm.tariff != null ? 'per kWh, all charges' : 'Needs the amount on every bill') + '</div></div>';
  h += '<div class="tile"><div class="tl">Power factor</div><div class="tv">' + (sm.pf != null ? fmt(sm.pf, 2) : 'Not known') + '</div><div class="ts">' + (sm.pf != null ? (sm.pf >= 0.95 ? 'Good' : sm.pf >= 0.9 ? 'Can be better' : 'Low: a penalty is likely') : 'Add it from the bill') + '</div></div>';
  if (sm.md != null) h += '<div class="tile"><div class="tl">Highest demand</div><div class="tv">' + fmt(sm.md, 0) + '<small> kVA</small></div><div class="ts">Across the bills</div></div>';
  if (sm.dg && sm.dg.n) h += '<div class="tile"><div class="tl">Diesel and fuel invoices</div><div class="tv">' + fmt(sm.dg.litres, 0) + '<small> L</small></div><div class="ts">' + plural(sm.dg.n, 'invoice') + (sm.dg.cost ? ', ' + money(sm.dg.cost) : '') + '</div></div>';
  return h + '</div>';
}
function billListHtml(d) {
  if (!state.bills.length) return '';
  var ord = d.order, rows = state.bills.map(function (b, i) { return { b: b, i: i }; }).sort(function (x, y) { return ord.indexOf(BILLS.MONN[x.b.month]) - ord.indexOf(BILLS.MONN[y.b.month]) || (x.b.kind < y.b.kind ? -1 : 1); });
  var h = '<div class="panel"><h3>Your bills <span class="small muted">' + plural(state.bills.length, 'entry', 'entries') + '</span></h3><div class="hint2">Untick a bill to leave it out of the totals without deleting it.</div><div class="tblwrap"><table><thead><tr><th>Use</th><th>Month</th><th>Type</th><th class="num">kWh</th><th class="num">kVAh</th><th class="num">Demand kVA</th><th class="num">PF</th><th class="num">Amount</th><th>Checks</th><th><span class="sr">Delete</span></th></tr></thead><tbody>';
  rows.forEach(function (r) {
    var b = r.b, w = BILLS.check(b), isG = b.kind === 'grid';
    h += '<tr' + (b.use === false ? ' class="muted"' : '') + '><td><input type="checkbox" data-bl-use="' + r.i + '"' + (b.use !== false ? ' checked' : '') + ' aria-label="Use the ' + monthName(b.month) + ' ' + (isG ? 'bill' : 'fuel entry') + '"></td><td>' + esc(monthName(b.month)) + '</td><td>' + (isG ? 'Electricity' : 'Diesel or fuel') + '</td><td class="num">' + (isG && b.kwh != null ? fmt(b.kwh, 0) : isG ? '-' : fmt(b.litres || 0, 0) + ' L') + '</td><td class="num">' + (b.kvah != null ? fmt(b.kvah, 0) : '-') + '</td><td class="num">' + (b.md != null ? fmt(b.md, 0) : '-') + '</td><td class="num">' + (b.pf != null ? fmt(b.pf, 2) : '-') + '</td><td class="num">' + (b.amount != null ? fmt(b.amount, 0) : '-') + '</td><td class="small">' + (w.length ? w.map(function (x) { return '<span class="vd check">' + ic('alert') + '</span> ' + esc(x); }).join('<br>') : '<span class="muted">No issue found</span>') + '</td><td><button type="button" class="btn ghost sm" data-act="bill-del" data-v="' + r.i + '" aria-label="Delete the ' + monthName(b.month) + ' entry">' + ic('trash') + '</button></td></tr>';
  });
  return h + '</tbody></table></div></div>';
}
function dfield(i, k, label, v, step, extra) {
  var id = 'dr-' + i + '-' + k;
  return '<div class="ctlv"><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" type="number" min="0" step="' + (step || 'any') + '" inputmode="decimal" data-dr="' + i + '|' + k + '" value="' + (typeof v === 'number' ? esc(String(v)) : '') + '">' + (extra || '') + '</div>';
}
function draftHtml(d) {
  var s = auS(); if (!s.draft.length) return '';
  var multi = s.draft.length > 1, h = '<div class="panel" style="border:2px solid var(--accent)"><h3>' + (multi ? 'Check these ' + s.draft.length + ' rows' : 'Check this entry') + '</h3><div class="hint2">This is what FriVis read. Nothing is used until you confirm it. Change anything that is wrong.</div>';
  s.draft.forEach(function (x, i) {
    var w = x.month === '' || x.month == null ? [] : draftWarnings(x), isG = x.kind === 'grid';
    h += '<div class="bill"><div class="row" style="justify-content:space-between"><strong>' + (multi ? 'Row ' + (i + 1) : isG ? 'Electricity bill' : 'Diesel or fuel invoice') + '</strong><button type="button" class="btn ghost sm" data-act="draft-del" data-v="' + i + '" aria-label="Remove this entry">' + ic('x') + '</button></div>';
    h += '<div class="fgrid"><div class="ctlv"><label for="dr-' + i + '-month">Put it in this month</label><select id="dr-' + i + '-month" data-dr="' + i + '|month">' + monthOpts(d, x.month) + '</select>' + (x.period ? '<span class="refn">Period read: ' + esc(x.period) + (x.days ? ' (' + x.days + ' days)' : '') + '. A bill goes in the month that holds most of its days.</span>' : '') + '</div>';
    h += '<div class="ctlv"><label for="dr-' + i + '-kind">Type</label><select id="dr-' + i + '-kind" data-dr="' + i + '|kind"><option value="grid"' + (isG ? ' selected' : '') + '>Electricity bill</option><option value="dg"' + (!isG ? ' selected' : '') + '>Diesel or fuel invoice</option></select></div>';
    if (isG) h += dfield(i, 'kwh', 'Electricity used, kWh', x.kwh) + dfield(i, 'kvah', 'kVAh (optional)', x.kvah) + dfield(i, 'md', 'Maximum demand, kVA (optional)', x.md) + dfield(i, 'cd', 'Contract demand, kVA (optional)', x.cd) + dfield(i, 'pf', 'Power factor, 0 to 1 (optional)', x.pf, '0.001');
    else h += dfield(i, 'litres', 'Quantity, litres', x.litres);
    h += dfield(i, 'amount', 'Amount paid, ' + d.cu.trim(), x.amount) + '</div>';
    if (x.found && x.found.length) h += '<details open><summary class="small">Where each value came from</summary><table class="found"><tbody>' + x.found.map(function (f) { return '<tr><td><strong>' + esc(f.label) + '</strong></td><td class="num">' + (typeof f.v === 'number' ? fmt(f.v, 3) : esc(f.v)) + '</td><td class="src">' + esc(f.line) + '</td></tr>'; }).join('') + '</tbody></table></details>';
    (x.notes || []).forEach(function (n) { h += '<div class="msg" role="status">' + esc(n) + '</div>'; });
    w.forEach(function (n) { h += '<div class="msg" role="status"><strong>Check:</strong> ' + esc(n) + '</div>'; });
    h += '</div>';
  });
  h += '<div class="row"><button type="button" class="btn" data-act="draft-ok">' + ic('check') + ' Confirm and add' + (multi ? ' all ' + s.draft.length : '') + '</button><button type="button" class="btn ghost" data-act="draft-clear">Discard</button></div></div>';
  return h;
}
function inputPanelHtml(d) {
  var s = auS(), m = s.mode, h = '<div class="panel"><h3>Add bills</h3><div class="sgm" role="group" aria-label="How to add a bill">' + AU_MODES.map(function (x) { return '<button type="button" class="sgb' + (m === x[0] ? ' on' : '') + '" aria-pressed="' + (m === x[0]) + '" data-act="au-mode" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  if (m === 'paste') h += '<p class="small">Copy the text of an electricity bill from the PDF or your utility portal and paste it here. FriVis finds the units (kWh and kVAh are never mixed up), demand, power factor, amount and billing period, and shows the line each came from.</p><textarea class="ta" id="au-text" data-au="text" aria-label="Text of one electricity bill" placeholder="Paste the text of one bill here">' + esc(s.text || '') + '</textarea><div class="row"><button type="button" class="btn" data-act="scan-text">Scan this bill</button><span class="tiny muted">The text stays in this page; nothing is sent anywhere.</span></div>';
  else if (m === 'photo') h += state.sample ? '<p class="small">Choose a photo or screenshot of one bill (JPEG, PNG, WebP or GIF). Claude reads it and FriVis shows what it found. <strong>Nothing is used until you check it against the bill and confirm.</strong></p><div class="dz"><input type="file" id="au-photo" accept="image/jpeg,image/png,image/webp,image/gif" data-bill-photo aria-label="Photo of a bill"></div>' + (s.busy ? '<p class="small" role="status">Reading the bill…</p>' : '') : '<div class="msg">Reading a photo is not available in this copy of FriVis. Paste the bill text, load a spreadsheet (CSV) or type the figures instead.</div>';
  else if (m === 'csv') h += '<p class="small">Have 12 months in a spreadsheet? Save or copy it as CSV with a header row, for example <span class="mono">Month, kWh, kVAh, MD, PF, Amount</span>. Paste it, or choose the file.</p><textarea class="ta" id="au-csv" data-au="csv" aria-label="Monthly figures as CSV" placeholder="Month,kWh,Amount&#10;Apr,812000,6100000">' + esc(s.csvText || '') + '</textarea><div class="row"><input type="file" accept=".csv,.txt,text/csv,text/plain" data-bill-csv aria-label="CSV file"><button type="button" class="btn" data-act="scan-csv">Read these rows</button></div>';
  else if (m === 'manual') h += '<p class="small">Type the figures from a bill yourself.</p><div class="row"><button type="button" class="btn" data-act="add-manual" data-v="grid">Add an electricity bill</button><button type="button" class="btn ghost" data-act="add-manual" data-v="dg">Add a diesel or fuel invoice</button></div>';
  else h += '<p class="small">Paste the text of a diesel or other fuel invoice. FriVis reads the quantity, rate, amount and date. For your own generator, also enter its diesel use and units made on the Plant tab.</p><textarea class="ta" id="au-fuel" data-au="fuel" aria-label="Text of a fuel invoice" placeholder="Paste the text of one invoice here">' + esc(s.fuelText || '') + '</textarea><div class="row"><button type="button" class="btn" data-act="scan-fuel">Scan this invoice</button></div>';
  if (s.err) h += '<div class="msg" role="alert">' + esc(s.err) + '</div>';
  else if (s.msg) h += '<div class="okm" role="status">' + esc(s.msg) + '</div>';
  return h + '</div>';
}
function stepBills(d) {
  var h = '<div class="sect"><h3>Step 1. Your electricity bills and fuel invoices</h3><p class="sub">Add each bill. FriVis shows what it scanned and you confirm it. Twelve months give the full picture, but a few months already start the checks.</p>';
  h += billsSummaryTiles(d) + draftHtml(d) + inputPanelHtml(d) + billListHtml(d);
  if (d.hasBills) {
    h += '<div class="panel"><h3>Month by month</h3>' + monthsChartHtml(d) + '</div>';
    var used = d.a.e_months && d.a.e_months.some && d.a.e_months.some(function (x) { return x && x.kwh != null; });
    h += '<div class="panel"><h3>Use these figures in your report</h3><p class="small">This writes the monthly kWh and amounts into your Data answers' + (d.a.d_elec ? '' : ', and the annual electricity if you have not entered it') + '. It replaces the months you typed before. ' + (used ? 'Months are already filled in, so check them after this.' : '') + '</p><div class="row"><button type="button" class="btn" data-act="use-bills">Use in my data</button></div></div>';
  }
  return h + '<div class="row"><button type="button" class="btn" data-act="au-step" data-v="utilities">Next: utilities ' + ic('chev') + '</button></div></div>';
}

/* ---------- step 2: utilities ---------- */
function stepUtilities(d) {
  var h = '<div class="sect"><h3>Step 2. Every utility in your plant</h3><p class="sub">Each utility is judged on the data you give for it: its rating, running hours, and where you have it, measured power. Open one to add or correct its data.</p>';
  if (!d.hasNet) return h + '<div class="panel"><h3>Draw your plant first</h3><p class="small">Pick the closest starting point. You can add, remove and connect anything afterwards, so the map matches your factory.</p>' + plantTemplates() + '</div></div>';
  var ns = d.an.nodes.filter(function (n) { return n.cat !== 'process' && n.verdict !== 'na'; }), tot = d.an.totals.elecKwh || 0;
  var miss = ns.filter(function (n) { return n.missing && n.missing.length; });
  h += '<div class="tiles"><div class="tile"><div class="tl">Utilities and equipment</div><div class="tv">' + ns.length + '</div><div class="ts">on your map</div></div><div class="tile"><div class="tl">Complete enough to judge</div><div class="tv">' + (ns.length - d.an.counts.nodata) + '<small> of ' + ns.length + '</small></div><div class="ts">The rest need more data</div></div><div class="tile"><div class="tl">Measured, not estimated</div><div class="tv">' + (d.an.totals.measuredShare == null ? 'None' : fmt(d.an.totals.measuredShare, 0) + '<small>%</small>') + '</div><div class="ts">Measured power gives the firmest verdicts</div></div></div>';
  h += '<div class="ucards">' + ns.map(function (n) {
    return '<div class="ucard ' + n.verdict + '"><h4><span>' + esc(n.name) + '</span>' + vd(n.verdict) + '</h4><div class="small muted">' + esc(n.label) + (n.kwh != null && tot > 0 ? ' · ' + energy(n.kwh) + ' (' + fmt(n.kwh / tot * 100, 0) + '%)' : '') + '</div>'
      + (n.missing && n.missing.length ? '<div class="small"><strong>Add:</strong> ' + esc(n.missing.join('; ')) + '</div>' : n.checks && n.checks.length ? '<div class="small">' + esc(n.checks[0].msg) + '</div>' : '')
      + '<div class="row"><button type="button" class="btn ghost sm" data-act="nav" data-tab="plant" data-node="' + esc(n.id) + '">' + (n.missing && n.missing.length ? 'Add data' : 'Open') + '</button></div></div>';
  }).join('') + '</div>';
  h += '<div class="row"><button type="button" class="btn ghost" data-act="au-step" data-v="bills">' + 'Back</button><button type="button" class="btn" data-act="au-step" data-v="findings">See the findings ' + ic('chev') + '</button><button type="button" class="btn ghost" data-act="nav" data-tab="plant">Open the plant map</button></div>';
  return h + '</div>';
}

/* ---------- step 3: findings (this is the dashboard shown before any PDF) ---------- */
function headlineFor(d) {
  var an = d.an, c = an.counts, ns = an.nodes.filter(function (n) { return n.cat !== 'process' && n.verdict !== 'na'; });
  var t = [];
  t.push(c.ok + ' of ' + ns.length + ' utilities are working well' + (c.check + c.poor ? ', ' + (c.check + c.poor) + ' need attention' : '') + (c.nodata ? ' and ' + c.nodata + ' need more data before a verdict' : '') + '.');
  if (an.balance) t.push(an.balance.verdict === 'ok' ? 'The map matches your bills within ' + fmt(Math.abs(an.balance.gapPct), 1) + '%.' : 'The map and your bills differ by ' + fmt(Math.abs(an.balance.gapPct), 1) + '%, so some use is missing or overstated.');
  if (an.potential && an.potential.kwh > 0) t.push('The measures could save about ' + energy(an.potential.kwh) + ' a year' + (an.potential.money ? ' (' + money(an.potential.money) + ')' : '') + '.');
  return t.join(' ');
}
function verdictGroup(title, list, cls) {
  if (!list.length) return '';
  return '<div class="panel"><h3>' + esc(title) + ' <span class="small muted">' + list.length + '</span></h3><ul class="rl">' + list.map(function (n) {
    var msg = n.checks && n.checks.length ? n.checks.filter(function (c) { return c.sev === (n.verdict === 'poor' ? 'poor' : n.verdict === 'check' ? 'check' : 'ok'); })[0] || n.checks[0] : null;
    return '<li><div class="gr"><div class="t1">' + esc(n.name) + ' <span class="small muted">' + esc(n.label) + '</span></div><div class="t2">' + esc(msg ? msg.msg : n.missing && n.missing.length ? 'Needs: ' + n.missing.join('; ') + '.' : 'No issue found.') + '</div></div><div style="text-align:right;min-width:90px"><strong>' + (n.kwh ? energy(n.kwh) : n.gj ? fmt(n.gj, 0) + ' GJ' : '') + '</strong><div class="t2">' + (n.basis === 'measured' ? 'Measured' : n.kwh ? 'Estimated' : '') + '</div></div><button type="button" class="btn ghost sm" data-act="nav" data-tab="plant" data-node="' + esc(n.id) + '">Open</button></li>';
  }).join('') + '</ul></div>';
}
function splitChart(d) {
  var bt = d.an.totals.byType || {}, rows = Object.keys(bt).filter(function (k) { return !/\(fuel\)$/.test(k) && bt[k] > 0; }).map(function (k) { return { n: k, v: bt[k] }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 8);
  if (!rows.length) return '';
  return '<div class="panel"><h3>Where the electricity goes</h3>' + hbars(rows, SERIES, function (v) { return energy(v); }) + '<div class="hint2">By type of equipment, from your plant map.</div></div>';
}
function stepFindings(d) {
  var h = '<div class="sect"><h3>Step 3. Findings for ' + esc(shortName(state.user && state.user.name)) + '</h3>';
  if (!d.hasNet) return h + '<div class="msg">Draw your plant in Step 2 to see how each utility is working.</div><div class="row"><button type="button" class="btn" data-act="au-step" data-v="utilities">Go to utilities</button></div></div>';
  var an = d.an, ns = an.nodes.filter(function (n) { return n.cat !== 'process' && n.verdict !== 'na'; });
  var by = function (v) { return ns.filter(function (n) { return n.verdict === v; }).sort(function (a, b) { return (b.kwh || 0) - (a.kwh || 0); }); };
  h += '<div class="hero" style="padding:22px 24px"><div><div class="pill">Energy audit analysis</div><h2 style="margin:8px 0 0;font-size:24px;line-height:1.25">' + esc(headlineFor(d)) + '</h2><p style="margin:8px 0 0;opacity:.9" class="small">This is the analysis your PDF will carry. Read it, correct the data where it looks wrong, then make the report.</p></div></div>';
  h += plantSummaryHtml(d);
  var b = an.balance;
  if (b) h += '<div class="panel"><h3>Energy balance: map against your bills</h3><div class="mrow"><span>Electricity on the map</span><b>' + energy(b.modelled) + '</b></div><div class="mrow"><span>Electricity supplied (grid and own generation)</span><b>' + energy(b.supplied) + '</b></div><div class="mrow"><span>Billed from the grid</span><b>' + energy(b.billed) + '</b></div><div class="mrow"><span>Difference</span><b>' + (b.gapPct >= 0 ? '+' : '') + fmt(b.gapPct, 1) + '%</b></div><p class="small">' + (b.verdict === 'ok' ? 'The utilities you entered account for what you are billed. The verdicts below can be trusted as far as their data goes.' : b.gapPct > 0 ? 'The map shows more electricity than you are supplied. Some equipment hours or loads are probably too high, or equipment appears twice.' : 'You are supplied more than the map shows. Some equipment, or its running hours, is missing from the map.') + '</p></div>';
  else h += '<div class="msg">The map is not checked against bills because no bills are entered. Add them in Step 1 for a reality check.</div>';
  h += verdictGroup('Under-performing', by('poor')) + verdictGroup('Needs a look', by('check')) + verdictGroup('Working well', by('ok')) + verdictGroup('Not enough data for a verdict', by('nodata'));
  h += splitChart(d);
  if (an.potential && an.potential.n) h += '<div class="panel"><h3>Savings available</h3><div class="mrow"><span>Measures found</span><b>' + an.potential.n + '</b></div><div class="mrow"><span>Energy saved a year</span><b>' + energy(an.potential.kwh) + '</b></div><div class="mrow"><span>Worth, a year</span><b>' + (an.potential.money ? money(an.potential.money) : 'Add your tariff') + '</b></div><div class="mrow"><span>Emissions avoided, a year</span><b>' + (an.potential.tco2 ? tco(an.potential.tco2) : 'Not calculated') + '</b></div></div>';
  return h + '<div class="row"><button type="button" class="btn ghost" data-act="au-step" data-v="utilities">Back</button><button type="button" class="btn" data-act="au-step" data-v="measures">See the measures ' + ic('chev') + '</button></div></div>';
}

/* ---------- step 4: measures ---------- */
function stepMeasures(d) {
  var h = '<div class="sect"><h3>Step 4. Energy conservation measures for every utility</h3><p class="sub">Each measure comes from your plant data, with the rule behind it. Tick the ones to include, and enter what each would cost to see its payback.</p>';
  if (!d.hasNet) return h + '<div class="msg">Draw your plant first. Measures are sized from each utility.</div><div class="row"><button type="button" class="btn" data-act="au-step" data-v="utilities">Go to utilities</button></div></div>';
  var an = d.an, es = an.ecms;
  if (!es.length) return h + '<div class="msg">No measure applies yet. FriVis proposes measures only when a utility\'s data shows a real gap. Add running hours, loads and measured power on the Plant tab.</div><div class="row"><button type="button" class="btn ghost" data-act="au-step" data-v="findings">Back</button><button type="button" class="btn" data-act="au-step" data-v="report">Next: report ' + ic('chev') + '</button></div></div>';
  var p = an.potential;
  h += '<div class="tiles"><div class="tile"><div class="tl">Measures included</div><div class="tv">' + p.n + '</div><div class="ts">of ' + es.length + '</div></div><div class="tile"><div class="tl">Energy saved a year</div><div class="tv">' + energy(p.kwh) + '</div><div class="ts">' + (p.upperKwh ? 'Plus up to ' + energy(p.upperKwh) + ' (upper bound)' : 'Included measures only') + '</div></div><div class="tile"><div class="tl">Worth a year</div><div class="tv">' + (p.money ? money(p.money) : 'Not known') + '</div><div class="ts">' + (p.money ? 'At your average price' : 'Add bills with amounts') + '</div></div><div class="tile"><div class="tl">Emissions avoided</div><div class="tv">' + (p.tco2 ? fmt(p.tco2, 0) : 'n/a') + '<small>' + (p.tco2 ? ' tCO2e' : '') + '</small></div><div class="ts">Each year</div></div></div>';
  h += '<div class="tblwrap"><table><thead><tr><th>Include</th><th>Measure</th><th>Utility</th><th class="num">Energy saved</th><th class="num">Worth a year</th><th class="num">Cost to do it</th><th class="num">Payback</th></tr></thead><tbody>';
  es.forEach(function (e) {
    h += '<tr' + (e.on === false ? ' class="muted"' : '') + '><td><input type="checkbox" data-ecm-on="' + esc(e.key) + '"' + (e.on !== false ? ' checked' : '') + ' aria-label="Include ' + esc(e.title) + '"></td><td><strong>' + esc(e.title) + '</strong><div class="small muted">' + esc(e.why) + '</div><div class="refn">' + esc(e.basis) + ' (' + esc(confLabel(e.conf)) + ')' + (e.upper ? '. This is an upper bound, not a firm figure.' : '') + '</div></td><td>' + esc(e.nodeName) + '</td><td class="num">' + (e.energyKwh ? energy(e.energyKwh) : '-') + (e.fuelGJ && !e.elecKwh ? '<div class="small muted">fuel</div>' : '') + '</td><td class="num">' + (e.money ? money(e.money) : '-') + '</td><td class="num"><input type="number" min="0" step="any" inputmode="decimal" data-ecm-inv="' + esc(e.key) + '" value="' + (e.invest > 0 ? e.invest : '') + '" style="width:110px" aria-label="Cost of ' + esc(e.title) + '"></td><td class="num">' + (e.payback != null ? fmt(e.payback, 1) + ' y' : '-') + '</td></tr>';
  });
  h += '</tbody></table></div><p class="small muted">Savings on the same equipment can overlap, so confirm the total with a measured study before you commit capital. Payback appears only when you enter a cost, because FriVis does not guess prices.</p>';
  return h + '<div class="row"><button type="button" class="btn ghost" data-act="au-step" data-v="findings">Back</button><button type="button" class="btn" data-act="au-step" data-v="report">Next: report ' + ic('chev') + '</button></div></div>';
}

/* ---------- step 5: report ---------- */
function stepReport(d) {
  var h = '<div class="sect"><h3>Step 5. Make the energy audit report</h3><p class="sub">The report carries the findings and measures you just reviewed, with every formula and assumption.</p>', checks = [];
  checks.push([d.sum && d.sum.n >= 12 ? 'have' : d.hasBills ? 'part' : 'need', 'Electricity bills', d.hasBills ? d.sum.n + ' of 12 months entered.' : 'No bills entered. The report will say so.']);
  checks.push([d.hasNet ? 'have' : 'need', 'Plant map', d.hasNet ? plural(d.an.nodes.length, 'item') + ' on the map.' : 'No plant drawn, so there is no per-utility analysis.']);
  if (d.an) checks.push([d.an.balance ? (d.an.balance.verdict === 'ok' ? 'have' : 'part') : 'part', 'Map against bills', d.an.balance ? 'Difference ' + (d.an.balance.gapPct >= 0 ? '+' : '') + fmt(d.an.balance.gapPct, 1) + '%.' : 'Not compared (no bills).']);
  if (d.an) checks.push([d.an.counts.nodata ? 'part' : 'have', 'Data for every utility', d.an.counts.nodata ? plural(d.an.counts.nodata, 'item') + ' still lack data for a verdict.' : 'Every item has enough data for a verdict.']);
  if (d.an && d.an.ecms.length) { var costed = d.an.ecms.filter(function (e) { return e.on !== false && e.invest > 0; }).length; checks.push([costed ? 'part' : 'need', 'Costs for the measures', costed + ' of ' + d.an.ecms.filter(function (e) { return e.on !== false; }).length + ' included measures have a cost, so only those show a payback.']); }
  h += '<div class="panel"><h3>Before you make the PDF</h3><ul class="cl">' + checks.map(function (c) { return '<li><span class="ci2 ' + c[0] + '" aria-hidden="true">' + (c[0] === 'have' ? '✓' : c[0] === 'part' ? '!' : '×') + '</span><div><div class="t1">' + esc(c[1]) + '</div><div class="t2">' + esc(c[2]) + '</div></div></li>'; }).join('') + '</ul></div>';
  h += '<div class="panel"><h3>Download</h3><div class="row"><button type="button" class="btn" data-act="pdf-energy">' + ic('pdf') + ' Energy audit report (PDF)</button><button type="button" class="btn ghost" data-act="csv-all">' + ic('download') + ' Calculation lines (CSV)</button><button type="button" class="btn ghost" data-act="copy-all">Copy as text</button></div>' + (state.dlMsg ? '<div class="okm" role="status">' + esc(state.dlMsg) + '</div>' : '') + (state.copyText === 'ok' ? '<div class="okm" role="status">Copied.</div>' : '') + (state.copyText === 'fail' ? '<textarea class="ta" id="copybox" readonly aria-label="Report text">' + esc(copyFallbackText()) + '</textarea>' : '') + '</div>';
  h += '<div class="panel"><h3>More from the same data</h3><p class="small">Your bills and plant data also feed the CBAM and CCTS reports, the green steel certificate and the other certificates.</p><div class="row"><button type="button" class="btn ghost" data-act="tab" data-v="reports">All reports</button><button type="button" class="btn ghost" data-act="tab" data-v="comply">Compliance and certificates</button></div></div>';
  return h + '<div class="row"><button type="button" class="btn ghost" data-act="au-step" data-v="measures">Back</button></div></div>';
}
function auditHtml() {
  var d = D(), s = auS();
  var h = '<div class="ltitle">Energy audit</div><p class="sub">From bills to a verdict on every utility to the measures that pay, all checked here on the dashboard before any report is made.</p>';
  h += '<nav class="stepper" style="margin:16px 0 4px" aria-label="Energy audit steps">' + AU_STEPS.map(function (x, i) {
    var cur = s.step === x[0];
    return '<button type="button" data-act="au-step" data-v="' + x[0] + '"' + (cur ? ' aria-current="step"' : '') + '>' + (i + 1) + '. ' + x[1] + '</button>';
  }).join('') + '</nav>';
  h += s.step === 'utilities' ? stepUtilities(d) : s.step === 'findings' ? stepFindings(d) : s.step === 'measures' ? stepMeasures(d) : s.step === 'report' ? stepReport(d) : stepBills(d);
  return h;
}

/* ---------- events ---------- */
function auditAct(act, v, el) {
  var s = auS();
  switch (act) {
    case 'au-step': s.step = v; s.err = ''; s.msg = ''; state.dlMsg = ''; state.copyText = ''; render(); try { window.scrollTo(0, 0); } catch (e) { } return true;
    case 'au-mode': s.mode = v; s.err = ''; s.msg = ''; render(); return true;
    case 'scan-text': scanText(); return true;
    case 'scan-fuel': scanFuel(); return true;
    case 'scan-csv': scanCsv(); return true;
    case 'add-manual': addManual(v); return true;
    case 'draft-ok': confirmDraft(); return true;
    case 'draft-clear': s.draft = []; s.err = ''; s.msg = ''; render(); return true;
    case 'draft-del': s.draft.splice(Number(v), 1); render(); return true;
    case 'bill-del': state.bills.splice(Number(v), 1); save(); render(); toast('Entry deleted.'); return true;
    case 'pdf-energy': savePdf('energy'); return true;
    case 'csv-all': saveCsv(); return true;
    case 'copy-all': doCopy(); return true;
  }
  return false;
}
function auditChange(el, type) {
  var s = auS(), dr = el.getAttribute('data-dr'), au = el.getAttribute('data-au'), bu = el.getAttribute('data-bl-use');
  if (dr != null) {
    var p = dr.split('|'), i = Number(p[0]), k = p[1], x = s.draft[i]; if (!x) return true;
    if (k === 'month') x.month = el.value === '' ? '' : Number(el.value);
    else if (k === 'kind') x.kind = el.value;
    else { var n = num0(el.value); if (el.value.trim() === '') delete x[k]; else if (n != null) x[k] = n; }
    if (type === 'change') { state.focus = el.id; render(); }
    return true;
  }
  if (au != null) { if (au === 'text') s.text = el.value; else if (au === 'fuel') s.fuelText = el.value; else if (au === 'csv') s.csvText = el.value; return true; }
  if (bu != null && type === 'change') { var b = state.bills[Number(bu)]; if (b) { b.use = el.checked; save(); state.focus = el.id; render(); } return true; }
  return false;
}
function auditFile(el) {
  var f = el.files && el.files[0];
  if (el.hasAttribute('data-bill-photo')) { if (f) readPhoto(f); return true; }
  if (el.hasAttribute('data-bill-csv')) {
    if (!f) return true;
    var rd = new FileReader(); rd.onload = function () { auS().csvText = String(rd.result || '').slice(0, 400000); scanCsv(); }; rd.onerror = function () { auS().err = 'That file could not be read.'; render(); }; rd.readAsText(f); return true;
  }
  return false;
}
function copyFallbackText() { try { return R.toText(repFor(null)); } catch (e) { return ''; } }

/* the plant analysis handed to the report builder */
function plantCtx() {
  var d = D(); if (!d.an) return null;
  var au = d.inv && d.inv.audit, rate = au ? au.rate : null, ef = d.inv && d.inv.elec && d.inv.elec.ok ? d.inv.elec.ef : (d.env && d.env.gridEf != null ? d.env.gridEf : null), ms = [];
  try { ms = NET.measures(d.an, CA, rate, ef) || []; } catch (e) { ms = []; }
  return { an: d.an, measures: ms, rate: rate, ef: ef, hasBills: d.hasBills, cu: d.cu, plantKwh: d.screening ? d.screening.kwh : null, plantFuel: d.screening ? d.screening.fuelRows : [] };
}

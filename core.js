/* FriVis core: classification and conversion. Pure functions, no page code. */
function classify(readings, isDefinition, hold) {
  if (isDefinition) return { status: 'definition', value: 1 };
  if (hold) return { status: 'held', value: null };
  if (!readings || !readings.length) return { status: 'none', value: null };
  var uniq = [];
  readings.forEach(function (r) { if (uniq.indexOf(r.v) < 0) uniq.push(r.v); });
  if (uniq.length > 1) return { status: 'held', value: null };
  return { status: readings.length >= 2 ? 'verified' : 'single', value: uniq[0] };
}
function cellOf(DATA, gasId, ar, hz) {
  var g = DATA.gases.filter(function (x) { return x.id === gasId; })[0];
  if (!g) return null;
  var c = g.v[ar + '_' + hz] || { readings: [] };
  var k = classify(c.readings, g.id === 'co2', !!c.hold);
  return { gas: g, readings: c.readings || [], note: c.note || '', hold: !!c.hold, status: k.status, value: k.value };
}
function toTonnes(qty, unit) { return unit === 'kg' ? qty / 1000 : qty; }
function convert(DATA, gasId, ar, hz, qty, unit) {
  if (!(qty >= 0) || !isFinite(qty)) return { ok: false, reason: 'Enter a quantity of zero or more.' };
  var c = cellOf(DATA, gasId, ar, hz);
  if (!c) return { ok: false, reason: 'Unknown gas.' };
  if (c.status === 'held') {
    if (c.hold) return { ok: false, status: 'held', reason: c.note || 'This value is on hold until its source is read.' };
    var seen = c.readings.map(function (r) { return DATA.sources[r.s].short + ' reads ' + r.v.toLocaleString('en-IN'); }).join(' and ');
    return { ok: false, status: 'held', reason: 'The sources disagree: ' + seen + '. FriVis will not pick one for you until this is resolved.' };
  }
  if (c.status === 'none') return { ok: false, status: 'none', reason: 'This value has not been loaded from a source yet.' };
  var t = toTonnes(qty, unit);
  return { ok: true, tonnes: t, factor: c.value, co2e: Math.round(t * c.value * 1e6) / 1e6, status: c.status, cell: c };
}

/* ---------- Company DNA: boundary and completeness ---------- */
var APPROACHES = ['equity', 'financial', 'operational'];
function validPct(x) { return typeof x === 'number' && isFinite(x) && x >= 0 && x <= 100; }
function inclusion(ent, approach) {
  if (ent.rel === 'Reporting company') return 100;
  if (approach === 'equity') return validPct(ent.own) ? ent.own : null;
  if (approach === 'financial') return ent.fin ? 100 : 0;
  if (approach === 'operational') return ent.op ? 100 : 0;
  return null;
}
function entityIssues(e) {
  var out = [];
  if (e.rel === 'Reporting company') return out;
  if (!validPct(e.own)) out.push('Ownership must be a number from 0 to 100.');
  else if (e.own === 100 && (!e.fin || !e.op)) out.push('A wholly owned entity is normally under your financial and operational control. Confirm.');
  else if (e.own > 50 && !e.fin) out.push('Majority-owned, but financial control is not ticked. Confirm.');
  return out;
}
function facilityInclusion(dna, fac) {
  var ent = dna.entities.filter(function (e) { return e.id === fac.entity; })[0];
  if (!ent || !dna.boundary) return null;
  return inclusion(ent, dna.boundary);
}
function completeness(dna) {
  var p = dna.profile, checks = [];
  [['legalName', 'Legal name'], ['legalForm', 'Legal form'], ['listed', 'Listed or unlisted'], ['fyEnd', 'Financial year end'],
   ['turnover', 'Turnover band'], ['employees', 'Employee band'], ['hq', 'Headquarters location'], ['sector', 'Sector'], ['activities', 'What the company does']]
    .forEach(function (f) { checks.push({ ok: !!(p[f[0]] && String(p[f[0]]).trim()), label: f[1], where: 'profile' }); });
  var others = dna.entities.filter(function (e) { return e.rel !== 'Reporting company'; });
  checks.push({ ok: others.every(function (e) { return !!(e.name && e.name.trim()) && validPct(e.own); }), label: 'Every group entity has a name and a valid ownership share', where: 'structure' });
  checks.push({ ok: dna.facilities.length > 0, label: 'At least one facility', where: 'facilities' });
  checks.push({ ok: dna.facilities.length > 0 && dna.facilities.every(function (f) { return f.name && f.name.trim() && f.type && f.state && f.entity && f.energy.length > 0; }), label: 'Each facility has a name, type, location, owning entity and energy sources', where: 'facilities' });
  checks.push({ ok: APPROACHES.indexOf(dna.boundary) >= 0, label: 'Reporting boundary approach chosen', where: 'boundary' });
  var done = checks.filter(function (c) { return c.ok; }).length;
  return { done: done, total: checks.length, pct: Math.round(100 * done / checks.length), missing: checks.filter(function (c) { return !c.ok; }) };
}

if (typeof module !== 'undefined') module.exports = { classify: classify, cellOf: cellOf, convert: convert, toTonnes: toTonnes, inclusion: inclusion, entityIssues: entityIssues, facilityInclusion: facilityInclusion, completeness: completeness, validPct: validPct };

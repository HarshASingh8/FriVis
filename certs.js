/* FriVis certificates and filing packs.
   FriVis prepares the data, the self-assessment and the checklist. It does not certify, verify or file anything.
   The body that issues each certificate is named, and anything about that body's process that FriVis has not confirmed at the source is marked "confirm". */
var CERTS = (function () {
  'use strict';
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function pos(x) { return num(x) && x > 0; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function item(t, st, note) { return { t: t, st: st, note: note || '' }; }
  /* st: have (FriVis holds it), part (some of it), need (you must supply it), yours (outside FriVis: your own document or decision) */
  function score(items) { var w = { have: 1, part: 0.5, need: 0, yours: 0 }, n = items.filter(function (x) { return x.st !== 'yours'; }).length; if (!n) return 0; return Math.round(items.reduce(function (s, x) { return s + (w[x.st] || 0); }, 0) / n * 100); }
  function status(p) { return p >= 85 ? 'ready' : p >= 40 ? 'partial' : 'start'; }

  /* ---------- India Green Steel Taxonomy: self-assessment ---------- */
  var GS = { five: 1.6, four: 2.0, three: 2.2 };
  function greenSteel(a, inv) {
    var out = { ok: false, thresholds: GS, flags: [], why: '' };
    var steel = /steel|iron/i.test((a.i_sub || '') + ' ' + (a.i_desc || '') + ' ' + (a.cb_lines || []).map(function (r) { return r.product; }).join(' '));
    out.steelLike = steel;
    var unit = String(a.d_prod_unit || ''), tonnes = /tonne|\bton|\bt\b|tfs|mt/i.test(unit) && pos(a.d_prod_qty) ? a.d_prod_qty : (pos(a.cert_tfs) ? a.cert_tfs : null);
    if (!pos(tonnes)) { out.why = 'Enter the tonnes of finished steel made in the year (on the Data tab, or here), so the emissions can be divided by it.'; return out; }
    if (!inv || inv.scope1 == null || !inv.elec || !inv.elec.ok) { out.why = 'The emissions inventory is not complete yet: Scope 1 from fuel and Scope 2 from electricity are both needed.'; return out; }
    var s1 = inv.scope1, s2 = inv.scope2loc, s3 = pos(a.cert_s3) ? a.cert_s3 : 0;
    var total = s1 + s2 + s3, x = total / tonnes;
    out.ok = true; out.tfs = tonnes; out.parts = { s1: s1 / tonnes, s2: s2 / tonnes, s3: s3 / tonnes }; out.intensity = x;
    out.stars = x < GS.five ? 5 : x < GS.four ? 4 : x <= GS.three ? 3 : 0;
    out.greenness = x < GS.three ? (GS.three - x) / GS.three * 100 : 0;
    out.rating = out.stars ? out.stars + '-star green steel (self-assessed)' : 'Above the 2.2 limit: not eligible on these figures';
    if (out.stars === 3) out.next = { stars: 4, cut: x - GS.four, pct: (x - GS.four) / x * 100 };
    else if (out.stars === 4) out.next = { stars: 5, cut: x - GS.five, pct: (x - GS.five) / x * 100 };
    else if (out.stars === 0) out.next = { stars: 3, cut: x - GS.three, pct: (x - GS.three) / x * 100 };
    if (!s3) out.flags.push('Upstream emissions from raw materials (iron ore, coking coal, scrap, ferro-alloys, fluxes) are not in this figure. The taxonomy boundary includes a limited set of them, so the real figure is higher. Enter your upstream tCO2e below.');
    if (inv.s3 && inv.s3.quantified === 0 && !s3) out.flags.push('No Scope 3 category is quantified in FriVis yet.');
    if (!steel) out.flags.push('The industry chosen is not iron or steel, so this assessment may not apply.');
    if (inv.fuels && inv.fuels.rows && inv.fuels.rows.length === 0) out.flags.push('No fuel is recorded, so Scope 1 is understated.');
    if (a.c_country !== 'India') out.flags.push('The taxonomy is an Indian scheme; the grid factor used for Scope 2 comes from your entries.');
    return out;
  }
  function greenSteelPack(a, inv, gs) {
    var it = [
      item('Production of finished steel for the year, in tonnes', pos(a.d_prod_qty) || pos(a.cert_tfs) ? 'have' : 'need', 'Mill production register, dispatch records.'),
      item('Fuel records for the year (coal, coke, gas, oil, diesel)', inv && inv.fuels && inv.fuels.rows.length ? 'have' : 'need', 'Purchase invoices, stock registers, weighbridge slips.'),
      item('Electricity used and the grid emission factor', inv && inv.elec && inv.elec.ok ? 'have' : 'need', 'Bills, plus the factor source and year.'),
      item('Upstream emissions of raw materials in the taxonomy boundary', pos(a.cert_s3) ? 'part' : 'need', 'Supplier data or published factors; confirm the exact list with the taxonomy document.'),
      item('Plant boundary and process route (blast furnace, direct reduction, scrap-electric, others)', a.r_cb_route ? 'have' : 'need', 'A one-page process flow with the boundary drawn on it.'),
      item('Independent verification of the figure', a.r_cb_ver === 'Yes' ? 'have' : 'yours', 'Certification is by the body the taxonomy names (the National Institute of Secondary Steel Technology, as FriVis last read it). Confirm the current process and fees with that body.'),
      item('Re-assessment after about three years', 'yours', 'The taxonomy is reviewed periodically; plan a repeat assessment. Confirm the period.')
    ];
    return { id: 'greensteel', title: 'Green steel rating', body: 'National Institute of Secondary Steel Technology (confirm at source)', pct: score(it), items: it, status: status(score(it)), note: 'FriVis gives a self-assessment against the published emission bands. It does not issue or verify a rating.' };
  }

  /* ---------- ISO 50001 readiness ---------- */
  function iso50001(a, p) {
    var an = p && p.an, sum = p && p.sum, inv = p && p.inv, has = an && an.nodes && an.nodes.length > 0, nodesWithE = has ? an.nodes.filter(function (x) { return x.kwh != null || x.gj != null; }).length : 0;
    var seu = [];
    if (has) { var arr = an.nodes.filter(function (x) { return (x.kwh || 0) + (x.gj || 0) * 277.78 > 0 && (x.cat === 'util' || x.cat === 'load'); }).map(function (x) { return { name: x.name, e: (x.kwh || 0) + (x.gj || 0) * 277.78 }; }).sort(function (u, v) { return v.e - u.e; }); var tot = arr.reduce(function (s, x) { return s + x.e; }, 0), c = 0; arr.forEach(function (x) { if (tot > 0 && c / tot < 0.8) { seu.push(x); } c += x.e; }); }
    var it = [
      item('Energy review: energy used by each utility and process (clause 6.3)', nodesWithE >= 3 ? 'have' : nodesWithE ? 'part' : 'need', has ? nodesWithE + ' items on your plant map carry an energy figure.' : 'Build the plant map and enter each utility.'),
      item('Significant energy uses identified (6.3)', seu.length ? 'have' : 'need', seu.length ? 'The items that make up about 80% of the energy on your plant map: ' + seu.map(function (x) { return x.name; }).slice(0, 8).join(', ') + '.' : 'Needs energy figures for the utilities.'),
      item('Energy baseline and performance indicator (6.4, 6.5)', inv && inv.sec != null ? 'have' : sum && sum.n ? 'part' : 'need', inv && inv.sec != null ? 'Energy per unit of output is calculated.' : 'Enter production so energy per unit can be shown, and pick a baseline year.'),
      item('Measurement plan and meters (6.6)', an && an.totals && an.totals.measuredShare != null ? (an.totals.measuredShare >= 50 ? 'have' : 'part') : 'need', an && an.totals && an.totals.measuredShare != null ? Math.round(an.totals.measuredShare) + '% of the energy on the plant map is from measured power; the rest is estimated from ratings.' : 'Add measured kW to the utilities.'),
      item('Objectives, targets and action plans (6.2)', an && an.potential && an.potential.n ? 'have' : 'need', an && an.potential ? an.potential.n + ' measures are listed with savings.' : 'Needs the plant map analysis.'),
      item('Energy policy signed by top management (5.2)', 'yours', 'Your own document. FriVis cannot write your commitments.'),
      item('Roles, energy team and competence (5.3, 7.2)', 'yours', 'Name the energy manager and team, and keep training records.'),
      item('Documented information and control of documents (7.5)', 'yours', 'A document register kept by you.'),
      item('Operational control and design review of new equipment (8.1, 8.2)', 'yours', 'Procedures for how utilities are run and bought.'),
      item('Internal audit and management review (9.2, 9.3)', 'yours', 'At least one internal audit and one management review before a certification audit.')
    ];
    var sc = score(it);
    return { id: 'iso50001', title: 'ISO 50001 energy management: readiness', body: 'An accredited certification body of your choice', pct: sc, items: it, status: status(sc), seu: seu, note: 'ISO 50001 certifies a management system, not a report. FriVis supplies the energy evidence; the policy, procedures and audits are your own.' };
  }
  function iso14064(a, p) {
    var inv = p && p.inv, s3 = inv && inv.s3 ? inv.s3.quantified : 0;
    var it = [
      item('Organisational boundary (control or equity share)', a.c_boundary ? 'have' : 'need', a.c_boundary ? 'Chosen on the company page.' : 'Choose the boundary approach.'),
      item('Direct emissions (Scope 1) quantified', inv && inv.fuels && inv.fuels.rows.length ? 'have' : 'need', 'From fuel records and refrigerant refills.'),
      item('Energy indirect emissions (Scope 2) quantified', inv && inv.elec && inv.elec.ok ? 'have' : 'need', 'From electricity records and the grid factor.'),
      item('Other indirect emissions screened (Scope 3)', s3 > 0 ? 'part' : 'need', s3 + ' of 15 Scope 3 categories are quantified.'),
      item('Base year chosen and recalculation policy', a.r_base ? 'part' : 'need', a.r_base ? 'Base year chosen. Write the recalculation policy yourself.' : 'Choose a base year.'),
      item('Uncertainty assessment', 'yours', 'FriVis does not compute uncertainty. Many verifiers accept a documented qualitative assessment for small sources.'),
      item('GHG information management and a quality procedure', 'yours', 'Who collects, checks and approves the data each year.'),
      item('GHG report with the required contents', inv ? 'part' : 'need', 'FriVis produces a draft report; it needs your review and sign-off.'),
      item('Independent verification', a.r_cb_ver === 'Yes' ? 'have' : 'yours', 'By an accredited verifier.')
    ];
    var sc = score(it);
    return { id: 'iso14064', title: 'ISO 14064-1 greenhouse gas inventory: readiness', body: 'An accredited verification body', pct: sc, items: it, status: status(sc), note: 'FriVis follows the GHG Protocol; ISO 14064-1 asks for the same inventory with extra documentation.' };
  }

  /* ---------- the filings the tool already prepares ---------- */
  function cbamPack(a, inv) {
    var rows = inv && inv.cbam ? inv.cbam.rows : [], skipped = inv && inv.cbam ? inv.cbam.skipped : [];
    var it = [
      item('Product lines with CN codes, tonnes made and tonnes sold to the EU', (a.cb_lines || []).length ? (skipped.length ? 'part' : 'have') : 'need', (a.cb_lines || []).length ? rows.length + ' lines calculated' + (skipped.length ? ', ' + skipped.length + ' need more data.' : '.') : 'Enter each product line on the Data tab.'),
      item('Direct emissions per installation', rows.length ? 'have' : 'need', 'Fuel and process emissions from your records.'),
      item('Indirect emissions (electricity) with a stated factor', inv && inv.elec && inv.elec.ok ? 'have' : 'need', ''),
      item('Emissions embedded in bought precursors', a.r_cb_prec === 'Yes' ? 'part' : 'have', a.r_cb_prec === 'Yes' ? 'Needs data from the suppliers of pig iron, clinker, alumina or similar.' : 'None declared.'),
      item('Measurement plant by plant, with records', a.r_cb_data === 'Yes, with records' ? 'have' : a.r_cb_data === 'Partly' ? 'part' : 'need', ''),
      item('Independent verification of installation emissions', a.r_cb_ver === 'Yes' ? 'have' : 'yours', 'Verification by an accredited verifier is part of the EU rules; confirm the current requirements for your goods.'),
      item('Your EU buyer\'s request and deadline', 'yours', 'The importer files; you supply the data pack.')
    ];
    var sc = score(it); return { id: 'cbam', title: 'EU CBAM data pack', body: 'Your EU importer files; you supply the data', pct: sc, items: it, status: status(sc), note: 'FriVis prepares the data pack and the per-tonne figures. It files nothing.' };
  }
  function cctsPack(a, inv) {
    var it = [
      item('Baseline year production and emissions (FY 2023-24)', a.r_cc_base === 'Yes' ? 'have' : a.r_cc_base ? 'part' : 'need', 'The target is set against this baseline.'),
      item('Emissions per tonne of product', inv && inv.intensity != null ? 'have' : 'need', inv && inv.intensity != null ? 'Calculated: ' + r2(inv.intensity) + ' tCO2e per ' + (a.d_prod_unit || 'unit') + '.' : 'Enter production on the Data tab.'),
      item('Monthly tracking of energy and emissions per tonne', a.r_cc_mon === 'Yes, regularly' ? 'have' : a.r_cc_mon ? 'part' : 'need', ''),
      item('Whether your plant is on the notified list', a.o_ccts === 'Yes' ? 'have' : 'need', 'Check the latest notification for your sector before acting on it.'),
      item('Verification of monitoring reports by an accredited verifier', 'yours', 'Required under the scheme for obligated entities; confirm the current rules.')
    ];
    var sc = score(it); return { id: 'ccts', title: 'India CCTS: compliance readiness', body: 'Bureau of Energy Efficiency (administrator); verifiers accredited under the scheme', pct: sc, items: it, status: status(sc), note: 'FriVis screens whether the scheme applies and prepares the intensity data. It does not file or verify.' };
  }
  function brsrPack(a, inv, F) {
    var core = F && F.BRSR_CORE ? F.BRSR_CORE : [], have = (a.r_br_core || []).filter(function (x) { return core.indexOf(x) >= 0; }).length;
    var it = [
      item('GHG emissions (Scope 1 and 2) with intensity', inv && inv.total12 != null ? 'have' : 'need', ''),
      item('Energy consumption and intensity', inv && inv.energy && inv.energy.totalGJ > 0 ? 'have' : 'need', ''),
      item('BRSR Core areas with data (' + have + ' of ' + core.length + ')', core.length && have === core.length ? 'have' : have ? 'part' : 'need', 'Water, waste, workforce, safety, governance and the others.'),
      item('Assurance or assessment provider appointed', a.r_br_prov === 'Yes' ? 'have' : 'yours', 'Core figures need independent assurance in the phase-in year.'),
      item('Value-chain disclosures', inv && inv.s3 && inv.s3.quantified ? 'part' : 'need', 'Treated as voluntary by SEBI at the last check; confirm.')
    ];
    var sc = score(it); return { id: 'brsr', title: 'BRSR and BRSR Core readiness', body: 'SEBI (listed companies file in the annual report)', pct: sc, items: it, status: status(sc), note: 'FriVis maps your data to the BRSR sections it can quantify and lists what is missing.' };
  }
  function all(a, inv, p, F) { return [greenSteelPack(a, inv, p && p.gs), cbamPack(a, inv), cctsPack(a, inv), brsrPack(a, inv, F), iso50001(a, p), iso14064(a, { inv: inv })]; }
  return { greenSteel: greenSteel, greenSteelPack: greenSteelPack, iso50001: iso50001, iso14064: iso14064, cbamPack: cbamPack, cctsPack: cctsPack, brsrPack: brsrPack, all: all, GS: GS, score: score };
})();
if (typeof module !== 'undefined') module.exports = CERTS;

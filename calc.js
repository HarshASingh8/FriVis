/* FriVis calculations. Pure functions. Every number comes from the user's inputs or the sourced factor library.
   ctx = { DATA (gwp library), convert (core.js), FACTORS } */
var CALC = (function () {
  var ECMM = typeof ECM !== 'undefined' ? ECM : require('./ecm.js');
  var EEIOM = typeof EEIO !== 'undefined' ? EEIO : require('./eeio.js');
  var S3_NAMES = {
    1: 'Purchased goods and services', 2: 'Capital goods', 3: 'Fuel- and energy-related activities (not in Scope 1 or 2)', 4: 'Upstream transportation and distribution',
    5: 'Waste generated in operations', 6: 'Business travel', 7: 'Employee commuting', 8: 'Upstream leased assets', 9: 'Downstream transportation and distribution',
    10: 'Processing of sold products', 11: 'Use of sold products', 12: 'End-of-life treatment of sold products', 13: 'Downstream leased assets', 14: 'Franchises', 15: 'Investments'
  };
  var S3_ACTIVITY = { 1: 'avgdata', 2: 'avgdata', 3: 'cat3', 4: 'freight', 5: 'waste', 6: 'travel', 7: 'commute', 8: 'energyuse', 9: 'freight', 10: 'process', 11: 'useph', 12: 'waste', 13: 'energyuse', 14: 'energyuse', 15: 'invest' };
  var S3_SPEND = [1, 2, 4, 5, 6, 8, 9];
  var S3_SUBMIT = {
    1: 'Purchase ledger by supplier and item; supplier emission statements or product carbon footprints; quantities bought of your top materials',
    2: 'Fixed-asset register for the year with purchase values; supplier data for large machinery or buildings',
    3: 'Fuel and electricity quantities by site (already collected for Scope 1 and 2); transmission and distribution loss data from the utility',
    4: 'Freight invoices with weight and distance; transporter statements; mode of transport for each lane',
    5: 'Waste manifests or weighbridge slips by type; disposal route for each type',
    6: 'Travel agent report or expense data with flight routes, rail and car distances',
    7: 'Headcount by site, commute survey, or attendance data; shuttle and bus-route records',
    8: 'Lease agreements for assets you rent that are not in your Scope 1 and 2; the lessor\'s energy data',
    9: 'Dispatch records by customer location, weight and mode; outbound freight invoices',
    10: 'Sales volumes of intermediate products and the customer processing route',
    11: 'Sales volumes and the energy use, fuel use or refrigerant content of each product over its life',
    12: 'Sales volumes by product and material, and the typical disposal route in your markets',
    13: 'Lease agreements for assets you own and rent out; tenants\' energy data',
    14: 'List of franchises with their energy use and fuel records',
    15: 'Portfolio holdings: amount invested, the investee\'s total equity plus debt (or enterprise value), and the investee\'s emissions'
  };

  function worst(a, b) { var o = { verified: 0, definition: 0, single: 1, none: 2, held: 3 }; return (o[b] || 0) > (o[a] || 0) ? b : a; }
  function gwp(ctx, gas, ar) {
    var r = ctx.convert(ctx.DATA, gas, ar, '100', 1, 'tonne');
    return r.ok ? { ok: true, v: r.factor, status: r.status } : { ok: false, reason: r.reason, status: r.status };
  }
  function num(x) { return typeof x === 'number' && isFinite(x) && x >= 0; }
  function unitRow(F, f, unitId) { var us = F.UNITS[f.cls]; for (var i = 0; i < us.length; i++) if (us[i][0] === unitId) return us[i]; return null; }
  function fuelById(F, id) { for (var i = 0; i < F.FUELS.length; i++) if (F.FUELS[i].id === id) return F.FUELS[i]; return null; }

  /* ---- Scope 1: fuels ---- */
  function fuels(a, ctx, ar) {
    var F = ctx.FACTORS, rows = [], issues = [], tot = { co2e: 0, co2: 0, ch4: 0, n2o: 0, bio: 0, gj: 0 };
    var g1 = gwp(ctx, 'ch4n', ar), g2 = gwp(ctx, 'n2o', ar);
    var fuelList = (a.d_fuels && a.d_fuels.length) ? a.d_fuels : (a.d_fuels_have === 'nofuel' ? [] : (ctx.plantFuel || []));
    var fromPlant = !(a.d_fuels && a.d_fuels.length) && fuelList.length > 0;
    fuelList.forEach(function (r) {
      var f = fuelById(F, r.fuel), u = f && unitRow(F, f, r.unit);
      var spendMode = r.mode === 'spend', q = spendMode ? (num(r.spend) && num(r.price) && r.price > 0 ? r.spend / r.price : NaN) : r.qty;
      if (!f || !u || !num(q)) { issues.push('A fuel row is incomplete and was left out.'); return; }
      r = Object.assign({}, r, { qty: q, basis: spendMode ? 'Worked out from spend and your price' : r.basis });
      var stationary = r.use === 'stationary';
      var mmbtu = r.qty * u[2] * f.hc, co2 = mmbtu * f.co2 / 1000, gj = mmbtu * F.U.GJ_PER_MMBTU;
      var ch4 = stationary ? mmbtu * f.ch4 / 1e6 : null, n2o = stationary ? mmbtu * f.n2o / 1e6 : null;
      var row = { fuel: f.name, id: f.id, use: r.use, qty: r.qty, unit: u[1], basis: r.basis, gj: gj, co2: f.bio ? 0 : co2, bio: f.bio ? co2 : 0, ch4: ch4, n2o: n2o, status: 'single', ok: true };
      var e = row.co2;
      if (stationary) {
        if (!g1.ok || !g2.ok) { row.ok = false; row.reason = (g1.ok ? g2.reason : g1.reason); issues.push(f.name + ': methane or nitrous oxide warming potential unavailable for ' + ar.toUpperCase() + '. ' + row.reason); }
        else { e += ch4 * g1.v + n2o * g2.v; row.ch4e = ch4 * g1.v; row.n2oe = n2o * g2.v; }
      }
      if (row.ok) { row.co2e = e; tot.co2e += e; tot.co2 += row.co2; tot.bio += row.bio; tot.gj += gj; if (stationary) { tot.ch4 += ch4; tot.n2o += n2o; } }
      rows.push(row);
    });
    return { rows: rows, issues: issues, tot: tot, fromPlant: fromPlant && rows.length > 0 };
  }

  /* ---- Scope 1: refrigerants and SF6 ---- */
  function refrig(a, ctx, ar) {
    var F = ctx.FACTORS, rows = [], skipped = [], total = 0;
    var q = a.r_refrig_qty || {};
    F.REFRIG.forEach(function (g) {
      if (!(g.id in q)) return;
      var kg = q[g.id], t = 0, status = 'verified', bad = null, eff = 0;
      g.comp.forEach(function (c) {
        var r = ctx.convert(ctx.DATA, c[0], ar, '100', kg * c[1], 'kg');
        if (!r.ok) { bad = r.reason; return; }
        t += r.co2e; eff += c[1] * r.factor; status = worst(status, r.status);
      });
      if (bad) skipped.push({ label: g.label, why: bad });
      else { rows.push({ id: g.id, label: g.label, kg: kg, gwp: eff, status: status, t: t }); total += t; }
    });
    return { rows: rows, skipped: skipped, total: Math.round(total * 1e6) / 1e6 };
  }

  /* ---- Scope 2 ---- */
  /* Nearest India year that has a value, for years that are held or not loaded. Marked as a screening value. */
  function nearestIndia(F, y) {
    var best = null, bd = 99;
    Object.keys(F.GRID_IN).forEach(function (k) { var g = F.GRID_IN[k]; if (g.v == null) return; var d = Math.abs(parseInt(k, 10) - y); if (d < bd) { bd = d; best = { y: parseInt(k, 10), g: g }; } });
    return best ? { y: best.y, g: best.g, d: bd } : null;
  }
  function fyStart(p) { var m = /(\d{4})/.exec(p || ''); return m ? parseInt(m[1], 10) : null; }
  function electricity(a, ctx) {
    var F = ctx.FACTORS, out = { mwh: 0, rows: 0, ok: false };
    out.estimated = false;
    out.by = { records: 0, derived: 0, plant: 0, own: 0 };   /* MWh by how well the figure is known */
    (a.d_elec || []).forEach(function (r) {
      if (r.mode === 'spend') { if (num(r.spend) && num(r.tariff) && r.tariff > 0) { var m1 = r.spend / r.tariff / 1000; out.mwh += m1; out.by.derived += m1; out.rows++; out.estimated = true; } }
      else if (num(r.qty) && r.unit) { var m2 = r.unit === 'MWh' ? r.qty : r.qty / 1000; out.mwh += m2; out.rows++; if (r.basis === 'My own estimate') { out.estimated = true; out.by.own += m2; } else out.by.records += m2; }
    });
    /* No bills at all, but a plant map exists: use what the map says is bought from the grid, and say so. */
    if (!out.rows && ctx.plantKwh && ctx.plantKwh.kwh > 0) {
      out.mwh = ctx.plantKwh.kwh / 1000; out.by.plant = out.mwh; out.rows = 1; out.estimated = true; out.screening = true; out.screenNote = ctx.plantKwh.note || '';
    }
    if (!out.rows) { out.reason = 'No electricity quantity was entered.'; return out; }
    var userEf = (typeof a.d_ef === 'number' && a.d_ef > 0 && a.d_ef_src && a.d_ef_src.trim()) ? a.d_ef : null;
    var ef = null, status = '', label = '', src = [], note = '';
    if (userEf != null) { ef = userEf; status = 'yours'; label = 'Your factor'; note = 'Source you gave: ' + a.d_ef_src.trim(); }
    else if (a.c_country === 'India' && /^FY/.test(a.g_period || '')) {
      var y = fyStart(a.g_period), g = F.GRID_IN[y];
      if (y === 2026) { g = F.GRID_IN[2025]; note = 'No CEA factor is published yet for FY 2026-27. The latest published value (FY 2025-26) is used.'; }
      if (g && g.v != null) { ef = g.v; status = g.status; label = g.label + ' India grid average (CEA)'; src = g.src; note = (note ? note + ' ' : '') + g.note; }
      else {
        var nr = nearestIndia(F, y);
        if (nr) { ef = nr.g.v; status = 'screening'; label = nr.g.label + ' India grid average (CEA), used for ' + (g ? g.label : 'FY ' + y + '-' + String((y + 1) % 100).replace(/^(\d)$/, '0$1')); src = nr.g.src; out.screeningEf = true;
          note = 'No usable CEA factor is loaded for this year, so the factor of ' + nr.g.label + ' is used instead (' + nr.d + ' year' + (nr.d === 1 ? '' : 's') + ' away). The grid has been getting cleaner, so an older year\'s factor from a later year tends to overstate and the reverse tends to understate. Replace it with CEA\'s own value for the year. ' + nr.g.note; }
        else out.reason = g ? g.note : 'No grid factor is loaded for this year.';
      }
    } else if (a.c_country === 'India') out.reason = 'The India grid factors are loaded by financial year. Choose a financial year, or enter a factor and its source.';
    else if (F.GRID_WORLD) { ef = F.GRID_WORLD.v; status = 'screening'; label = F.GRID_WORLD.label + ' (Ember), not your country\'s factor'; src = F.GRID_WORLD.src; out.screeningEf = true; note = F.GRID_WORLD.note; }
    else out.reason = 'FriVis has no sourced grid factor for this country yet. Enter the factor and its source.';
    if (userEf == null && typeof a.d_ef === 'number' && a.d_ef > 0) { out.efIgnored = true; note = 'You entered a factor without saying where it comes from, so it was not used. Add its source and it will replace the value below. ' + note; }
    out.ef = ef; out.efStatus = status; out.efLabel = label; out.efSrc = src; out.efNote = note;
    if (ef != null) {
      out.ok = true; out.loc = out.mwh * ef;
      var cov = 0; (a.d_re || []).forEach(function (r) { if (num(r.qty)) cov += r.qty; });
      out.covered = Math.min(cov, out.mwh); out.over = cov > out.mwh;
      out.market = (out.mwh - out.covered) * ef;
    }
    return out;
  }

  /* ---- Scope 3 ---- */
  function perKm(ctx, ar, t) {
    var g1 = gwp(ctx, 'ch4n', ar), g2 = gwp(ctx, 'n2o', ar);
    if (!g1.ok || !g2.ok) return null;
    return (t.co2 + t.ch4 / 1000 * g1.v + t.n2o / 1000 * g2.v) / ctx.FACTORS.U.KM_PER_MILE; // kg CO2e per km
  }
  function findBy(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  /* Grid factor for categories that need electricity but have no electricity rows (leased assets, franchises): same rule as Scope 2. */
  function gridEf(a, ctx) {
    var F = ctx.FACTORS;
    if (typeof a.d_ef === 'number' && a.d_ef > 0 && a.d_ef_src && a.d_ef_src.trim()) return { ef: a.d_ef, label: 'your factor (' + a.d_ef_src.trim() + ')' };
    if (a.c_country === 'India' && /^FY/.test(a.g_period || '')) {
      var y = fyStart(a.g_period), g = F.GRID_IN[y === 2026 ? 2025 : y];
      if (g && g.v != null) return { ef: g.v, label: g.label + ' India grid average (CEA)' };
      var nr = nearestIndia(F, y);
      if (nr) return { ef: nr.g.v, label: nr.g.label + ' India grid average (CEA), screening value', screening: true };
      return null;
    }
    if (a.c_country !== 'India' && F.GRID_WORLD) return { ef: F.GRID_WORLD.v, label: 'world average 2025 (Ember), screening value', screening: true };
    return null;
  }
  function scope3(a, ctx, ar) {
    var F = ctx.FACTORS, cats = [];
    for (var c = 1; c <= 15; c++) {
      var av = a.s3_matrix ? a.s3_matrix[c] : a['s3_c' + c];
      var cat = { n: c, name: S3_NAMES[c], avail: av || '', t: 0, status: 'none', method: '', assumptions: [], quality: '', rows: [], submit: S3_SUBMIT[c] };
      if (!av) { cats.push(cat); continue; }
      if (av === 'na') { cat.status = 'na'; cat.method = 'You marked this category as not relevant. State the reason in the report.'; cats.push(cat); continue; }
      if (av === 'none' || (av === 'spend' && S3_SPEND.indexOf(c) < 0)) {
        cat.status = 'none';
        cat.method = av === 'spend' ? 'A spend-based method is not offered for this category, so no estimate is made.' : 'No data was available, so no estimate is made.';
        cats.push(cat); continue;
      }
      var est = false;
      if (av === 'figures') {
        (a['s3_c' + c + '_fig'] || []).forEach(function (r) { if (r.desc && num(r.t)) { cat.t += r.t; cat.rows.push({ what: r.desc, t: r.t, how: 'Your figure. Source: ' + (r.src || 'not given') + (r.year ? ', ' + r.year : '') }); if (r.basis === 'My own estimate') est = true; } });
        cat.method = 'Emissions figures supplied by you, summed.';
      } else if (av === 'spend') {
        cat.method = 'Amount spent times a US EPA supply-chain factor (kg CO2e per 2022 US dollar, with margins), after converting your currency to 2022 US dollars. This is the spend-based method: the lowest accuracy, and the factors describe the average US supplier.';
        (a['s3_c' + c + '_spend'] || []).forEach(function (r) {
          var e = EEIOM.get(r.item); if (!e || !num(r.spend) || !(num(r.usd) && r.usd > 0)) return;
          var t = r.spend * r.usd * e.tot / 1000; cat.t += t; est = true;
          cat.rows.push({ what: e.title + ': spend ' + fmt0(r.spend), t: t, how: fmt3(e.tot) + ' kg CO2e per 2022 US dollar; 1 unit of your currency = ' + r.usd + ' US dollars (2022 prices)' });
        });
        cat.assumptions.push('Spend-based: US-average factors (EPA v1.3, NAICS) applied to your spend. Suppliers in other countries, and your own mix of products, can differ a lot. Use it to find hot spots, then replace the largest lines with supplier data.');
        cat.assumptions.push('Your currency conversion and price adjustment to 2022 US dollars are your own inputs.');
      } else if (av === 'activity') {
        var kind = S3_ACTIVITY[c], data = a['s3_c' + c + '_act'] || [];
        if (kind === 'avgdata') {
          cat.method = 'Quantity bought times an emission factor per unit that you supply with its source (the average-data method). FriVis checks the arithmetic only.';
          data.forEach(function (r) {
            if (!num(r.qty) || !num(r.ef) || !r.src || !r.desc) return;
            var t = r.qty * r.ef / 1000; cat.t += t; cat.rows.push({ what: r.desc + ': ' + fmt0(r.qty) + ' ' + (r.unit || 'units'), t: t, how: fmt3(r.ef) + ' kg CO2e per ' + (r.unit || 'unit') + '. Source: ' + r.src + (r.year ? ', ' + r.year : '') });
            if (r.basis === 'My own estimate') est = true;
          });
          cat.assumptions.push('The factors are yours. FriVis did not check them against their sources.');
        } else if (kind === 'cat3') {
          cat.method = 'Three parts. Upstream emissions of fuels and electricity use a factor per unit that you supply with its source. Transmission and distribution losses are the electricity bought, times the share lost, times the grid factor.';
          var gf = gridEf(a, ctx), mwhBought = 0; (a.d_elec || []).forEach(function (r) { if (num(r.qty) && r.unit) mwhBought += r.unit === 'MWh' ? r.qty : r.qty / 1000; });
          data.forEach(function (r) {
            if (!num(r.qty) || !num(r.ef) || !r.src) return;
            var lbl = { wtt_fuel: 'Upstream of purchased fuel', wtt_elec: 'Upstream of purchased electricity', tnd: 'Transmission and distribution losses' }[r.kind]; if (!lbl) return;
            var t, how;
            if (r.kind === 'tnd') {
              if (!gf) { cat.assumptions.push('Transmission losses were left out: FriVis has no sourced grid factor for your country. Enter your own factor and its source in the electricity step.'); return; }
              if (r.ef > 100) { cat.assumptions.push('A loss percentage above 100 was ignored.'); return; }
              t = r.qty * r.ef / 100 * gf.ef; how = fmt3(r.ef) + '% lost, grid factor ' + fmt3(gf.ef) + ' tCO2e per MWh from ' + gf.label + '. Loss share source: ' + r.src;
              if (mwhBought > 0 && Math.abs(r.qty - mwhBought) / mwhBought > 0.05) cat.assumptions.push('MWh in the losses line differs from electricity bought in the Data step (' + fmt0(mwhBought) + ' MWh).');
            } else { t = r.qty * r.ef / 1000; how = fmt3(r.ef) + ' kg CO2e per unit. Source: ' + r.src + (r.year ? ', ' + r.year : ''); }
            cat.t += t; cat.rows.push({ what: lbl + ': ' + fmt0(r.qty) + (r.kind === 'wtt_fuel' ? ' units' : ' MWh'), t: t, how: how });
            if (r.basis === 'My own estimate') est = true;
          });
          cat.assumptions.push('Category 3 covers only the upstream parts that Scope 1 and 2 leave out. Do not add the fuel or electricity itself here.');
        } else if (kind === 'energyuse') {
          cat.method = 'Energy used by the assets (electricity at the grid factor, fuels at the US EPA factors). Only energy that is not already in your own Scope 1 and 2 belongs here.';
          var gfe = gridEf(a, ctx), fuelRows = [];
          data.forEach(function (r) {
            if (!num(r.qty)) return;
            if (r.what === 'elec') {
              if (!gfe) { cat.assumptions.push('Electricity lines were left out: FriVis has no sourced grid factor for your country. Enter one with its source in the electricity step.'); return; }
              var mwh = r.unit === 'MWh' ? r.qty : r.qty / 1000, t = mwh * gfe.ef; cat.t += t; cat.rows.push({ what: 'Electricity: ' + fmt0(mwh) + ' MWh', t: t, how: fmt3(gfe.ef) + ' tCO2e per MWh from ' + gfe.label });
              if (r.basis === 'My own estimate') est = true;
            } else fuelRows.push({ fuel: r.what, unit: r.unit, qty: r.qty, use: 'stationary', basis: r.basis, mode: 'qty' });
          });
          if (fuelRows.length) { var fr = fuels({ d_fuels: fuelRows }, ctx, ar); fr.rows.forEach(function (x) { if (x.ok) { cat.t += x.co2e; cat.rows.push({ what: x.fuel + ': ' + fmt0(x.qty) + ' ' + x.unit, t: x.co2e, how: 'US EPA factor per unit of energy, stationary combustion' }); if (x.basis === 'My own estimate') est = true; } }); fr.issues.forEach(function (s) { cat.assumptions.push(s); }); }
          cat.assumptions.push('Check against your organisational boundary: energy of leased or franchised sites that you already count in Scope 1 and 2 must not be counted again here.');
        } else if (kind === 'process') {
          cat.method = 'Tonnes of intermediate product sold, times the electricity your customers use to process a tonne, times the grid factor, plus any fuel emissions per tonne that you supply.';
          var gfp = gridEf(a, ctx);
          data.forEach(function (r) {
            if (!num(r.tonnes) || !r.src) return;
            var t = 0, how = [];
            if (num(r.kwh_t) && r.kwh_t > 0) { if (!gfp) { cat.assumptions.push('Processing electricity was left out for ' + (r.product || 'a product') + ': no sourced grid factor for your country.'); } else { t += r.tonnes * r.kwh_t / 1000 * gfp.ef; how.push(fmt3(r.kwh_t) + ' kWh per tonne at ' + fmt3(gfp.ef) + ' tCO2e per MWh'); } }
            if (num(r.other_kg) && r.other_kg > 0) { t += r.tonnes * r.other_kg / 1000; how.push(fmt3(r.other_kg) + ' kg CO2e per tonne from fuels (yours)'); }
            if (!how.length) return;
            cat.t += t; cat.rows.push({ what: (r.product || 'Product') + ': ' + fmt0(r.tonnes) + ' t sold', t: t, how: how.join('; ') + '. Source: ' + r.src });
            if (r.basis === 'My own estimate') est = true;
          });
          cat.assumptions.push('Your customers are assumed to use the same grid as you. The processing energy figures are yours.');
        } else if (kind === 'useph') {
          cat.method = 'Direct use-phase emissions: units sold times lifetime years times the energy the product uses each year. Electricity uses the grid factor; fuel burned by the product uses a figure you supply.';
          var gfu = gridEf(a, ctx);
          data.forEach(function (r) {
            if (!num(r.units) || !num(r.years) || r.years <= 0 || !r.src) return;
            var t = 0, how = [];
            if (num(r.kwh_y) && r.kwh_y > 0) { if (!gfu) { cat.assumptions.push('Use-phase electricity was left out for ' + (r.product || 'a product') + ': no sourced grid factor for your country.'); } else { t += r.units * r.years * r.kwh_y / 1000 * gfu.ef; how.push(fmt3(r.kwh_y) + ' kWh a year at ' + fmt3(gfu.ef) + ' tCO2e per MWh'); } }
            if (num(r.other_kg) && r.other_kg > 0) { t += r.units * r.years * r.other_kg / 1000; how.push(fmt3(r.other_kg) + ' kg CO2e a year from fuel or leakage (yours)'); }
            if (!how.length) return;
            cat.t += t; cat.rows.push({ what: (r.product || 'Product') + ': ' + fmt0(r.units) + ' units, ' + r.years + ' years', t: t, how: how.join('; ') + '. Source: ' + r.src });
            if (r.basis === 'My own estimate') est = true;
          });
          cat.assumptions.push('Lifetime emissions of everything sold in the year are counted in this year. Indirect use-phase emissions (products that use energy only indirectly) are optional in the GHG Protocol and are not covered.');
        } else if (kind === 'invest') {
          cat.method = 'Financed emissions: your share of each investee (amount invested divided by the investee\'s total equity plus debt) times the investee\'s emissions. This follows the attribution idea in the PCAF standard, with no data-quality scoring here.';
          data.forEach(function (r) {
            if (!num(r.amount) || !num(r.denom) || !(r.denom > 0) || !num(r.em) || !r.holding) return;
            var af = Math.min(1, r.amount / r.denom), t = af * r.em; cat.t += t;
            cat.rows.push({ what: r.holding + ': invested ' + fmt0(r.amount), t: t, how: 'Share ' + (af * 100).toFixed(4) + '% of ' + fmt0(r.em) + ' tCO2e' + (r.amount > r.denom ? ' (capped at 100%)' : '') });
            if (r.basis === 'My own estimate') est = true;
          });
          cat.assumptions.push('Investee emissions are your inputs. Use the Financed emissions part for asset classes, weighting and data-quality scores.');
        }

        else if (kind === 'travel' || kind === 'commute') {
          cat.method = 'Distance times a US EPA factor per kilometre (converted from miles), using ' + ar.toUpperCase() + ' warming potentials for methane and nitrous oxide.';
          data.forEach(function (r) {
            var f = findBy(F.TRAVEL, r.mode); if (!f) return;
            var km = kind === 'commute' ? (r.people * r.days * 2 * r.km) : r.km;
            if (!num(km)) return;
            var k = perKm(ctx, ar, f); if (k == null) { cat.assumptions.push('Methane or nitrous oxide warming potential unavailable for ' + ar.toUpperCase() + '.'); return; }
            var t = km * k / 1000; cat.t += t; cat.rows.push({ what: f.name + ': ' + fmt0(km) + (f.unit === 'vm' ? ' vehicle-km' : ' passenger-km'), t: t, how: fmt0(k * 1000) + ' g CO2e per km' });
            if (r.basis === 'My own estimate') est = true;
            if (kind === 'commute' && f.unit === 'vm') cat.assumptions.push('One person per vehicle is assumed for ' + f.name + '. Car-pooling would lower the figure.');
            if (kind === 'commute') cat.assumptions.push('Commute: ' + r.people + ' people x ' + r.days + ' days x 2 trips x ' + r.km + ' km one way (your assumption).');
          });
        } else if (kind === 'freight') {
          cat.method = 'Tonne-kilometres times a US EPA factor (converted from short ton-miles).';
          data.forEach(function (r) {
            var f = findBy(F.FREIGHT, r.mode); if (!f) return; var tkmv = num(r.tkm) ? r.tkm : (num(r.tonnes) && num(r.km) ? r.tonnes * r.km : NaN); if (!num(tkmv)) return; r = Object.assign({}, r, { tkm: tkmv });
            var g1 = gwp(ctx, 'ch4n', ar), g2 = gwp(ctx, 'n2o', ar); if (!g1.ok || !g2.ok) return;
            var perMile = f.co2 + f.ch4 / 1000 * g1.v + f.n2o / 1000 * g2.v; // kg CO2e per short ton-mile
            var kgTkm = perMile / (F.U.T_PER_SHORTTON * F.U.KM_PER_MILE);
            var t = r.tkm * kgTkm / 1000; cat.t += t; cat.rows.push({ what: f.name + ': ' + fmt0(r.tkm) + ' tonne-km', t: t, how: fmt0(kgTkm * 1000) + ' g CO2e per tonne-km' });
            if (r.basis === 'My own estimate') est = true;
          });
        } else if (kind === 'waste') {
          cat.method = 'Tonnes of waste times a US EPA factor for the material and disposal route. EPA uses its own warming potentials, not your chosen report.';
          data.forEach(function (r) {
            var m = null; for (var i = 0; i < F.WASTE.length; i++) if (F.WASTE[i][0] === r.material) m = F.WASTE[i];
            var ri = -1; for (var j = 0; j < F.WASTE_ROUTES.length; j++) if (F.WASTE_ROUTES[j][0] === r.route) ri = j;
            if (!m || ri < 0 || !num(r.tonnes)) return;
            var f = m[ri + 1]; if (f == null) { cat.assumptions.push(r.material + ' by ' + r.route + ' has no EPA factor and was left out.'); return; }
            var t = r.tonnes * f / F.U.T_PER_SHORTTON; cat.t += t; cat.rows.push({ what: r.material + ', ' + F.WASTE_ROUTES[ri][1].toLowerCase() + ': ' + fmt0(r.tonnes) + ' t', t: t, how: fmt3(f / F.U.T_PER_SHORTTON) + ' tCO2e per tonne' });
            if (r.basis === 'My own estimate') est = true;
          });
          cat.assumptions.push('EPA waste factors reflect US disposal systems, such as landfill gas capture. Where landfills in your region do not capture gas, the true figure for landfilled waste can be higher.');
        }
      }
      cat.t = Math.round(cat.t * 1e6) / 1e6;
      cat.status = cat.rows.length ? (av === 'figures' ? 'reported' : 'estimated') : 'none';
      if (!cat.rows.length) cat.method += ' No complete rows were entered.';
      cat.quality = !cat.rows.length ? '' : (av === 'spend' ? 'Spend-based estimate: lowest accuracy' : est ? 'Includes your own estimates' : (av === 'figures' ? 'Supplier or other figures, unchecked by FriVis' : 'Activity data with published factors'));
      cats.push(cat);
    }
    var tot = 0, n = 0; cats.forEach(function (x) { if (x.status === 'estimated' || x.status === 'reported') { tot += x.t; n++; } });
    return { cats: cats, total: Math.round(tot * 1e6) / 1e6, quantified: n };
  }
  function fmt0(x) { return Number(x).toLocaleString('en-IN', { maximumFractionDigits: 0 }); }
  function fmt3(x) { return Number(x).toLocaleString('en-IN', { maximumFractionDigits: 3 }); }

  /* ---- Energy audit ---- */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function monthOrder(fyEnd) { var s = { '31 March': 3, '31 December': 0, '30 June': 6, '30 September': 9 }[fyEnd]; if (s == null) s = 0; var o = []; for (var i = 0; i < 12; i++) o.push(MONTHS[(s + i) % 12]); return o; }
  function irr(flows) {
    function npv(r) { var s = 0; for (var i = 0; i < flows.length; i++) s += flows[i] / Math.pow(1 + r, i); return s; }
    var lo = -0.99, hi = 10, fl = npv(lo), fh = npv(hi);
    if (!(fl > 0 && fh < 0)) return null;
    for (var k = 0; k < 200; k++) { var m = (lo + hi) / 2, f = npv(m); if (f > 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function measure(m, rate, ef) {
    var save = m.kwh * m.price, out = { name: m.name, invest: m.invest, kwh: m.kwh, price: m.price, life: m.life, saving: save };
    out.payback = save > 0 ? m.invest / save : null;
    var npv = -m.invest; for (var t = 1; t <= m.life; t++) npv += save / Math.pow(1 + rate, t);
    out.npv = npv;
    var flows = [-m.invest]; for (var y = 1; y <= m.life; y++) flows.push(save);
    out.irr = irr(flows);
    var efu = m.ef != null ? m.ef : ef;
    out.tco2 = efu != null ? m.kwh * efu / 1000 : null;
    return out;
  }

  /* ---- energy conservation measures: formula-based kWh, then the same money tests as other measures ---- */
  function fuelLine(a, ctx, idx) {
    var row = (a.d_fuels || [])[idx];
    if (!row) return null;
    var res = fuels({ d_fuels: [row] }, ctx, a.r_ar || 'ar6');
    var x = res.rows[0];
    if (!x || !x.ok || !(x.gj > 0)) return null;
    return { name: x.fuel, kwh: x.gj * 1000 / 3.6, efKg: x.co2e * 3.6 / x.gj };
  }
  function ecmCheck(kind, r) {
    function pos(k) { return num(r[k]) && r[k] > 0; }
    function pct(k) { return num(r[k]) && r[k] > 0 && r[k] <= 100; }
    if (kind === 'lighting') { if (!(pos('n') && num(r.w_old) && num(r.w_new) && pos('hours'))) return 'needs fittings, watts and hours'; if (r.hours > 8784) return 'running hours cannot exceed 8,784 a year'; if (r.w_new >= r.w_old) return 'watts after are not lower than watts now'; }
    if (kind === 'motor') { if (!(pos('shaft_kw') && pct('eff_old') && pct('eff_new') && pos('hours'))) return 'needs power, both efficiencies (1 to 100) and hours'; if (r.hours > 8784) return 'running hours cannot exceed 8,784 a year'; if (r.eff_new <= r.eff_old) return 'the new efficiency is not higher'; }
    if (kind === 'vfd') { if (!(pos('full_kw') && pos('hours') && pct('cur_pct') && pct('speed_pct'))) return 'needs power, hours and both percentages (1 to 100)'; if (r.hours > 8784) return 'running hours cannot exceed 8,784 a year'; if (r.cur_pct / 100 <= Math.pow(r.speed_pct / 100, 3)) return 'the power after the drive would not be lower than now'; }
    if (kind === 'airleak') { if (!(pos('comp_kw') && pos('hours') && num(r.leak_pct) && num(r.target_pct) && r.leak_pct <= 100)) return 'needs compressor power, hours and both leakage percentages'; if (r.hours > 8784) return 'running hours cannot exceed 8,784 a year'; if (r.target_pct >= r.leak_pct) return 'leakage after is not lower than now'; }
    if (kind === 'boiler') { if (!(pct('eff_old') && pct('eff_new'))) return 'needs both efficiencies (1 to 100)'; if (r.eff_new <= r.eff_old) return 'the new efficiency is not higher'; }
    if (kind === 'solar') { if (!(pos('kwp') && pos('yield'))) return 'needs size and yield'; }
    if (kind === 'sched') { if (!(pos('kw') && pos('hours_off'))) return 'needs power and hours off'; if (r.hours_off > 8784) return 'hours off cannot exceed 8,784 a year'; }
    return null;
  }
  function ecmRows(a, ctx, ef, rate, au) {
    var out = { rows: [], skipped: [] };
    (a.e_ecm || []).forEach(function (r) {
      var m = r && r.ecm ? ECMM.get(r.ecm) : null;
      if (!m) { out.skipped.push('A measure line has no measure chosen.'); return; }
      if (!(num(r.invest) && num(r.price) && num(r.life) && r.life >= 1 && r.life <= 60)) { out.skipped.push(m.name + ': needs cost, price per kWh and a life of 1 to 60 years.'); return; }
      var kwh, formula = null, inputs = [], efKg = ef, src = 'Your own figure', lineName = null;
      if (m.calc) {
        var C = ECMM.CALC[m.calc], bad = ecmCheck(m.calc, r);
        if (bad) { out.skipped.push(m.name + ': ' + bad + '.'); return; }
        var fl = null;
        if (m.calc === 'boiler') {
          fl = fuelLine(a, ctx, Number(r.line));
          if (!fl) { out.skipped.push(m.name + ': pick one of your fuel lines that has a quantity.'); return; }
        }
        kwh = C.run(r, { fuelKwh: function () { return fl.kwh; } });
        formula = C.formula; src = 'Formula: ' + C.name;
        inputs = C.fields.map(function (k) { return ECMM.LABELS[k] + ': ' + (k === 'line' ? fl.name : r[k]); });
        if (m.calc === 'boiler') efKg = fl.efKg; else efKg = ef;
        if (m.calc === 'boiler') lineName = fl.name;
      } else {
        if (!num(r.kwh) || r.kwh <= 0) { out.skipped.push(m.name + ': needs the energy saved per year.'); return; }
        kwh = r.kwh;
        if (r.etype === 'fuel') {
          var fl2 = fuelLine(a, ctx, Number(r.line));
          if (!fl2) { out.skipped.push(m.name + ': pick one of your fuel lines that has a quantity.'); return; }
          efKg = fl2.efKg; lineName = fl2.name;
        }
      }
      if (!(kwh > 0) || !isFinite(kwh)) { out.skipped.push(m.name + ': the inputs give no saving.'); return; }
      if (rate == null) { out.skipped.push(m.name + ': enter a discount rate to judge it.'); return; }
      var me = measure({ name: m.name, invest: r.invest, kwh: kwh, price: r.price, life: r.life, ef: efKg }, rate, ef);
      me.src = src; me.formula = formula; me.inputs = inputs; me.ecmId = m.id; me.fuel = lineName;
      out.rows.push(me); au.measures.push(me);
    });
    return out;
  }
  function audit(a, ctx, elec) {
    var out = { months: [], kwh: 0, cost: 0, n: 0, nCost: 0, measures: [] };
    var order = monthOrder(a.c_fy);
    var rows = a.e_months || [];
    order.forEach(function (mn, i) {
      var r = rows[i] || {}, has = num(r.kwh);
      out.months.push({ m: mn, kwh: has ? r.kwh : null, cost: num(r.cost) ? r.cost : null });
      if (has) { out.kwh += r.kwh; out.n++; }
      if (has && num(r.cost)) { out.cost += r.cost; out.nCost++; }
    });
    if (out.n) {
      var vals = out.months.filter(function (x) { return x.kwh != null; });
      out.peak = vals.reduce(function (p, x) { return x.kwh > p.kwh ? x : p; });
      out.low = vals.reduce(function (p, x) { return x.kwh < p.kwh ? x : p; });
      out.avgTariff = out.nCost === out.n && out.kwh > 0 ? out.cost / out.kwh : null;
    }
    var rate = typeof a.e_rate === 'number' ? a.e_rate / 100 : null;
    var ef = elec && elec.ok ? elec.ef : null;
    if (rate != null) (a.e_measures || []).forEach(function (m) { if (m.name && num(m.invest) && num(m.kwh) && num(m.price) && num(m.life) && m.life > 0 && m.life <= 60) out.measures.push(measure(m, rate, ef)); });
    out.rate = rate;
    out.ecm = ecmRows(a, ctx, ef, rate, out);
    return out;
  }


  /* ---- CBAM: simple embedded emissions per tonne, by product line ---- */
  function cbam(a, ctx, elec) {
    var out = { rows: [], skipped: [] }, F = ctx.FACTORS;
    var gridEf = null;
    var tmp = electricity({ c_country: a.c_country, g_period: a.g_period, d_elec: [{ qty: 1, unit: 'MWh' }] }, ctx);
    if (tmp && tmp.ok) gridEf = tmp.ef;
    var NAME = { cement: 'Cement or clinker', steel: 'Iron or steel', alu: 'Aluminium', fert: 'Fertilisers', h2: 'Hydrogen' };
    (a.cb_lines || []).forEach(function (r, i) {
      var nm = (NAME[r.product] || 'Product') + (r.cn ? ' (CN ' + r.cn + ')' : '') + ' line ' + (i + 1);
      if (!NAME[r.product] || !(num(r.prod) && r.prod > 0) || !num(r.exp) || !num(r.direct)) { out.skipped.push(nm + ': needs tonnes produced, tonnes sold to the EU and direct emissions.'); return; }
      var notes = [];
      if (r.exp > r.prod) { out.skipped.push(nm + ': tonnes sold to the EU exceed tonnes produced.'); return; }
      var ind = 0, efu = num(r.ef) ? r.ef : gridEf;
      if (num(r.mwh) && r.mwh > 0) {
        if (efu == null) notes.push('Electricity was given but no factor is available for ' + a.c_country + '; indirect emissions left out. Enter your own factor with its source.');
        else { ind = r.mwh * efu; if (!num(r.ef)) notes.push('Indirect emissions use the country grid factor (' + efu + ' tCO2e per MWh).'); }
      } else notes.push('No electricity given, so indirect emissions are zero in this line.');
      var prec = num(r.prec) ? r.prec : 0;
      if (!num(r.prec)) notes.push('No precursor emissions given.');
      var x = { name: nm, product: r.product, cn: r.cn || '', prod: r.prod, exp: r.exp, direct: r.direct, indirect: ind, prec: prec, basis: r.basis, ver: r.ver, notes: notes };
      x.sDirect = r.direct / r.prod; x.sInd = ind / r.prod; x.sPrec = prec / r.prod; x.sTotal = x.sDirect + x.sInd + x.sPrec;
      x.toEU = x.sTotal * r.exp;
      out.rows.push(x);
    });
    return out;
  }

  /* ---- everything ---- */
  function inventory(a, ctx) {
    var ar = a.r_ar || 'ar6';
    var f = fuels(a, ctx, ar), r = refrig(a, ctx, ar), e = electricity(a, ctx), s3 = scope3(a, ctx, ar);
    var s1 = f.tot.co2e + r.total;
    var res = { ar: ar, fuels: f, refrig: r, elec: e, s3: s3, scope1: s1, scope2loc: e.ok ? e.loc : null, scope2mkt: e.ok ? e.market : null, bio: f.tot.bio, gj: f.tot.gj };
    res.total12 = e.ok ? s1 + e.loc : null;
    var pq = a.d_prod_qty;
    res.intensity = (num(pq) && pq > 0 && res.total12 != null) ? res.total12 / pq : null;
    res.energy = { fuelGJ: f.tot.gj, elecGJ: e.ok ? e.mwh * 3.6 : null };
    res.energy.totalGJ = (e.ok ? e.mwh * 3.6 : 0) + f.tot.gj;
    res.sec = (num(pq) && pq > 0 && (e.ok || f.rows.length)) ? res.energy.totalGJ / pq : null;
    res.audit = audit(a, ctx, e);
    res.cbam = cbam(a, ctx, e);
    res.quality = qualitySplit(res, ctx);
    return res;
  }

  /* How well is each tonne known? Four levels, from the strongest to the weakest basis.
     records = bills, meters, refill invoices, activity logs you supplied
     derived = worked out from an amount spent and a price or a spend factor
     plant   = estimated from the plant map (rating x load x hours), no bills
     own     = a number you marked as your own estimate */
  var Q_LABEL = { records: 'From your bills, meters or records', derived: 'Worked out from money spent and a price or factor', plant: 'Taken or estimated from the plant map (no bills or fuel records filed)', own: 'Your own estimate' };
  function qualitySplit(res, ctx) {
    var t = { records: 0, derived: 0, plant: 0, own: 0 }, t12 = { records: 0, derived: 0, plant: 0, own: 0 };
    res.fuels.rows.forEach(function (x) { if (!x.ok || !(x.co2e > 0)) return; var k = x.basis === 'My own estimate' ? 'own' : (x.basis === 'Worked out from spend and your price' ? 'derived' : (x.basis === 'From the plant map' ? 'plant' : 'records')); t[k] += x.co2e; t12[k] += x.co2e; });
    res.refrig.rows.forEach(function (x) { if (x.t > 0) { t.records += x.t; t12.records += x.t; } });
    var e = res.elec;
    if (e.ok && e.by) { ['records', 'derived', 'plant', 'own'].forEach(function (k) { var v = e.by[k] * e.ef; if (v > 0) { t[k] += v; t12[k] += v; } }); }
    res.s3.cats.forEach(function (c) {
      if (!(c.t > 0) || (c.status !== 'estimated' && c.status !== 'reported')) return;
      var k = /own estimate/i.test(c.quality) ? 'own' : (c.avail === 'spend' ? 'derived' : 'records');
      t[k] += c.t;
    });
    function pack(o) {
      var tot = o.records + o.derived + o.plant + o.own;
      return { total: tot, parts: ['records', 'derived', 'plant', 'own'].map(function (k) { return { key: k, label: Q_LABEL[k], t: o[k], pct: tot > 0 ? o[k] / tot * 100 : 0 }; }) };
    }
    var all = pack(t), s12 = pack(t12);
    all.estimatedPct = all.total > 0 ? (all.parts[1].t + all.parts[2].t + all.parts[3].t) / all.total * 100 : 0;
    s12.estimatedPct = s12.total > 0 ? (s12.parts[1].t + s12.parts[2].t + s12.parts[3].t) / s12.total * 100 : 0;
    return { all: all, s12: s12 };
  }
  return { inventory: inventory, fuels: fuels, refrig: refrig, electricity: electricity, scope3: scope3, audit: audit, cbam: cbam, irr: irr, measure: measure, monthOrder: monthOrder, S3_NAMES: S3_NAMES, S3_ACTIVITY: S3_ACTIVITY, S3_SPEND: S3_SPEND, S3_SUBMIT: S3_SUBMIT, gridEf: gridEf, Q_LABEL: Q_LABEL };
})();
if (typeof module !== 'undefined') module.exports = CALC;

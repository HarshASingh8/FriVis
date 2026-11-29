/* FriVis plant network engine.
   A factory is a graph: supply points, distribution, utilities, production machines and process steps, joined by flows
   (power, compressed air, cooling, heat, fuel, water, material). Nothing here is tied to one industry: the person adds any
   node and joins it to any other. Every node type can say how well it is working and which measures could help.
   Rules used throughout:
   - An energy figure is "measured" only when the person typed a measured power. Otherwise it is estimated from rating, load and hours, and says so.
   - A verdict needs data. Without it the answer is "Not enough data", never a guess.
   - Reference bands (kW per TR, kW per m3/min and similar) are indicative figures from common practice. Each card shows the band used, and where the
     person holds the maker's rated value that is used instead.
   - Savings come from the entered figures and named physics, or from a named rule of thumb that is shown with the figure. */
var NET = (function () {
  'use strict';
  function num(x) { return typeof x === 'number' && isFinite(x); }
  function pos(x) { return num(x) && x > 0; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  var GJ_PER_KWH = 0.0036, KWH_PER_GJ = 1000 / 3.6;

  var CATS = { source: 'Supply', dist: 'Distribution', util: 'Utilities', load: 'Production equipment', process: 'Process steps' };
  var KINDS = { power: 'Electric power', air: 'Compressed air', cooling: 'Cooling or chilled water', heat: 'Steam or heat', fuel: 'Fuel', water: 'Water', material: 'Material' };
  var VERDICT = { ok: 'Working well', check: 'Needs a look', poor: 'Under-performing', nodata: 'Not enough data', na: '' };
  var RANK = { ok: 0, nodata: 0, na: 0, check: 1, poor: 2 };
  var PASS = { panel: 1, meter: 1, process: 1, mat_in: 1, mat_out: 1 };

  /* ---------- fuels: constants for the stack-loss estimate (approximate Siegert constants) ---------- */
  var COMB = {
    gas: { k: 0.37, co2max: 11.9, extra: 0, o2t: 2.5, name: 'gas' },
    lpg: { k: 0.42, co2max: 13.9, extra: 0, o2t: 2.5, name: 'LPG' },
    oil: { k: 0.56, co2max: 15.4, extra: 0, o2t: 3.5, name: 'oil' },
    coal: { k: 0.63, co2max: 18.7, extra: 7, o2t: 5, name: 'coal' },
    bio: { k: 0.68, co2max: 20.0, extra: 12, o2t: 6, name: 'biomass' }
  };
  var OK_EFF = { gas: [88, 83], lpg: [88, 83], oil: [85, 80], coal: [78, 72], bio: [70, 64] };
  var STACK_TARGET = { gas: 180, lpg: 180, oil: 200, coal: 200, bio: 200 };
  function combClass(fuelId, factors) {
    var f = factors && factors.FUELS ? factors.FUELS.filter(function (x) { return x.id === fuelId; })[0] : null;
    if (fuelId === 'lpg') return 'lpg';
    if (!f) return 'oil';
    if (f.cls === 'gas') return 'gas';
    if (f.cls === 'solid') return f.bio ? 'bio' : 'coal';
    return 'oil';
  }
  /* Net-basis combustion efficiency from flue-gas O2 and stack temperature. */
  function stackEff(cls, o2, tg, ta) {
    var c = COMB[cls]; if (!c || !(o2 >= 0 && o2 < 20.5) || !num(tg) || !num(ta) || tg <= ta) return null;
    var co2 = c.co2max * (21 - o2) / 21;
    var qa = c.k * (tg - ta) / co2;
    return Math.max(0, 100 - qa - c.extra - 2);
  }
  function fuelGJ(factors, fuelId, unit, qty) {
    if (!factors || !pos(qty)) return null;
    var f = factors.FUELS.filter(function (x) { return x.id === fuelId; })[0]; if (!f) return null;
    var us = factors.UNITS[f.cls]; if (!us) return null;
    var u = us.filter(function (x) { return x[0] === unit; })[0]; if (!u) return null;
    return qty * u[2] * f.hc * factors.U.GJ_PER_MMBTU;
  }
  function fuelEfKgGJ(factors, fuelId) {
    var f = factors && factors.FUELS ? factors.FUELS.filter(function (x) { return x.id === fuelId; })[0] : null;
    if (!f) return null; return f.bio ? 0 : f.co2 / 1.055056;   /* kg CO2 per MMBtu converted to per GJ */
  }

  /* ---------- node type library ---------- */
  function F(k, l, t, o) { var f = { k: k, l: l, t: t || 'n' }; if (o) for (var x in o) f[x] = o[x]; return f; }
  var FUEL_SEL = [['natgas', 'Natural gas'], ['lpg', 'LPG'], ['diesel', 'Diesel / HSD'], ['fo6', 'Furnace oil / heavy fuel oil'], ['dist1', 'Light distillate / LDO'], ['kerosene', 'Kerosene'], ['bituminous', 'Coal, bituminous'], ['subbit', 'Coal, sub-bituminous'], ['coal_ind', 'Coal, mixed'], ['coke', 'Coal coke'], ['petcoke', 'Petroleum coke'], ['wood', 'Wood and wood residues'], ['agri', 'Agricultural residues (husk, bagasse)'], ['biogas', 'Biogas']];
  var FUEL_UNITS = { gas: [['m3', 'cubic metres'], ['km3', 'thousand cubic metres']], liquid: [['litre', 'litres'], ['kl', 'kilolitres']], solid: [['tonne', 'tonnes'], ['kg', 'kg']] };
  function unitsFor(factors, fuelId) {
    var f = factors && factors.FUELS ? factors.FUELS.filter(function (x) { return x.id === fuelId; })[0] : null;
    return f ? FUEL_UNITS[f.cls] : null;
  }
  var FUELF = [F('fuel', 'Fuel', 's', { opts: FUEL_SEL }), F('fuel_qty', 'Fuel used per year', 'n', { help: 'Quantity from invoices or tank logs.' }), F('fuel_unit', 'Unit', 'unit'), F('fuel_cost', 'Fuel price per unit', 'n', { opt: 1, help: 'Optional. Used to value fuel savings in money.' })];
  var HRS = F('hours', 'Running hours per year', 'n', { max: 8784, help: 'A factory on three shifts runs about 6,000 to 8,000 hours.' });
  var QTY = F('qty', 'Number of identical units', 'n', { min: 1, def: 1, int: 1 });
  var MEAS = F('meas_kw', 'Measured average power, kW (per unit)', 'n', { opt: 1, help: 'From a power analyser or a clamp meter log. If left blank, the energy is estimated from the rating and the load.' });
  var RATED = F('rated_kw', 'Rated power, kW (per unit)', 'n', {});
  var LOAD = F('load_pct', 'Average loading, %', 'n', { max: 150, opt: 1, def: 75, help: 'Used only when no measured power is given.' });

  var T = {};
  function def(o) { T[o.id] = o; }

  /* --- supply --- */
  def({ id: 'grid', cat: 'source', label: 'Grid supply', icon: 'grid', desc: 'Utility incomer: contract demand, maximum demand and power factor from the bill.',
    fields: [F('contract_kva', 'Contract demand, kVA', 'n'), F('md_kva', 'Highest recorded demand in the year, kVA', 'n', { opt: 1 }), F('pf', 'Average power factor on bills', 'n', { opt: 1, max: 1, help: 'A value between 0 and 1 (for example 0.96).' }), F('kv', 'Supply voltage, kV', 'sel', { opt: 1, opts: [['0.415', '0.415 (LT)'], ['11', '11'], ['22', '22'], ['33', '33'], ['66', '66'], ['132', '132 or above']] })],
    run: function (p, env) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] };
      var pf = p.pf != null ? p.pf : env.billPf, md = p.md_kva != null ? p.md_kva : env.billMd;
      if (pos(p.contract_kva) && pos(md)) {
        var u = md / p.contract_kva * 100; o.metrics.push(m('Demand used', r1(u), '% of contract', 'Between 70 and 100 is efficient. Below 60 you pay for demand you do not use; above 100 usually brings a penalty.'));
        o.checks.push(u > 100 ? ck('poor', 'Highest demand is above the contract demand (' + r1(u) + '%). Penalties usually apply.') : u < 60 ? ck('check', 'Only ' + r1(u) + '% of the contract demand is ever used. A lower contract demand may cut the fixed charge.') : ck('ok', 'Demand sits at ' + r1(u) + '% of the contract.'));
        if (u < 60) o.ecms.push({ id: 'cd', title: 'Review the contract demand', why: 'The highest demand recorded is ' + r1(md) + ' kVA against a contract of ' + p.contract_kva + ' kVA. Ask the utility to lower the contract demand to about ' + Math.ceil(md * 1.1) + ' kVA (the peak plus 10%).', kwh: 0, money: null, needs: [], basis: 'Fixed charges depend on your tariff, so the money value is left for you to enter.', conf: 'rule', life: 5, kind: 'demand' });
      } else o.missing.push('contract and recorded demand');
      if (pos(pf)) { o.metrics.push(m('Power factor', r2(pf), '', 'Utilities commonly reward 0.95 or above and charge below 0.90 or 0.85; check your tariff.')); o.checks.push(pf >= 0.97 ? ck('ok', 'Power factor is ' + r2(pf) + '.') : pf >= 0.92 ? ck('check', 'Power factor ' + r2(pf) + ' is below the level where most tariffs give an incentive.') : ck('poor', 'Power factor ' + r2(pf) + ' is low. Penalties or lost incentive are likely.')); }
      return o;
    } });
  def({ id: 'dg', cat: 'source', label: 'Diesel generator set', icon: 'gen', desc: 'Backup or captive diesel set. Checks fuel efficiency and loading.',
    fields: [F('rated_kva', 'Rated output, kVA', 'n'), F('pf', 'Rated power factor', 'n', { def: 0.8, max: 1, opt: 1 }), F('hours', 'Running hours per year', 'n', { max: 8784 }), F('litres', 'Diesel used per year, litres', 'n'), F('kwh_gen', 'Electricity generated per year, kWh', 'n', { help: 'From the set\'s energy meter.' }), F('diesel_price', 'Diesel price, per litre', 'n', { opt: 1 })],
    run: function (p, env) {
      var o = { checks: [], metrics: [], ecms: [], missing: [], gen: pos(p.kwh_gen) ? p.kwh_gen : null };
      if (pos(p.litres)) { var gj0 = fuelGJ(env.factors, 'diesel', 'litre', p.litres); if (gj0 != null) { o.gj = gj0; o.fuel = 'diesel'; } }
      if (pos(p.litres) && pos(p.kwh_gen)) {
        var eff = p.kwh_gen / p.litres; o.metrics.push(m('Fuel efficiency', r2(eff), 'kWh per litre', 'Good sets give about 3.3 or more at 75% load or higher. Lightly loaded sets give much less.'));
        o.checks.push(eff >= 3.3 ? ck('ok', 'The set gives ' + r2(eff) + ' kWh per litre.') : eff >= 2.8 ? ck('check', 'The set gives ' + r2(eff) + ' kWh per litre, below the 3.3 of a well-loaded set.') : ck('poor', 'The set gives only ' + r2(eff) + ' kWh per litre. It is probably lightly loaded or in poor condition.'));
        if (pos(p.diesel_price)) { var c = p.diesel_price / eff; o.metrics.push(m('Cost of own power', r2(c), 'per kWh', 'Compare with your grid tariff.')); if (pos(env.tariff)) o.checks.push(c > env.tariff * 1.5 ? ck('check', 'Own power costs ' + r2(c) + ' per kWh against ' + r2(env.tariff) + ' from the grid.') : ck('ok', 'Own power cost is within range of grid.')); }
        if (eff < 3.3) {
          var lit = p.litres - p.kwh_gen / 3.3, g = fuelGJ(env.factors, 'diesel', 'litre', lit);
          o.ecms.push({ id: 'dgload', title: 'Load the set better, or stop running it lightly loaded', why: 'Running at 3.3 kWh per litre instead of ' + r2(eff) + ' would use less diesel for the same electricity.', gj: g != null ? g : lit * 0.0386, fuel: 'diesel', kwh: null, needs: [], basis: 'Fuel saved = litres used minus litres needed at 3.3 kWh per litre (a good-practice figure for a well-loaded set). Converted to energy with the diesel heating value in the factor table.', conf: 'rule', life: 5, kind: 'fuel', fuelLitres: lit });
        }
      } else o.missing.push('diesel used and electricity generated');
      if (pos(p.rated_kva) && pos(p.kwh_gen) && pos(p.hours)) {
        var kw = p.rated_kva * (p.pf || 0.8), load = p.kwh_gen / p.hours / kw * 100; o.metrics.push(m('Average loading', r1(load), '%', 'Sets are most efficient between 60 and 85%.'));
        if (load < 40) o.checks.push(ck('check', 'Average loading is only ' + r1(load) + '%.'));
      }
      return o;
    } });
  def({ id: 'solar', cat: 'source', label: 'Solar PV plant', icon: 'sun', desc: 'Rooftop or ground-mount plant. Checks yearly output against size.',
    fields: [F('kwp', 'Installed size, kWp', 'n'), F('kwh_gen', 'Electricity generated per year, kWh', 'n')],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [], gen: pos(p.kwh_gen) ? p.kwh_gen : null };
      if (pos(p.kwp) && pos(p.kwh_gen)) {
        var cuf = p.kwh_gen / (p.kwp * 8760) * 100; o.metrics.push(m('Capacity utilisation', r1(cuf), '%', 'Plants in most of India deliver about 15 to 20%.'));
        o.checks.push(cuf >= 15 ? ck('ok', 'The plant runs at ' + r1(cuf) + '% capacity utilisation.') : cuf >= 12 ? ck('check', 'Output is a little low at ' + r1(cuf) + '%. Check soiling and shading.') : ck('poor', 'Output is low at ' + r1(cuf) + '%. Check soiling, shading, inverter faults.'));
        if (cuf < 15) o.ecms.push({ id: 'pvclean', title: 'Clean, inspect and repair the PV plant', why: 'Bringing output to 15% utilisation would add electricity.', kwh: p.kwp * 8760 * 0.15 - p.kwh_gen, needs: [], basis: '15% is the lower end of typical output; the plant is at ' + r1(cuf) + '%.', conf: 'rule', life: 5, kind: 'elec', onsite: true });
      } else o.missing.push('size and yearly output');
      return o;
    } });

  /* --- distribution --- */
  def({ id: 'transformer', cat: 'dist', label: 'Transformer', icon: 'tx', desc: 'Step-down transformer. Checks loading and works out its losses.',
    fields: [QTY, F('rated_kva', 'Rated size, kVA (per unit)', 'n'), F('nll_kw', 'No-load loss, kW (per unit)', 'n', { opt: 1, help: 'From the nameplate or test certificate. Typical 100 to 1000 kVA units lose 0.2 to 1.5 kW.' }), F('fll_kw', 'Full-load (copper) loss, kW (per unit)', 'n', { opt: 1 }), F('load_kva', 'Average load, kVA (all units together)', 'n', { opt: 1, help: 'From a meter log. Or give average kW and power factor instead.' }), F('avg_kw', 'Average load, kW (all units together)', 'n', { opt: 1 }), F('pf', 'Power factor', 'n', { opt: 1, max: 1 }), F('en_hours', 'Hours energised per year', 'n', { max: 8784, def: 8760, opt: 1 }), F('load_hours', 'Hours carrying load per year', 'n', { max: 8784, opt: 1 })],
    run: function (p, env) {
      var o = { checks: [], metrics: [], ecms: [], missing: [], lossKwh: null, cuKwh: 0 };
      var q = pos(p.qty) ? p.qty : 1, S = p.rated_kva * q, en = pos(p.en_hours) ? p.en_hours : 8760, lh = pos(p.load_hours) ? p.load_hours : en;
      var L = pos(p.load_kva) ? p.load_kva : (pos(p.avg_kw) && pos(p.pf) ? p.avg_kw / p.pf : null);
      if (!pos(p.rated_kva)) { o.missing.push('rated size'); return o; }
      if (L == null) { o.missing.push('average load'); return o; }
      var x = L / S; o.metrics.push(m('Loading', r1(x * 100), '% of rating', 'Efficiency peaks at about 40 to 60% load. Below 25% the no-load loss dominates.'));
      o.checks.push(x > 1 ? ck('poor', 'Loading is above 100% of the rating.') : x > 0.95 ? ck('check', 'Loading is ' + r1(x * 100) + '%, with no room to spare.') : x < 0.25 ? ck('poor', 'Loading is only ' + r1(x * 100) + '%. The transformer is far larger than the load.') : x < 0.4 ? ck('check', 'Loading is ' + r1(x * 100) + '%, on the low side.') : ck('ok', 'Loading is ' + r1(x * 100) + '%.'));
      if (pos(p.nll_kw) && pos(p.fll_kw)) {
        var nll = p.nll_kw * q, fll = p.fll_kw * q, cu = fll * x * x * lh, nl = nll * en; o.lossKwh = cu + nl; o.cuKwh = cu;
        var po = L * (pos(p.pf) ? p.pf : 0.9), eta = po / (po + nll + fll * x * x) * 100;
        o.metrics.push(m('Efficiency at this load', r2(eta), '%', 'Well-loaded distribution transformers reach 98 to 99%.'));
        o.metrics.push(m('Yearly losses', Math.round(o.lossKwh), 'kWh', 'No-load loss all year plus copper loss at the actual load.'));
        o.metrics.push(m('Best-efficiency loading', r1(Math.sqrt(p.nll_kw / p.fll_kw) * 100), '% of rating', 'The load at which the iron and copper losses are equal.'));
        if (eta < 97.5) o.checks.push(ck('check', 'Efficiency at this load is ' + r2(eta) + '%.'));
        o.ecms.push({ id: 'amorph', title: 'Low-loss (amorphous-core) transformer on replacement', why: 'An amorphous-core unit commonly cuts the no-load loss by about two thirds. This unit loses ' + Math.round(nl) + ' kWh a year with no load alone.', kwh: 0.65 * nl, needs: [], basis: 'Saving = 65% of no-load loss (a typical figure for amorphous cores) times hours energised.', conf: 'rule', life: 20, kind: 'elec' });
        if (q > 1 && x < 0.35) o.ecms.push({ id: 'switchoff', title: 'Run one transformer and keep the other off', why: 'With ' + q + ' units at ' + r1(x * 100) + '% loading, one unit could carry the load and the other stays off.', kwh: p.nll_kw * en, needs: [], basis: 'Saving = the no-load loss of one unit for the hours it is off. Check that one unit can carry the peak.', conf: 'formula', life: 10, kind: 'elec' });
      } else o.missing.push('no-load and full-load losses');
      return o;
    } });
  def({ id: 'servo', cat: 'dist', label: 'Servo voltage stabiliser', icon: 'servo', desc: 'Corrects voltage. It always adds a small loss, and is not needed if the supply is steady.',
    fields: [QTY, F('kva', 'Rated size, kVA (per unit)', 'n'), F('load_kw', 'Average load through it, kW (all units)', 'n'), F('eff_pct', 'Efficiency, %', 'n', { opt: 1, max: 100, def: 97, help: 'Nameplate value. If you do not know, 97% is typical.' }), F('hours', 'Hours in service per year', 'n', { max: 8784 }), F('v_min', 'Lowest incoming voltage seen, V', 'n', { opt: 1 }), F('v_max', 'Highest incoming voltage seen, V', 'n', { opt: 1 }), F('needed', 'Is it needed?', 'sel', { opt: 1, opts: [['yes', 'Yes, the supply swings widely'], ['no', 'No, the supply is steady'], ['unsure', 'Not sure']] })],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [], lossKwh: null };
      if (!(pos(p.load_kw) && pos(p.hours))) { o.missing.push('load and hours'); return o; }
      var eff = (pos(p.eff_pct) ? p.eff_pct : 97) / 100, loss = p.load_kw * (1 / eff - 1) * p.hours; o.lossKwh = loss;
      o.metrics.push(m('Yearly loss in the stabiliser', Math.round(loss), 'kWh', 'Load times the efficiency gap times hours.'));
      var steady = pos(p.v_min) && pos(p.v_max) && p.v_min >= 415 * 0.94 && p.v_max <= 415 * 1.06;
      if (p.needed === 'no' || steady) { o.checks.push(ck('poor', steady ? 'The incoming voltage stayed between ' + p.v_min + ' and ' + p.v_max + ' V, within 6% of 415 V. The stabiliser may not be needed.' : 'You say the supply is steady, so the stabiliser only wastes energy.')); o.ecms.push({ id: 'bypass', title: 'Bypass or remove the servo stabiliser', why: 'It loses ' + Math.round(loss) + ' kWh a year and the voltage is steady. Check the voltage across a full year, including summer peaks, before bypassing.', kwh: loss, needs: [], basis: 'Saving = the whole stabiliser loss.', conf: 'formula', life: 10, kind: 'elec' }); }
      else o.checks.push(eff < 0.96 ? ck('check', 'Efficiency of ' + r1(eff * 100) + '% is lower than the 97 to 98% of good units.') : ck('ok', 'The stabiliser loses about ' + r1((1 - eff) * 100) + '% of the load.'));
      return o;
    } });
  def({ id: 'apfc', cat: 'dist', label: 'Capacitor bank (APFC)', icon: 'cap', desc: 'Improves power factor. Checks the actual factor on the bills against the target.',
    fields: [F('kvar', 'Installed capacity, kVAr', 'n', { opt: 1 }), F('avg_kw', 'Average plant load, kW', 'n'), F('pf_now', 'Average power factor now', 'n', { max: 1, help: 'From the bills or a meter.' }), F('pf_target', 'Target power factor', 'n', { max: 1, def: 0.99, opt: 1 })],
    run: function (p, env) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] };
      var pf = pos(p.pf_now) ? p.pf_now : env.billPf; if (!pos(pf) || pf > 1) { o.missing.push('power factor'); return o; }
      var tg = pos(p.pf_target) && p.pf_target <= 1 ? p.pf_target : 0.99;
      o.metrics.push(m('Power factor', r2(pf), '', 'Most tariffs reward 0.95 or higher.'));
      o.checks.push(pf >= 0.97 ? ck('ok', 'Power factor is ' + r2(pf) + '.') : pf >= 0.92 ? ck('check', 'Power factor ' + r2(pf) + ' could be raised to ' + tg + '.') : ck('poor', 'Power factor ' + r2(pf) + ' is low.'));
      if (pos(p.avg_kw) && pf < tg) {
        var kv = p.avg_kw * (Math.tan(Math.acos(pf)) - Math.tan(Math.acos(tg))); o.metrics.push(m('Extra capacitors to reach ' + tg, Math.round(kv), 'kVAr', 'Load times the difference in tan of the angle before and after.'));
        var kvaCut = p.avg_kw / pf - p.avg_kw / tg; o.metrics.push(m('Demand cut', Math.round(kvaCut), 'kVA', 'Less apparent power drawn from the grid and the transformers.'));
        var cuBase = env.cuKwh;
        o.ecms.push({ id: 'pf', title: 'Raise the power factor to ' + tg, why: 'Add about ' + Math.round(kv) + ' kVAr. This lowers demand by about ' + Math.round(kvaCut) + ' kVA and trims copper losses upstream.', kwh: pos(cuBase) ? cuBase * (1 - Math.pow(pf / tg, 2)) : null, needs: pos(cuBase) ? [] : ['transformer losses (add the no-load and full-load loss of your transformers)'], basis: 'Copper loss varies as 1 divided by power factor squared. Applied to the transformer copper loss in the network. Savings in the demand charge or incentive depend on your tariff and are not counted.', conf: 'formula', life: 10, kind: 'elec' });
      }
      return o;
    } });
  def({ id: 'panel', cat: 'dist', label: 'Panel, MCC or PCC', icon: 'panel', desc: 'A distribution point. Add a sub-meter reading to check that the loads behind it add up.',
    fields: [F('kwh_year', 'Sub-meter reading for the year, kWh', 'n', { opt: 1, help: 'If this panel has its own energy meter. FriVis compares it with the loads you connect behind it.' }), F('loss_pct', 'Cable and busbar loss, %', 'n', { opt: 1, max: 20, help: 'Usually 1 to 3%.' })],
    run: function () { return { checks: [], metrics: [], ecms: [], missing: [] }; } });
  def({ id: 'meter', cat: 'dist', label: 'Energy meter', icon: 'meter', desc: 'A meter on one line. Gives a measured yearly figure for what is behind it.',
    fields: [F('kwh_year', 'Meter reading for the year, kWh', 'n')],
    run: function () { return { checks: [], metrics: [], ecms: [], missing: [] }; } });

  /* --- utilities --- */
  var COMPR = { screw: ['Screw, load / unload', 7.5, 9], vfd: ['Screw, variable speed', 7.5, 9], oilfree: ['Screw, oil-free', 9, 11], recip: ['Reciprocating', 9, 11], centri: ['Centrifugal', 6.5, 8] };
  def({ id: 'compressor', cat: 'util', label: 'Air compressor', icon: 'air', desc: 'Screw, reciprocating or centrifugal. Checks power per unit of air, unloaded running and leakage.',
    fields: [F('ctype', 'Type', 'sel', { opts: Object.keys(COMPR).map(function (k) { return [k, COMPR[k][0]]; }) }), QTY, RATED, F('fad', 'Air delivered, m3 per minute (per unit)', 'n', { opt: 1, help: 'Free air delivery from a test. If not available, use the maker\'s rated value.' }), MEAS, F('pressure_bar', 'Delivery pressure, bar', 'n', { opt: 1 }), F('req_bar', 'Pressure actually needed at the machines, bar', 'n', { opt: 1 }), F('unload_pct', 'Share of time unloaded, %', 'n', { opt: 1, max: 100 }), F('leak_pct', 'Leakage, % of air produced', 'n', { opt: 1, max: 100, help: 'From a load / unload leakage test.' }), F('rated_spc', 'Maker\'s rated power per m3 per minute', 'n', { opt: 1 }), HRS, LOAD],
    run: function (p, env) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, q = pos(p.qty) ? p.qty : 1, b = COMPR[p.ctype] || COMPR.screw;
      var kw = pos(p.meas_kw) ? p.meas_kw : (pos(p.rated_kw) ? p.rated_kw * (pos(p.load_pct) ? p.load_pct : 75) / 100 : null);
      if (pos(p.meas_kw) && pos(p.fad)) {
        var spc = p.meas_kw / p.fad; o.metrics.push(m('Power per m3 of air', r2(spc), 'kW per m3/min', pos(p.rated_spc) ? 'Maker\'s figure: ' + p.rated_spc + '. Up to 10% above is normal.' : 'Typical for this type at 7 bar: ' + b[1] + ' or less is good; above ' + b[2] + ' is poor (indicative).'));
        if (pos(p.rated_spc)) { var ratio = spc / p.rated_spc; o.checks.push(ratio <= 1.1 ? ck('ok', 'Power per unit of air is within 10% of the maker\'s figure.') : ratio <= 1.25 ? ck('check', 'Power per unit of air is ' + r1((ratio - 1) * 100) + '% above the maker\'s figure.') : ck('poor', 'Power per unit of air is ' + r1((ratio - 1) * 100) + '% above the maker\'s figure.')); }
        else o.checks.push(spc <= b[1] ? ck('ok', 'Power per unit of air is ' + r2(spc) + ', within the indicative band.') : spc <= b[2] ? ck('check', 'Power per unit of air is ' + r2(spc) + ', above the ' + b[1] + ' of a good ' + b[0].toLowerCase() + ' machine.') : ck('poor', 'Power per unit of air is ' + r2(spc) + ', well above the indicative ' + b[1] + '.'));
      } else o.missing.push('measured power and air delivered');
      if (pos(p.unload_pct)) { o.metrics.push(m('Time unloaded', r1(p.unload_pct), '%', 'An unloaded screw compressor still draws about a quarter to a third of full power.')); if (p.unload_pct > 30) o.checks.push(ck('poor', 'The compressor runs unloaded ' + r1(p.unload_pct) + '% of the time.')); else if (p.unload_pct > 15) o.checks.push(ck('check', 'The compressor runs unloaded ' + r1(p.unload_pct) + '% of the time.')); }
      if (pos(p.leak_pct) || p.leak_pct === 0) { o.metrics.push(m('Leakage', r1(p.leak_pct), '% of air', 'Well-kept plants lose under 10%; many lose 25 to 30%.')); o.checks.push(p.leak_pct > 20 ? ck('poor', 'Leakage is ' + r1(p.leak_pct) + '% of the air made.') : p.leak_pct > 10 ? ck('check', 'Leakage is ' + r1(p.leak_pct) + '%.') : ck('ok', 'Leakage is ' + r1(p.leak_pct) + '%.')); }
      if (pos(p.pressure_bar) && pos(p.req_bar) && p.pressure_bar - p.req_bar > 0.5) o.checks.push(ck('check', 'Delivery pressure is ' + r1(p.pressure_bar - p.req_bar) + ' bar above what the machines need.'));
      if (kw != null && pos(p.hours)) {
        var tot = kw * q * p.hours;
        if (pos(p.leak_pct) && p.leak_pct > 10) o.ecms.push({ id: 'leak', title: 'Find and fix air leaks', why: 'Leakage is ' + r1(p.leak_pct) + '% of the air produced. Bringing it to 10% saves that share of compressor energy.', kwh: tot * (p.leak_pct - 10) / 100, needs: [], basis: 'Saving = compressor energy times (leakage minus 10%). Leaks cost the same as productive air.', conf: 'formula', life: 3, kind: 'elec' });
        else if (p.leak_pct == null) o.ecms.push({ id: 'leaktest', title: 'Run a leakage test', why: 'You have not entered the leakage. Most plants lose 20 to 30%. A simple load / unload test gives the figure.', kwh: null, needs: ['leakage %'], basis: '', conf: 'rule', life: 3, kind: 'elec' });
        if (pos(p.pressure_bar) && pos(p.req_bar) && p.pressure_bar - p.req_bar > 0.5) o.ecms.push({ id: 'press', title: 'Lower the delivery pressure', why: 'The set pressure is ' + p.pressure_bar + ' bar and ' + p.req_bar + ' bar is enough at the machines.', kwh: tot * 0.07 * (p.pressure_bar - p.req_bar), needs: [], basis: 'About 7% of compressor power for each bar, a widely used rule of thumb. Check the pressure drop in the pipework first.', conf: 'rule', life: 3, kind: 'elec' });
        if (p.ctype !== 'vfd' && pos(p.unload_pct) && p.unload_pct > 15) o.ecms.push({ id: 'vsd', title: 'Fit a variable-speed compressor or a controller', why: 'The unit runs unloaded ' + r1(p.unload_pct) + '% of the time.', kwh: tot * p.unload_pct / 100 * 0.27, needs: [], basis: 'Unloaded time times a quarter of full power (a typical unloaded draw is 25 to 30%). Assumes variable speed removes that loss.', conf: 'rule', life: 10, kind: 'elec' });
        o.ecms.push({ id: 'whr', title: 'Recover compressor heat for hot water or process', why: 'Most of a compressor\'s input leaves as heat, which can heat water or air. This is heat, not electricity.', kwh: null, thermalKwh: tot * 0.6, needs: [], basis: 'About 60% of input energy is recoverable as heat for a water-cooled or oil-cooled unit (a rule of thumb). Valuable only if you have a use for low-grade heat nearby.', conf: 'rule', life: 8, kind: 'heat' });
      }
      o.kw = kw; return o;
    } });
  def({ id: 'chiller', cat: 'util', label: 'Chiller', icon: 'chill', desc: 'Air-cooled or water-cooled. Checks power per tonne of refrigeration and part-load running.',
    fields: [F('ctype', 'Type', 'sel', { opts: [['air', 'Air-cooled'], ['water', 'Water-cooled']] }), QTY, F('cap_tr', 'Rated capacity, TR (per unit)', 'n'), MEAS, RATED, F('flow_m3h', 'Chilled water flow, m3 per hour', 'n', { opt: 1 }), F('t_ret', 'Chilled water return temperature, °C', 'n', { opt: 1, neg: 1 }), F('t_sup', 'Chilled water supply temperature, °C', 'n', { opt: 1, neg: 1 }), HRS, LOAD],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, q = pos(p.qty) ? p.qty : 1, wc = p.ctype === 'water';
      var kw = pos(p.meas_kw) ? p.meas_kw : (pos(p.rated_kw) ? p.rated_kw * (pos(p.load_pct) ? p.load_pct : 75) / 100 : null);
      if (pos(p.flow_m3h) && num(p.t_ret) && num(p.t_sup) && p.t_ret > p.t_sup) {
        var tr = p.flow_m3h * 1000 * (p.t_ret - p.t_sup) / 3024; o.metrics.push(m('Cooling delivered', r1(tr), 'TR', '1 TR = 3,024 kcal per hour. Worked out from flow and temperature difference.'));
        if (pos(p.meas_kw)) {
          var kwtr = p.meas_kw * q / tr; var okb = wc ? 0.85 : 1.3, chb = wc ? 1.05 : 1.6;
          o.metrics.push(m('Power per TR', r2(kwtr), 'kW per TR', 'Indicative bands: ' + (wc ? 'water-cooled 0.85 or less is good, above 1.05 is poor' : 'air-cooled 1.3 or less is good, above 1.6 is poor') + '. Includes the compressor only unless your meter covers fans and pumps.'));
          o.checks.push(kwtr <= okb ? ck('ok', 'The chiller uses ' + r2(kwtr) + ' kW per TR.') : kwtr <= chb ? ck('check', 'The chiller uses ' + r2(kwtr) + ' kW per TR, above the ' + okb + ' of a good machine.') : ck('poor', 'The chiller uses ' + r2(kwtr) + ' kW per TR, well above the ' + okb + ' of a good machine.'));
          if (kwtr > okb && pos(p.hours)) o.ecms.push({ id: 'chgap', title: 'Bring the chiller close to good-practice efficiency', why: 'Cleaning condenser and evaporator, checking refrigerant charge, water treatment and set-points can bring it towards ' + okb + ' kW per TR.', kwh: (kwtr - okb) * tr * p.hours, needs: [], basis: 'Upper bound: the gap to the indicative good band times the cooling delivered times hours. Not all of it is recoverable.', conf: 'rule', life: 5, kind: 'elec', upper: true });
        } else o.missing.push('measured power');
        if (pos(p.cap_tr)) { var ld = tr / (p.cap_tr * q) * 100; o.metrics.push(m('Loading', r1(ld), '% of capacity', 'Below 40% most chillers run inefficiently.')); if (ld < 40) o.checks.push(ck('check', 'The chiller runs at ' + r1(ld) + '% of capacity, a part-load zone with poor efficiency.')); }
      } else o.missing.push('flow and temperatures');
      if (kw != null && pos(p.hours)) o.ecms.push({ id: 'chsp', title: 'Raise the chilled water set-point by 1°C where the process allows', why: 'A higher evaporator temperature lowers compressor work.', kwh: kw * q * p.hours * 0.03, needs: [], basis: 'About 3% of chiller power for each °C, a common rule of thumb. Check the process temperature requirement first.', conf: 'rule', life: 10, kind: 'elec' });
      o.kw = kw; return o;
    } });
  def({ id: 'ctower', cat: 'util', label: 'Cooling tower', icon: 'tower', desc: 'Checks how close it cools the water to the wet-bulb limit.',
    fields: [QTY, F('fan_kw', 'Fan power, kW (per unit)', 'n'), F('t_hot', 'Water in, °C', 'n', { opt: 1 }), F('t_cold', 'Water out, °C', 'n', { opt: 1 }), F('t_wb', 'Wet-bulb temperature, °C', 'n', { opt: 1, help: 'Of the ambient air at the time of the reading.' }), F('vfd', 'Fan has a variable-speed drive?', 'sel', { opt: 1, opts: [['yes', 'Yes'], ['no', 'No']] }), HRS, LOAD],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, q = pos(p.qty) ? p.qty : 1;
      var kw = pos(p.fan_kw) ? p.fan_kw * (pos(p.load_pct) ? p.load_pct : 100) / 100 : null;
      if (num(p.t_hot) && num(p.t_cold) && num(p.t_wb) && p.t_hot > p.t_cold && p.t_cold > p.t_wb) {
        var rng = p.t_hot - p.t_cold, app = p.t_cold - p.t_wb, eff = rng / (rng + app) * 100;
        o.metrics.push(m('Effectiveness', r1(eff), '%', 'Range divided by range plus approach. About 60 to 70% is typical for a healthy tower.'));
        o.checks.push(eff >= 60 ? ck('ok', 'Effectiveness is ' + r1(eff) + '%.') : eff >= 45 ? ck('check', 'Effectiveness is ' + r1(eff) + '%. Check fill, nozzles and airflow.') : ck('poor', 'Effectiveness is only ' + r1(eff) + '%.'));
      } else o.missing.push('water and wet-bulb temperatures');
      if (kw != null && pos(p.hours) && p.vfd !== 'yes') o.ecms.push({ id: 'ctvfd', title: 'Fit a variable-speed drive or temperature control on the fan', why: 'A fan at 80% speed uses about half the power (the cube law).', kwh: kw * q * p.hours * 0.25, needs: [], basis: 'Assumes the fan can run at about 90% average speed: power falls as the cube of speed, a saving of about 27%; taken as 25%. Confirm with the temperature data.', conf: 'rule', life: 10, kind: 'elec' });
      o.kw = kw; return o;
    } });
  def({ id: 'pump', cat: 'util', label: 'Pump', icon: 'pump', desc: 'Checks overall efficiency from flow, head and measured power, and throttling.',
    fields: [F('ptype', 'Duty', 'sel', { opts: [['cw', 'Cooling or chilled water'], ['process', 'Process'], ['feed', 'Boiler feed'], ['bore', 'Borewell or transfer'], ['other', 'Other']] }), QTY, RATED, MEAS, F('flow_m3h', 'Flow, m3 per hour (per unit)', 'n', { opt: 1 }), F('head_m', 'Head, metres (per unit)', 'n', { opt: 1, help: 'Discharge pressure minus suction pressure, in metres of water (1 bar = 10.2 m).' }), F('throttle', 'Is the discharge valve throttled?', 'sel', { opt: 1, opts: [['no', 'No, wide open'], ['part', 'Partly closed'], ['heavy', 'Heavily closed']] }), HRS, LOAD],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, q = pos(p.qty) ? p.qty : 1;
      var kw = pos(p.meas_kw) ? p.meas_kw : (pos(p.rated_kw) ? p.rated_kw * (pos(p.load_pct) ? p.load_pct : 75) / 100 : null);
      if (pos(p.meas_kw) && pos(p.flow_m3h) && pos(p.head_m)) {
        var eff = p.flow_m3h * p.head_m / (367 * p.meas_kw) * 100; o.metrics.push(m('Overall efficiency (pump and motor)', r1(eff), '%', 'Flow times head divided by 367 times input power, for water. Good pump sets reach 55 to 70%.'));
        o.checks.push(eff > 100 ? ck('check', 'The efficiency works out above 100%, so the flow, head or power figure is wrong.') : eff >= 55 ? ck('ok', 'Pump and motor together are ' + r1(eff) + '% efficient.') : eff >= 40 ? ck('check', 'Pump and motor together are ' + r1(eff) + '% efficient. Check the operating point.') : ck('poor', 'Pump and motor together are only ' + r1(eff) + '% efficient.'));
        if (eff <= 100 && eff < 55 && pos(p.hours)) o.ecms.push({ id: 'pumpeff', title: 'Right-size or replace the pump', why: 'Moving to a well-matched pump at about 65% would cut the input power for the same duty.', kwh: p.meas_kw * q * p.hours * (1 - eff / 65), needs: [], basis: 'Saving = power times (1 minus present efficiency over 65%). 65% is a good-practice target for a pump set.', conf: 'rule', life: 10, kind: 'elec' });
      } else o.missing.push('measured power, flow and head');
      if (p.throttle === 'heavy' || p.throttle === 'part') {
        o.checks.push(ck(p.throttle === 'heavy' ? 'poor' : 'check', 'The discharge valve is ' + (p.throttle === 'heavy' ? 'heavily' : 'partly') + ' closed. Energy is lost across the valve.'));
        if (kw != null && pos(p.hours)) o.ecms.push({ id: 'pumpvfd', title: 'Variable-speed drive or trimmed impeller instead of throttling', why: 'Throttling wastes the pump\'s head across the valve. Slowing the pump gives the same flow for less power.', kwh: kw * q * p.hours * (p.throttle === 'heavy' ? 0.3 : 0.15), needs: [], basis: 'A saving of ' + (p.throttle === 'heavy' ? '30' : '15') + '% of pump power when the valve is ' + (p.throttle === 'heavy' ? 'heavily' : 'partly') + ' closed, a rule of thumb from the cube law. Confirm with the flow profile.', conf: 'rule', life: 10, kind: 'elec' });
      }
      o.kw = kw; return o;
    } });
  def({ id: 'fan', cat: 'util', label: 'Fan or blower', icon: 'fan', desc: 'Checks efficiency from flow, pressure and measured power, and damper throttling.',
    fields: [F('ftype', 'Duty', 'sel', { opts: [['id', 'ID or FD fan'], ['exh', 'Exhaust or ventilation'], ['ahu', 'Air-handling unit'], ['blower', 'Process blower'], ['other', 'Other']] }), QTY, RATED, MEAS, F('flow_m3s', 'Air flow, m3 per second (per unit)', 'n', { opt: 1 }), F('pressure_pa', 'Total pressure, Pa', 'n', { opt: 1 }), F('damper', 'Is air throttled by a damper?', 'sel', { opt: 1, opts: [['no', 'No'], ['part', 'Partly'], ['heavy', 'Heavily']] }), HRS, LOAD],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, q = pos(p.qty) ? p.qty : 1;
      var kw = pos(p.meas_kw) ? p.meas_kw : (pos(p.rated_kw) ? p.rated_kw * (pos(p.load_pct) ? p.load_pct : 75) / 100 : null);
      if (pos(p.meas_kw) && pos(p.flow_m3s) && pos(p.pressure_pa)) {
        var eff = p.flow_m3s * p.pressure_pa / (1000 * p.meas_kw) * 100; o.metrics.push(m('Overall efficiency', r1(eff), '%', 'Flow times pressure divided by input power. Good fan sets reach 55% or more.'));
        o.checks.push(eff > 100 ? ck('check', 'The efficiency works out above 100%, so the flow, pressure or power figure is wrong.') : eff >= 55 ? ck('ok', 'Fan and motor together are ' + r1(eff) + '% efficient.') : eff >= 40 ? ck('check', 'Fan and motor together are ' + r1(eff) + '% efficient.') : ck('poor', 'Fan and motor together are only ' + r1(eff) + '% efficient.'));
        if (eff <= 100 && eff < 55 && pos(p.hours)) o.ecms.push({ id: 'fanimp', title: 'Replace the impeller or fan with a high-efficiency one', why: 'Moving to about 65% for the same duty cuts the power.', kwh: p.meas_kw * q * p.hours * (1 - eff / 65), needs: [], basis: 'Saving = power times (1 minus present efficiency over 65%).', conf: 'rule', life: 10, kind: 'elec' });
      } else o.missing.push('measured power, flow and pressure');
      if (p.damper === 'part' || p.damper === 'heavy') {
        o.checks.push(ck(p.damper === 'heavy' ? 'poor' : 'check', 'Air is throttled by a damper.'));
        if (kw != null && pos(p.hours)) o.ecms.push({ id: 'fanvfd', title: 'Replace the damper with a variable-speed drive', why: 'A damper adds resistance and wastes fan power; a drive slows the fan.', kwh: kw * q * p.hours * (p.damper === 'heavy' ? 0.3 : 0.15), needs: [], basis: 'A saving of ' + (p.damper === 'heavy' ? '30' : '15') + '% of fan power (a rule of thumb from the fan laws). Confirm with the flow profile.', conf: 'rule', life: 10, kind: 'elec' });
      }
      o.kw = kw; return o;
    } });
  var IE = { ie1: [0.84, 0.89, 0.93], ie2: [0.87, 0.915, 0.94], ie3: [0.89, 0.93, 0.95], ie4: [0.91, 0.945, 0.96] };
  function ieEff(cls, kw) { var i = kw < 7.5 ? 0 : kw <= 75 ? 1 : 2; return (IE[cls] || IE.ie1)[i]; }
  def({ id: 'motor', cat: 'util', label: 'Motor-driven equipment', icon: 'motor', desc: 'Any motor-driven machine. Checks loading and motor efficiency class.',
    fields: [F('drives', 'What it drives', 't', { opt: 1 }), QTY, F('shaft_kw', 'Rated motor power, kW (per unit)', 'n'), F('meas_kw', 'Measured input power, kW (per unit)', 'n', { opt: 1 }), F('ie', 'Efficiency class', 'sel', { opts: [['ie1', 'IE1 or old standard'], ['ie2', 'IE2'], ['ie3', 'IE3'], ['ie4', 'IE4'], ['rew', 'Rewound more than once']] }), F('variable', 'Does the load vary a lot?', 'sel', { opt: 1, opts: [['yes', 'Yes'], ['no', 'No, steady']] }), HRS, LOAD],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, q = pos(p.qty) ? p.qty : 1;
      var cls = p.ie === 'rew' ? 'ie1' : p.ie, eff = pos(p.shaft_kw) ? ieEff(cls, p.shaft_kw) - (p.ie === 'rew' ? 0.01 : 0) : null;
      var kw = pos(p.meas_kw) ? p.meas_kw : (pos(p.shaft_kw) ? p.shaft_kw * (pos(p.load_pct) ? p.load_pct : 75) / 100 / (eff || 0.9) : null);
      if (pos(p.shaft_kw) && pos(p.meas_kw) && eff) {
        var ld = p.meas_kw * eff / p.shaft_kw * 100; o.metrics.push(m('Motor loading', r1(ld), '%', 'Motors run best at 50 to 100% load. Below 40% both efficiency and power factor fall.'));
        o.checks.push(ld > 110 ? ck('poor', 'The motor is loaded to ' + r1(ld) + '% of its rating.') : ld < 30 ? ck('poor', 'The motor is loaded to only ' + r1(ld) + '%. It is oversized.') : ld < 45 ? ck('check', 'The motor is loaded to ' + r1(ld) + '%, which is light.') : ck('ok', 'The motor is loaded to ' + r1(ld) + '%.'));
      } else o.missing.push('rated power and measured power');
      if (p.ie === 'ie1' || p.ie === 'rew') o.checks.push(ck('check', p.ie === 'rew' ? 'A motor rewound more than once usually loses 1 to 3 points of efficiency.' : 'An IE1 or older motor is less efficient than current IE3 motors.'));
      if (kw != null && pos(p.hours) && (p.ie === 'ie1' || p.ie === 'rew' || p.ie === 'ie2') && eff) {
        var shaft = kw * eff, e3 = ieEff('ie3', p.shaft_kw);
        o.ecms.push({ id: 'ie3', title: 'Replace with an IE3 motor (on failure or rewind)', why: 'A higher-class motor gives the same shaft power for less input.', kwh: shaft * q * p.hours * (1 / eff - 1 / e3), needs: [], basis: 'Efficiency taken from typical values for the size band (' + r1(eff * 100) + '% now to ' + r1(e3 * 100) + '% for IE3). The nameplate gives exact figures.', conf: 'rule', life: 12, kind: 'elec' });
      }
      if (p.variable === 'yes' && kw != null && pos(p.hours)) o.ecms.push({ id: 'mvfd', title: 'Variable-speed drive on this motor', why: 'The load varies, so slowing the motor saves energy.', kwh: kw * q * p.hours * 0.2, needs: [], basis: 'A saving of 20% for a variable load on a fan or pump type duty (a rule of thumb). Does not apply to constant-torque loads.', conf: 'rule', life: 10, kind: 'elec' });
      o.kw = kw; return o;
    } });
  /* --- production equipment --- */
  def({ id: 'furnace_ind', cat: 'load', label: 'Induction furnace', icon: 'ind', desc: 'Melting furnace. Checks energy per tonne melted.',
    fields: [F('metal', 'Metal melted', 'sel', { opts: [['iron', 'Cast iron'], ['steel', 'Steel'], ['alu', 'Aluminium'], ['cu', 'Copper or alloy'], ['other', 'Other']] }), QTY, F('kw_rated', 'Rated power, kW (per furnace)', 'n', { opt: 1 }), F('kwh_year', 'Electricity used per year, kWh (all furnaces)', 'n', { help: 'From the furnace panel meter.' }), F('tonnes', 'Metal melted per year, tonnes', 'n'), F('hold_pct', 'Share of power-on time in holding (not melting), %', 'n', { opt: 1, max: 100 }), F('pf', 'Power factor', 'n', { opt: 1, max: 1 })],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [], kwh: pos(p.kwh_year) ? p.kwh_year : null, measured: pos(p.kwh_year) };
      var band = { iron: [650, 750], steel: [700, 800], alu: [550, 650] }[p.metal];
      if (pos(p.kwh_year) && pos(p.tonnes)) {
        var sec = p.kwh_year / p.tonnes; o.metrics.push(m('Energy per tonne melted', Math.round(sec), 'kWh per tonne', band ? 'Indicative: ' + band[0] + ' or less is good, above ' + band[1] + ' is poor for this metal. Compare also with your own best month.' : 'No indicative band for this metal. Compare with your own best month.'));
        if (band) { o.checks.push(sec <= band[0] ? ck('ok', 'The furnace uses ' + Math.round(sec) + ' kWh per tonne.') : sec <= band[1] ? ck('check', 'The furnace uses ' + Math.round(sec) + ' kWh per tonne, above the ' + band[0] + ' of a good furnace.') : ck('poor', 'The furnace uses ' + Math.round(sec) + ' kWh per tonne, well above the ' + band[0] + ' of a good furnace.'));
          if (sec > band[0]) o.ecms.push({ id: 'indsec', title: 'Cut energy per tonne: lid covers, charge preparation, shorter holding, lining care', why: 'Bringing the furnace to ' + band[0] + ' kWh per tonne would save the difference.', kwh: (sec - band[0]) * p.tonnes, needs: [], basis: 'Upper bound: the gap to the indicative good figure times tonnes melted. Typical levers are keeping the lid on, dense dry scrap, avoiding long holding and early lining repair.', conf: 'rule', life: 5, kind: 'elec', upper: true }); }
      } else o.missing.push('electricity used and metal melted');
      if (pos(p.hold_pct) && p.hold_pct > 25) o.checks.push(ck('check', 'The furnace spends ' + r1(p.hold_pct) + '% of its power-on time holding metal rather than melting it.'));
      return o;
    } });
  def({ id: 'furnace_fuel', cat: 'load', label: 'Fired furnace, oven or heater', icon: 'fire', desc: 'Reheating or heat-treatment furnace, oven or dryer burning fuel. Checks combustion and energy per tonne.',
    fields: [F('duty', 'Duty', 'sel', { opts: [['reheat', 'Reheating for rolling or forging'], ['heat', 'Heat treatment'], ['melt', 'Melting'], ['dry', 'Drying or baking'], ['other', 'Other']] })].concat(FUELF, [F('tonnes', 'Product heated per year, tonnes', 'n', { opt: 1 }), F('o2', 'Oxygen in flue gas, %', 'n', { opt: 1, max: 20 }), F('t_stack', 'Flue gas temperature, °C', 'n', { opt: 1 }), F('t_amb', 'Air temperature, °C', 'n', { opt: 1, def: 30 }), F('blower_kw', 'Combustion air blower power, kW', 'n', { opt: 1 }), HRS]),
    run: function (p, env) { return thermalRun(p, env, 'furnace'); } });
  def({ id: 'boiler', cat: 'util', label: 'Boiler or thermic fluid heater', icon: 'boil', desc: 'Steam boiler, hot-water generator or thermic fluid heater. Estimates efficiency from the flue gas.',
    fields: FUELF.concat([F('steam_use', 'Steam or heat output per year, tonnes of steam', 'n', { opt: 1 }), F('o2', 'Oxygen in flue gas, %', 'n', { opt: 1, max: 20 }), F('t_stack', 'Flue gas temperature, °C', 'n', { opt: 1 }), F('t_amb', 'Air temperature, °C', 'n', { opt: 1, def: 30 }), HRS]),
    run: function (p, env) { return thermalRun(p, env, 'boiler'); } });
  function thermalRun(p, env, kind) {
    var o = { checks: [], metrics: [], ecms: [], missing: [] }, fac = env.factors;
    var gj = fuelGJ(fac, p.fuel, p.fuel_unit, p.fuel_qty);
    if (gj == null) { o.missing.push('fuel and quantity'); return o; }
    o.gj = gj; o.fuel = p.fuel; o.thermalKwh = gj * KWH_PER_GJ;
    o.metrics.push(m('Fuel energy used', Math.round(gj), 'GJ per year', 'From the quantity and the fuel\'s heating value.'));
    var cls = combClass(p.fuel, fac), ta = num(p.t_amb) ? p.t_amb : 30;
    var eff = (num(p.o2) && num(p.t_stack)) ? stackEff(cls, p.o2, p.t_stack, ta) : null;
    if (eff != null) {
      var ok = OK_EFF[cls]; o.metrics.push(m('Combustion efficiency (estimate)', r1(eff), '%', 'Estimated from flue-gas oxygen and temperature (approximate Siegert method). A flue-gas analyser and fuel analysis give a proper test. Good for ' + COMB[cls].name + ': ' + ok[0] + ' or more.'));
      o.checks.push(eff >= ok[0] ? ck('ok', 'Estimated combustion efficiency is ' + r1(eff) + '%.') : eff >= ok[1] ? ck('check', 'Estimated combustion efficiency is ' + r1(eff) + '%, below the ' + ok[0] + ' expected for ' + COMB[cls].name + '.') : ck('poor', 'Estimated combustion efficiency is ' + r1(eff) + '%, well below the ' + ok[0] + ' expected for ' + COMB[cls].name + '.'));
      var ef2 = stackEff(cls, COMB[cls].o2t, p.t_stack, ta);
      if (ef2 != null && p.o2 > COMB[cls].o2t + 1) o.ecms.push({ id: 'o2', title: 'Trim combustion air (oxygen control) to about ' + COMB[cls].o2t + '% oxygen', why: 'Excess air carries heat up the stack. Oxygen is now ' + p.o2 + '%.', gj: gj * (1 - eff / ef2), fuel: p.fuel, kwh: null, needs: [], basis: 'Efficiency re-estimated at ' + COMB[cls].o2t + '% oxygen with the same flue temperature (approximate Siegert method). Fuel saved = fuel times (1 minus present over new efficiency).', conf: 'formula', life: 8, kind: 'fuel' });
      var tt = STACK_TARGET[cls], ef3 = stackEff(cls, p.o2, tt, ta);
      if (ef3 != null && p.t_stack > tt + 20) o.ecms.push({ id: 'stack', title: 'Recover heat from the flue gas (economiser or air pre-heater) to about ' + tt + '°C', why: 'Flue gas leaves at ' + p.t_stack + '°C. Heat recovered preheats feed water or combustion air.', gj: gj * (1 - eff / ef3), fuel: p.fuel, kwh: null, needs: [], basis: 'Efficiency re-estimated at a flue temperature of ' + tt + '°C (above the acid dew point for sulphur-bearing fuels). Approximate Siegert method.', conf: 'formula', life: 10, kind: 'fuel' });
    } else o.missing.push('oxygen and flue temperature');
    if (kind === 'furnace' && pos(p.tonnes)) {
      var sec = gj / p.tonnes; o.metrics.push(m('Fuel energy per tonne', r2(sec), 'GJ per tonne', p.duty === 'reheat' ? 'Indicative: 1.6 GJ per tonne or less is good for steel reheating.' : 'Compare with your own best month.'));
      if (p.duty === 'reheat') o.checks.push(sec <= 1.6 ? ck('ok', 'Fuel per tonne is ' + r2(sec) + ' GJ.') : sec <= 2.2 ? ck('check', 'Fuel per tonne is ' + r2(sec) + ' GJ, above the 1.6 of a good reheating furnace.') : ck('poor', 'Fuel per tonne is ' + r2(sec) + ' GJ, well above the 1.6 of a good reheating furnace.'));
    }
    if (pos(p.blower_kw) && pos(p.hours)) o.elecKwh = p.blower_kw * p.hours;
    return o;
  }
  var LIGHT = { led: ['LED', 'ok', 1], t5: ['T5 fluorescent', 'ok', 0.8], t8: ['T8 fluorescent', 'check', 0.55], t12: ['T12 fluorescent', 'poor', 0.4], cfl: ['CFL', 'check', 0.4], hpmv: ['High-pressure mercury', 'poor', 0.4], hpsv: ['High-pressure sodium', 'poor', 0.5], mh: ['Metal halide', 'poor', 0.45], inc: ['Incandescent or halogen', 'poor', 0.15], other: ['Other', 'nodata', 1] };
  def({ id: 'lighting', cat: 'util', label: 'Lighting', icon: 'bulb', desc: 'A lighting group. Checks the lamp technology and controls.',
    fields: [F('tech', 'Lamp type', 'sel', { opts: Object.keys(LIGHT).map(function (k) { return [k, LIGHT[k][0]]; }) }), F('n', 'Number of fittings', 'n', { int: 1 }), F('watts', 'Watts per fitting (including ballast)', 'n'), HRS, F('area_m2', 'Area lit, m2', 'n', { opt: 1 }), F('controls', 'Controls', 'sel', { opt: 1, opts: [['manual', 'Manual switches only'], ['timer', 'Timer'], ['occ', 'Occupancy sensors'], ['day', 'Daylight sensors']] })],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, L = LIGHT[p.tech];
      if (!pos(p.n) || !pos(p.watts) || !pos(p.hours)) { o.missing.push('number, watts and hours'); return o; }
      var kw = p.n * p.watts / 1000; o.kw = kw; o.metrics.push(m('Connected load', r2(kw), 'kW', ''));
      if (pos(p.area_m2)) o.metrics.push(m('Lighting power density', r2(p.n * p.watts / p.area_m2), 'W per m2', 'Compare with the lux level you need.'));
      if (L) { if (L[1] === 'ok') o.checks.push(ck('ok', L[0] + ' is an efficient lamp type.')); else if (L[1] === 'check') o.checks.push(ck('check', L[0] + ' is less efficient than LED.')); else if (L[1] === 'poor') o.checks.push(ck('poor', L[0] + ' is much less efficient than LED.')); }
      if (L && L[2] < 1) o.ecms.push({ id: 'led', title: 'Replace ' + L[0].toLowerCase() + ' with LED', why: 'An LED fitting gives similar light for far less power.', kwh: kw * (1 - L[2]) * p.hours, needs: [], basis: 'LED equivalent taken as ' + Math.round(L[2] * 100) + '% of the present watts (typical for this lamp type). Check the lux levels after the change.', conf: 'rule', life: 10, kind: 'elec' });
      if (p.controls === 'manual' || p.controls == null) o.ecms.push({ id: 'ctl', title: 'Add timers, occupancy or daylight controls', why: 'Lights left on when not needed waste energy.', kwh: kw * p.hours * 0.1, needs: [], basis: 'A saving of 10% of lighting energy from controls (a conservative rule of thumb; higher in daylit or part-used areas).', conf: 'rule', life: 8, kind: 'elec' });
      return o;
    } });
  var STAR = { 1: 3.4, 2: 3.75, 3: 4.25, 4: 4.75, 5: 5.2 };
  def({ id: 'hvac', cat: 'util', label: 'Air conditioning or refrigeration', icon: 'snow', desc: 'Split, package or VRF air conditioners and cold rooms. Checks the star rating and set-point.',
    fields: [F('htype', 'Type', 'sel', { opts: [['split', 'Split AC'], ['pack', 'Package or ducted AC'], ['vrf', 'VRF'], ['cold', 'Cold room or refrigeration'], ['other', 'Other']] }), QTY, RATED, MEAS, F('star', 'BEE star rating', 'sel', { opt: 1, opts: [['1', '1 star'], ['2', '2 stars'], ['3', '3 stars'], ['4', '4 stars'], ['5', '5 stars'], ['0', 'Not rated or old']] }), F('setpoint', 'Room set-point, °C', 'n', { opt: 1 }), HRS, LOAD],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, q = pos(p.qty) ? p.qty : 1;
      var kw = pos(p.meas_kw) ? p.meas_kw : (pos(p.rated_kw) ? p.rated_kw * (pos(p.load_pct) ? p.load_pct : 75) / 100 : null);
      if (p.star != null) { var s = parseInt(p.star, 10); o.checks.push(s >= 5 ? ck('ok', 'A 5-star unit is efficient.') : s >= 3 ? ck('check', 'A ' + s + '-star unit is less efficient than 5 stars.') : ck('poor', s === 0 ? 'An old or unrated unit is likely to be inefficient.' : 'A ' + s + '-star unit is inefficient.'));
        if (s < 5 && kw != null && pos(p.hours)) { var cur = s === 0 ? 2.8 : STAR[s], to = STAR[5]; o.ecms.push({ id: 'star5', title: 'Replace with a 5-star inverter unit', why: 'The seasonal efficiency of a 5-star unit is much higher.', kwh: kw * q * p.hours * (1 - cur / to), needs: [], basis: 'Typical seasonal efficiency ratios: ' + cur + ' now to ' + to + ' for 5 stars (approximate mid-values of the BEE bands). Check the nameplate.', conf: 'rule', life: 10, kind: 'elec' }); } }
      if (kw != null && pos(p.hours) && p.htype !== 'cold') o.ecms.push({ id: 'setp', title: 'Raise the set-point to 24 to 25°C where comfort allows', why: p.setpoint ? 'The set-point is ' + p.setpoint + '°C.' : 'Each degree of set-point cuts cooling energy.', kwh: kw * q * p.hours * 0.03 * (pos(p.setpoint) && p.setpoint < 24 ? Math.min(3, 24 - p.setpoint) : 1), needs: [], basis: 'About 3% for each °C, a common rule of thumb.', conf: 'rule', life: 10, kind: 'elec' });
      if (p.star == null && p.meas_kw == null) o.missing.push('star rating or measured power');
      o.kw = kw; return o;
    } });
  def({ id: 'machine', cat: 'load', label: 'Production machine', icon: 'cog', desc: 'CNC, press, moulding machine, loom, welder, extruder or any machine. Checks idle running.',
    fields: [F('what', 'What it is', 't', { opt: 1 }), QTY, RATED, F('run_kw', 'Measured power when working, kW (per unit)', 'n', { opt: 1 }), F('idle_kw', 'Measured power when idle but on, kW (per unit)', 'n', { opt: 1 }), F('idle_pct', 'Share of power-on time spent idle, %', 'n', { opt: 1, max: 100 }), HRS, F('output', 'Output per year', 'n', { opt: 1 }), F('output_unit', 'Output unit', 't', { opt: 1 })],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, q = pos(p.qty) ? p.qty : 1;
      if (pos(p.run_kw) && pos(p.hours)) {
        var ip = pos(p.idle_pct) ? p.idle_pct / 100 : 0, id = pos(p.idle_kw) ? p.idle_kw : 0;
        var kwh = q * p.hours * (p.run_kw * (1 - ip) + id * ip), idleKwh = q * p.hours * id * ip; o.kwh = kwh; o.measured = true;
        if (pos(p.idle_pct) && pos(p.idle_kw)) { var share = idleKwh / kwh * 100; o.metrics.push(m('Energy used while idle', r1(share), '% of machine energy', 'Idle but powered-on time is waste.')); o.checks.push(share <= 15 ? ck('ok', 'Idle running is ' + r1(share) + '% of the machine\'s energy.') : share <= 30 ? ck('check', 'Idle running is ' + r1(share) + '% of the machine\'s energy.') : ck('poor', 'Idle running is ' + r1(share) + '% of the machine\'s energy.')); if (idleKwh > 0) o.ecms.push({ id: 'idle', title: 'Switch off or put the machine to standby when idle', why: 'It draws ' + p.idle_kw + ' kW for ' + r1(p.idle_pct) + '% of its on-time.', kwh: idleKwh * 0.7, needs: [], basis: 'Assumes 70% of idle energy can be removed by auto switch-off or standby settings.', conf: 'rule', life: 5, kind: 'elec' }); }
        if (pos(p.output)) o.metrics.push(m('Energy per unit of output', r2(kwh / p.output), 'kWh per ' + (p.output_unit || 'unit'), ''));
      } else if (pos(p.rated_kw) && pos(p.hours)) { o.kwh = q * p.rated_kw * 0.6 * p.hours; o.basis = 'rating'; o.missing.push('measured working power'); }
      else o.missing.push('working power and hours');
      return o;
    } });
  def({ id: 'oven', cat: 'load', label: 'Electric oven, heater or dryer', icon: 'heat', desc: 'Resistance heating. Checks insulation and idle heat.',
    fields: [QTY, RATED, MEAS, F('temp_c', 'Working temperature, °C', 'n', { opt: 1 }), F('insul', 'Insulation condition', 'sel', { opt: 1, opts: [['good', 'Good'], ['fair', 'Fair'], ['poor', 'Poor or hot outside surfaces']] }), HRS, LOAD],
    run: function (p) {
      var o = { checks: [], metrics: [], ecms: [], missing: [] }, q = pos(p.qty) ? p.qty : 1;
      var kw = pos(p.meas_kw) ? p.meas_kw : (pos(p.rated_kw) ? p.rated_kw * (pos(p.load_pct) ? p.load_pct : 75) / 100 : null);
      if (p.insul === 'poor') { o.checks.push(ck('poor', 'Poor insulation or hot outside surfaces waste heat.')); if (kw != null && pos(p.hours)) o.ecms.push({ id: 'ins', title: 'Repair and upgrade insulation', why: 'Hot outer surfaces mean heat is lost to the room.', kwh: kw * q * p.hours * 0.08, needs: [], basis: 'Assumes an 8% saving of heater energy (a rule of thumb for poorly insulated equipment). Measure surface temperature before and after.', conf: 'rule', life: 8, kind: 'elec' }); }
      else if (p.insul === 'fair') o.checks.push(ck('check', 'Insulation is only fair.')); else if (p.insul === 'good') o.checks.push(ck('ok', 'Insulation is good.'));
      o.kw = kw; if (kw == null) o.missing.push('rated or measured power'); return o;
    } });
  def({ id: 'other_elec', cat: 'load', label: 'Other electrical equipment', icon: 'plug', desc: 'Anything else that runs on electricity. Adds its energy to the balance.',
    fields: [F('what', 'What it is', 't', { opt: 1 }), QTY, RATED, MEAS, HRS, LOAD],
    run: function (p) { var o = { checks: [], metrics: [], ecms: [], missing: [] }; var kw = pos(p.meas_kw) ? p.meas_kw : (pos(p.rated_kw) ? p.rated_kw * (pos(p.load_pct) ? p.load_pct : 75) / 100 : null); o.kw = kw; if (kw == null) o.missing.push('power'); if (!pos(p.hours)) o.missing.push('hours'); return o; } });
  def({ id: 'other_thermal', cat: 'load', label: 'Other fuel-using equipment', icon: 'flame', desc: 'Anything else that burns fuel: kilns, vehicles on site, cookers.',
    fields: FUELF.concat([F('what', 'What it is', 't', { opt: 1 })]),
    run: function (p, env) { var o = { checks: [], metrics: [], ecms: [], missing: [] }; var gj = fuelGJ(env.factors, p.fuel, p.fuel_unit, p.fuel_qty); if (gj == null) o.missing.push('fuel and quantity'); else { o.gj = gj; o.fuel = p.fuel; o.thermalKwh = gj * KWH_PER_GJ; o.metrics.push(m('Fuel energy used', Math.round(gj), 'GJ per year', '')); } return o; } });

  /* --- process --- */
  def({ id: 'process', cat: 'process', label: 'Process step', icon: 'flow', desc: 'One stage of production. Shows the energy it receives from the utilities you connect to it.',
    fields: [F('what', 'What happens here', 't', { opt: 1 }), F('output', 'Output per year', 'n', { opt: 1 }), F('output_unit', 'Unit of output', 't', { opt: 1, def: 'tonnes' })],
    run: function () { return { checks: [], metrics: [], ecms: [], missing: [] }; } });
  def({ id: 'mat_in', cat: 'process', label: 'Material or input', icon: 'in', desc: 'A raw material or bought input entering the plant.',
    fields: [F('qty_year', 'Quantity per year', 'n', { opt: 1 }), F('unit', 'Unit', 't', { opt: 1, def: 'tonnes' })],
    run: function () { return { checks: [], metrics: [], ecms: [], missing: [] }; } });
  def({ id: 'mat_out', cat: 'process', label: 'Product or output', icon: 'out', desc: 'A finished product or by-product leaving the plant.',
    fields: [F('qty_year', 'Quantity per year', 'n', { opt: 1 }), F('unit', 'Unit', 't', { opt: 1, def: 'tonnes' })],
    run: function () { return { checks: [], metrics: [], ecms: [], missing: [] }; } });

  function m(label, v, unit, ref) { return { label: label, v: v, unit: unit || '', ref: ref || '' }; }
  function ck(sev, msg) { return { sev: sev, msg: msg }; }

  /* ---------- the model ---------- */
  function newNet() { return { v: 1, nodes: [], edges: [], ecm: {}, seq: 1 }; }
  function nid(net, pre) { var id; do { id = (pre || 'n') + (net.seq++); } while (net.nodes.some(function (n) { return n.id === id; })); return id; }
  function defaults(type) { var p = {}; (T[type] ? T[type].fields : []).forEach(function (f) { if (f.def != null) p[f.k] = f.def; }); return p; }
  function addNode(net, type, name, p) {
    if (!T[type]) return null;
    var n = { id: nid(net), type: type, name: String(name || T[type].label).slice(0, 80), p: Object.assign(defaults(type), p || {}) };
    net.nodes.push(n); return n;
  }
  function node(net, id) { for (var i = 0; i < net.nodes.length; i++) if (net.nodes[i].id === id) return net.nodes[i]; return null; }
  function removeNode(net, id) {
    net.nodes = net.nodes.filter(function (n) { return n.id !== id; });
    net.edges = net.edges.filter(function (e) { return e.from !== id && e.to !== id; });
    Object.keys(net.ecm || {}).forEach(function (k) { if (k.split(':')[0] === id) delete net.ecm[k]; });
  }
  function connect(net, from, to, kind, share) {
    if (from === to || !node(net, from) || !node(net, to)) return null;
    if (!KINDS[kind]) kind = 'power';
    var dup = net.edges.filter(function (e) { return e.from === from && e.to === to && e.kind === kind; })[0]; if (dup) return dup;
    var e = { id: 'e' + (net.seq++), from: from, to: to, kind: kind }; if (num(share) && share > 0 && share <= 100) e.share = share;
    net.edges.push(e); return e;
  }
  function disconnect(net, id) { net.edges = net.edges.filter(function (e) { return e.id !== id; }); }
  /* A saved network may be edited by hand or arrive from a backup. Make it safe. */
  function clean(net) {
    var out = newNet(); if (!net || typeof net !== 'object') return out;
    var seen = {};
    (Array.isArray(net.nodes) ? net.nodes : []).forEach(function (n) {
      if (!n || typeof n.id !== 'string' || seen[n.id] || !T[n.type]) return; seen[n.id] = 1;
      var p = {}; var src = n.p && typeof n.p === 'object' ? n.p : {};
      Object.keys(src).forEach(function (k) { var v = src[k]; if (typeof v === 'number' ? isFinite(v) : typeof v === 'string') p[k] = typeof v === 'string' ? v.slice(0, 120) : v; });
      out.nodes.push({ id: n.id.slice(0, 20), type: n.type, name: String(n.name || T[n.type].label).slice(0, 80), p: p });
    });
    var ids = {}; out.nodes.forEach(function (n) { ids[n.id] = 1; });
    (Array.isArray(net.edges) ? net.edges : []).forEach(function (e) {
      if (!e || !ids[e.from] || !ids[e.to] || e.from === e.to || !KINDS[e.kind]) return;
      if (out.edges.some(function (x) { return x.from === e.from && x.to === e.to && x.kind === e.kind; })) return;
      var ne = { id: String(e.id || 'e' + out.edges.length).slice(0, 20), from: e.from, to: e.to, kind: e.kind }; if (num(e.share) && e.share > 0 && e.share <= 100) ne.share = e.share; out.edges.push(ne);
    });
    out.ecm = {}; if (net.ecm && typeof net.ecm === 'object') Object.keys(net.ecm).forEach(function (k) { var v = net.ecm[k]; if (v && typeof v === 'object' && ids[k.split(':')[0]]) out.ecm[k] = { invest: num(v.invest) && v.invest >= 0 ? v.invest : undefined, on: v.on === false ? false : undefined }; });
    out.seq = Math.max(num(net.seq) ? net.seq : 1, out.nodes.length + out.edges.length + 2);
    return out;
  }

  /* ---------- analysis ---------- */
  function envOf(a, ctx, inv, bills) {
    var tariff = null, billedKwh = null;
    var au = inv && inv.audit;
    if (au) { if (au.avgTariff != null) tariff = au.avgTariff; if (au.n >= 1) billedKwh = au.n === 12 ? au.kwh : au.kwh / au.n * 12; }
    if (bills) { if (bills.tariff != null) tariff = bills.tariff; if (bills.annualKwh != null) billedKwh = bills.annualKwh; }
    var ef = inv && inv.elec && inv.elec.ok ? inv.elec.ef : null;
    return { tariff: tariff, billedKwh: billedKwh, gridEf: ef, factors: ctx && ctx.FACTORS, billPf: bills ? bills.pf : null, billMd: bills ? bills.md : null, cuKwh: 0 };
  }
  function nodeKwh(n, r, p) {
    if (r.kwh != null) return { kwh: r.kwh, basis: r.measured ? 'measured' : (r.basis || 'rating') };
    if (r.kw != null && pos(p.hours)) { var q = pos(p.qty) ? p.qty : 1; return { kwh: r.kw * q * p.hours, basis: pos(p.meas_kw) ? 'measured' : 'rating' }; }
    if (T[n.type].cat === 'load' || T[n.type].cat === 'util') {
      if (r.elecKwh != null) return { kwh: r.elecKwh, basis: 'rating' };
      if (n.type === 'furnace_ind' && pos(p.kwh_year)) return { kwh: p.kwh_year, basis: 'measured' };
    }
    if (n.type === 'furnace_ind') return { kwh: pos(p.kwh_year) ? p.kwh_year : null, basis: 'measured' };
    return { kwh: null, basis: 'none' };
  }
  function analyse(net, env, opts) {
    net = clean(net); env = env || {};
    var res = { nodes: [], ecms: [], processes: [], flows: {}, totals: {}, balance: null, counts: { ok: 0, check: 0, poor: 0, nodata: 0 }, notes: [], orphan: [], unfed: [], meters: [], unallocated: null, attention: [] };
    var byId = {};
    /* pass 1: transformer losses first, so the capacitor check can use the copper loss */
    var cu = 0;
    net.nodes.forEach(function (n) { if (n.type === 'transformer') { var r = T.transformer.run(n.p, env); if (r.cuKwh) cu += r.cuKwh; } });
    env = Object.assign({}, env, { cuKwh: cu });
    net.nodes.forEach(function (n) {
      var t = T[n.type], r = t.run(n.p, env) || {}; r.checks = r.checks || []; r.metrics = r.metrics || []; r.ecms = r.ecms || []; r.missing = r.missing || [];
      var e = nodeKwh(n, r, n.p), worst = 'nodata';
      if (r.checks.length) { worst = 'ok'; r.checks.forEach(function (c) { if (RANK[c.sev] > RANK[worst]) worst = c.sev; }); }
      var x = { id: n.id, name: n.name, type: n.type, cat: t.cat, label: t.label, icon: t.icon, kwh: e.kwh, basis: e.basis, gj: r.gj != null ? r.gj : null, fuel: r.fuel || null, thermalKwh: r.thermalKwh != null ? r.thermalKwh : null, lossKwh: r.lossKwh != null ? r.lossKwh : null, gen: r.gen != null ? r.gen : null, metrics: r.metrics, checks: r.checks, missing: r.missing, verdict: worst, ecms: r.ecms, p: n.p };
      if (PASS[n.type]) x.verdict = 'na';
      byId[n.id] = x; res.nodes.push(x); if (x.verdict !== 'na') res.counts[x.verdict]++;
      if (n.type === 'furnace_fuel' && r.elecKwh) x.kwh = r.elecKwh;
    });
    var inE = {}, outE = {};
    net.nodes.forEach(function (n) { inE[n.id] = []; outE[n.id] = []; });
    net.edges.forEach(function (e) { outE[e.from].push(e); inE[e.to].push(e); });
    /* connection checks: nothing joined at all, or no power path from a supply */
    var fed = {}, qu = [];
    net.nodes.forEach(function (n) { if (n.type === 'grid' || n.type === 'dg' || n.type === 'solar') { fed[n.id] = 1; qu.push(n.id); } });
    var anyPower = net.edges.some(function (e) { return e.kind === 'power'; });
    while (qu.length) { var u0 = qu.shift(); outE[u0].forEach(function (e) { if (e.kind === 'power' && !fed[e.to]) { fed[e.to] = 1; qu.push(e.to); } }); }
    var ELEC = { transformer: 1, servo: 1, apfc: 1, panel: 1, meter: 1, compressor: 1, chiller: 1, ctower: 1, pump: 1, fan: 1, motor: 1, furnace_ind: 1, lighting: 1, hvac: 1, machine: 1, oven: 1, other_elec: 1 };
    net.nodes.forEach(function (n) {
      if (net.nodes.length > 1 && !inE[n.id].length && !outE[n.id].length) res.orphan.push(n.id);
      else if (anyPower && ELEC[n.type] && !fed[n.id]) res.unfed.push(n.id);
    });
    /* totals */
    var elec = 0, therm = 0, gen = 0, dgGJ = 0, byCat = {}, losses = 0, meas = 0, est = 0;
    res.nodes.forEach(function (x) {
      if (x.kwh != null && (x.cat === 'util' || x.cat === 'load')) { elec += x.kwh; byCat[x.label] = (byCat[x.label] || 0) + x.kwh; if (x.basis === 'measured') meas += x.kwh; else est += x.kwh; }
      if (x.lossKwh != null) { losses += x.lossKwh; byCat[x.label + ' losses'] = (byCat[x.label + ' losses'] || 0) + x.lossKwh; est += x.lossKwh; }
      if (x.gj != null) { if (x.cat === 'source') dgGJ += x.gj; else { therm += x.gj; byCat[x.label + ' (fuel)'] = (byCat[x.label + ' (fuel)'] || 0) + x.gj * KWH_PER_GJ; } }
      if (x.gen != null) gen += x.gen;
    });
    res.totals = { elecKwh: elec, lossKwh: losses, fuelGJ: therm, dgFuelGJ: dgGJ, onsiteGen: gen, byType: byCat, nodes: net.nodes.length, measuredKwh: meas, estimatedKwh: est, measuredShare: (meas + est) > 0 ? meas / (meas + est) * 100 : null };
    /* energy balance against the supply */
    var supplied = pos(env.billedKwh) ? env.billedKwh + gen : null, modelled = elec + losses;
    if (supplied != null && modelled > 0) { var gap = (modelled - supplied) / supplied * 100; res.balance = { modelled: modelled, supplied: supplied, billed: env.billedKwh, gen: gen, gapPct: gap, verdict: Math.abs(gap) <= 10 ? 'ok' : Math.abs(gap) <= 25 ? 'check' : 'poor' }; }
    /* sub-meters: the loads behind a panel or meter against its reading */
    net.nodes.forEach(function (n) {
      if ((n.type === 'panel' || n.type === 'meter') && pos(n.p.kwh_year)) {
        var sum = 0, cnt = 0, seen = {};
        (function walk(id) { if (seen[id]) return; seen[id] = 1; outE[id].forEach(function (e) { if (e.kind !== 'power') return; var y = byId[e.to]; if (!y) return; if (y.cat === 'util' || y.cat === 'load') { if (y.kwh != null) { sum += y.kwh; cnt++; } } if (y.lossKwh != null) sum += y.lossKwh; walk(e.to); }); })(n.id);
        var g = cnt ? (sum - n.p.kwh_year) / n.p.kwh_year * 100 : null;
        res.meters.push({ id: n.id, name: n.name, reading: n.p.kwh_year, modelled: sum, count: cnt, gapPct: g, verdict: g == null ? 'nodata' : Math.abs(g) <= 10 ? 'ok' : Math.abs(g) <= 25 ? 'check' : 'poor' });
      }
    });
    /* energy that starts at each node and the energy that sits downstream of it */
    function own(x) { if (!x || x.cat === 'source' || x.cat === 'process') return { e: 0, g: 0 }; return { e: (x.cat === 'util' || x.cat === 'load' ? (x.kwh || 0) : 0) + (x.lossKwh || 0), g: x.gj || 0 }; }
    var reachMemo = {};
    function reach(id) {
      if (reachMemo[id]) return reachMemo[id];
      var seen = {}, st = [id], te = 0, tg = 0; seen[id] = 1;
      while (st.length) { var u = st.pop(), o = own(byId[u]); te += o.e; tg += o.g; outE[u].forEach(function (e) { if (e.kind !== 'material' && !seen[e.to]) { seen[e.to] = 1; st.push(e.to); } }); }
      return (reachMemo[id] = { e: te, g: tg, kwh: te + tg * KWH_PER_GJ });
    }
    res.nodes.forEach(function (x) { x.down = reach(x.id).kwh; });
    net.edges.forEach(function (e) { res.flows[e.id] = e.kind === 'material' ? 0 : reach(e.to).kwh; });
    /* how a node's energy is shared among the things it feeds: stated shares first, the rest by load (distribution) or equally (equipment) */
    function weights(u, outs) {
      var cat = byId[u].cat, given = 0;
      outs.forEach(function (e) { if (num(e.share)) given += e.share; });
      var scale = given > 100 ? 100 / given : 1, rem = Math.max(0, 100 - given * scale), byLoad = cat === 'dist' || cat === 'source';
      var free = outs.filter(function (e) { return !num(e.share); });
      var ws = outs.map(function (e) { return num(e.share) ? 0 : (byLoad ? reach(e.to).kwh : 1); });
      var wsum = ws.reduce(function (s, w) { return s + w; }, 0);
      if (byLoad && free.length && wsum === 0) { ws = outs.map(function (e) { return num(e.share) ? 0 : 1; }); wsum = free.length; }
      return outs.map(function (e, i) { return num(e.share) ? e.share * scale / 100 : (wsum > 0 ? rem / 100 * ws[i] / wsum : 0); });
    }
    var fm = {};
    function frac(u, pid, stack) {
      if (u === pid) return 1;
      if (byId[u].cat === 'process') return 0;
      var key = u + '>' + pid; if (fm[key] != null) return fm[key];
      if (stack[u]) return 0;
      stack[u] = 1;
      var outs = outE[u].filter(function (e) { return e.kind !== 'material'; }), s = 0;
      if (outs.length) { var w = weights(u, outs); outs.forEach(function (e, i) { if (w[i] > 0) s += w[i] * frac(e.to, pid, stack); }); }
      delete stack[u]; fm[key] = s; return s;
    }
    var allocE = 0, allocG = 0, anyProc = false;
    res.nodes.forEach(function (px) {
      if (px.type !== 'process') return;
      anyProc = true;
      var mix = [], kwh = 0, gj = 0;
      res.nodes.forEach(function (u) {
        if (u.cat === 'process' || u.cat === 'source') return;
        var o = own(u); if (!o.e && !o.g) return;
        var f = frac(u.id, px.id, {}); if (f <= 1e-9) return;
        mix.push({ id: u.id, from: u.name, type: u.label, kwh: o.e * f, gj: o.g * f }); kwh += o.e * f; gj += o.g * f;
      });
      var total = kwh + gj * KWH_PER_GJ, out = pos(px.p.output) ? px.p.output : null;
      mix.forEach(function (m2) { m2.total = m2.kwh + m2.gj * KWH_PER_GJ; m2.pct = total > 0 ? m2.total / total * 100 : 0; });
      mix.sort(function (a2, b2) { return b2.total - a2.total; });
      var pr = { id: px.id, name: px.name, kwh: kwh, gj: gj, totalKwh: total, mix: mix, output: out, unit: px.p.output_unit || 'unit', sec: out && total > 0 ? total / out : null };
      res.processes.push(pr); px.proc = pr; allocE += kwh; allocG += gj;
      if (pr.sec != null) px.metrics.push(m('Energy per unit of output', r2(pr.sec), 'kWh per ' + pr.unit, 'All attributed electricity plus fuel energy, divided by output.'));
    });
    res.unallocated = anyProc ? { kwh: Math.max(0, elec + losses - allocE), gj: Math.max(0, therm - allocG) } : null;
    res.attention = res.nodes.filter(function (x) { return x.verdict === 'poor' || x.verdict === 'check'; }).sort(function (a2, b2) { return (RANK[b2.verdict] - RANK[a2.verdict]) || ((b2.down || 0) - (a2.down || 0)); });
    /* ecms */
    var rate = env.tariff;
    res.nodes.forEach(function (x) {
      x.ecms.forEach(function (c) {
        var key = x.id + ':' + c.id, st = (net.ecm || {})[key] || {};
        var o = { key: key, node: x.id, nodeName: x.name, nodeLabel: x.label, id: c.id, title: c.title, why: c.why, basis: c.basis, conf: c.conf, life: c.life || 8, kind: c.kind, upper: !!c.upper, needs: (c.needs || []).slice(), on: st.on !== false, invest: num(st.invest) ? st.invest : null, verdict: x.verdict };
        var kwhE = c.kwh != null ? c.kwh : null, gjF = c.gj != null ? c.gj : null;
        o.elecKwh = kwhE != null ? Math.max(0, kwhE) : null; o.fuelGJ = gjF != null ? Math.max(0, gjF) : null; o.fuel = c.fuel || x.fuel || null; o.thermalKwh = c.thermalKwh != null ? c.thermalKwh : null;
        o.energyKwh = o.elecKwh != null ? o.elecKwh : (o.fuelGJ != null ? o.fuelGJ * KWH_PER_GJ : null);
        if (o.elecKwh != null && pos(rate)) o.money = o.elecKwh * rate; else o.money = null;
        if (o.fuelGJ != null) { var fc = x.p.fuel_cost, unitGJ = fuelGJ(env.factors, x.p.fuel, x.p.fuel_unit, 1); if (c.fuelLitres != null && pos(x.p.diesel_price)) o.money = c.fuelLitres * x.p.diesel_price; else if (pos(fc) && unitGJ) o.money = o.fuelGJ / unitGJ * fc; }
        if (o.elecKwh != null && pos(env.gridEf)) o.tco2 = o.elecKwh * env.gridEf / 1000; else if (o.fuelGJ != null && env.factors) { var efg = fuelEfKgGJ(env.factors, o.fuel); o.tco2 = efg != null ? o.fuelGJ * efg / 1000 : null; } else o.tco2 = null;
        o.payback = o.money > 0 && pos(o.invest) ? o.invest / o.money : null;
        res.ecms.push(o);
      });
    });
    res.ecms.sort(function (a, b) { return (b.energyKwh || 0) - (a.energyKwh || 0); });
    var sv = 0, sm = 0, st2 = 0; res.ecms.forEach(function (o) { if (o.on && !o.upper && o.energyKwh) { sv += o.energyKwh; if (o.money) sm += o.money; if (o.tco2) st2 += o.tco2; } });
    res.potential = { kwh: sv, money: sm, tco2: st2, n: res.ecms.filter(function (o) { return o.on && o.energyKwh; }).length };
    var up = 0; res.ecms.forEach(function (o) { if (o.on && o.upper && o.energyKwh) up += o.energyKwh; }); res.potential.upperKwh = up;
    return res;
  }
  /* ECMs with an investment become money-test lines through the audit calculator. */
  function measures(an, calc, discount, ef) {
    var out = [];
    if (discount == null) return out;
    an.ecms.forEach(function (o) {
      if (!o.on || !o.energyKwh || !pos(o.invest) || !pos(o.money)) return;
      var price = o.money / o.energyKwh;
      out.push(Object.assign(calc.measure({ name: o.title + ' (' + o.nodeName + ')', invest: o.invest, kwh: o.energyKwh, price: price, life: o.life, ef: o.elecKwh != null ? ef : (o.tco2 != null && o.energyKwh ? o.tco2 * 1000 / o.energyKwh : ef) }, discount, ef), { src: 'Plant network measure', formula: o.basis, inputs: [], ecmId: o.id, fuel: o.fuel }));
    });
    return out;
  }

  /* ---------- layout ---------- */
  var NW = 176, NH = 66, GX = 60, GY = 22;
  function layout(net, an, lens) {
    net = clean(net);
    var keep = {}, nodes = net.nodes.filter(function (n) { var c = T[n.type].cat; var ok = lens === 'process' ? c === 'process' : true; if (ok) keep[n.id] = 1; return ok; });
    var edges = net.edges.filter(function (e) { return keep[e.from] && keep[e.to] && (lens === 'process' ? e.kind === 'material' : e.kind !== 'material'); });
    var level = {}; nodes.forEach(function (n) { level[n.id] = 0; });
    var n = nodes.length;
    for (var pass = 0; pass < n; pass++) { var ch = false; edges.forEach(function (e) { if (level[e.to] < level[e.from] + 1 && level[e.from] + 1 <= n) { level[e.to] = level[e.from] + 1; ch = true; } }); if (!ch) break; }
    var maxL = 0; nodes.forEach(function (x) { if (level[x.id] > maxL) maxL = level[x.id]; });
    var cols = []; for (var i = 0; i <= maxL; i++) cols.push([]);
    nodes.forEach(function (x) { cols[level[x.id]].push(x.id); });
    var parents = {}; edges.forEach(function (e) { (parents[e.to] = parents[e.to] || []).push(e.from); });
    var pos2 = {};
    function setPos() { cols.forEach(function (c) { c.forEach(function (id, k) { pos2[id] = k; }); }); }
    setPos();
    for (var sw = 0; sw < 3; sw++) {
      cols.forEach(function (c, ci) { if (ci === 0) return; var bc = {}; c.forEach(function (id) { var ps = parents[id] || []; bc[id] = ps.length ? ps.reduce(function (s, p) { return s + (pos2[p] || 0); }, 0) / ps.length : pos2[id]; }); c.sort(function (a, b) { return bc[a] - bc[b] || pos2[a] - pos2[b]; }); c.forEach(function (id, k) { pos2[id] = k; }); });
    }
    var maxRows = 1; cols.forEach(function (c) { if (c.length > maxRows) maxRows = c.length; });
    var H = maxRows * (NH + GY) + GY, W = (maxL + 1) * (NW + GX) - GX + 2 * GX / 2;
    var P = {};
    cols.forEach(function (c, ci) { var off = (H - (c.length * (NH + GY) - GY)) / 2; c.forEach(function (id, k) { P[id] = { x: GX / 2 + ci * (NW + GX), y: off + k * (NH + GY), w: NW, h: NH, level: ci }; }); });
    var E = edges.map(function (e) {
      var a = P[e.from], b = P[e.to], x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, d;
      if (x2 > x1) { var dx = (x2 - x1) * 0.5; d = 'M' + x1 + ' ' + y1 + ' C' + (x1 + dx) + ' ' + y1 + ' ' + (x2 - dx) + ' ' + y2 + ' ' + x2 + ' ' + y2; }
      else { d = 'M' + x1 + ' ' + y1 + ' C' + (x1 + 60) + ' ' + (y1 - 40) + ' ' + (x2 - 60) + ' ' + (y2 - 40) + ' ' + x2 + ' ' + y2; }
      return { id: e.id, kind: e.kind, from: e.from, to: e.to, d: d, w: 0, kwh: an && an.flows ? an.flows[e.id] || 0 : 0 };
    });
    var mx = 0; E.forEach(function (e) { if (e.kwh > mx) mx = e.kwh; });
    E.forEach(function (e) { e.w = mx > 0 && e.kwh > 0 ? 1.5 + 5 * Math.sqrt(e.kwh / mx) : 1.5; });
    return { pos: P, edges: E, width: Math.max(W, NW + GX), height: Math.max(H, NH + 2 * GY), levels: maxL + 1 };
  }

  /* ---------- starting points (structure only; every number is left for the person) ---------- */
  var TEMPLATES = [
    { id: 'blank', name: 'Blank plant', desc: 'Start empty and add what you have.', nodes: [], edges: [] },
    { id: 'steel', name: 'Iron and steel: melting and rolling', desc: 'Induction melting, casting, reheating furnace and rolling mill.',
      nodes: [['g', 'grid', 'Grid supply (HT)'], ['dg', 'dg', 'DG set'], ['tx', 'transformer', 'Main transformer'], ['sv', 'servo', 'Servo stabiliser'], ['pn', 'panel', 'Main LT panel'], ['ap', 'apfc', 'Capacitor bank'], ['if', 'furnace_ind', 'Induction melting furnace'], ['cwp', 'pump', 'Furnace cooling water pump'], ['ct', 'ctower', 'Cooling tower'], ['ac', 'compressor', 'Air compressor'], ['rm', 'motor', 'Rolling mill drive'], ['rf', 'furnace_fuel', 'Reheating furnace'], ['bl', 'fan', 'Combustion air blower'], ['lt', 'lighting', 'Shop-floor lighting'],
        ['p1', 'process', 'Scrap charging and melting'], ['p2', 'process', 'Casting into billets'], ['p3', 'process', 'Reheating'], ['p4', 'process', 'Rolling'], ['p5', 'process', 'Finishing and dispatch'], ['m1', 'mat_in', 'Scrap and alloys'], ['m2', 'mat_out', 'Finished steel']],
      edges: [['pn', 'ct', 'power'], ['g', 'tx', 'power'], ['dg', 'pn', 'power'], ['tx', 'sv', 'power'], ['sv', 'pn', 'power'], ['pn', 'ap', 'power'], ['pn', 'if', 'power'], ['pn', 'cwp', 'power'], ['cwp', 'ct', 'cooling'], ['ct', 'if', 'cooling'], ['pn', 'ac', 'power'], ['pn', 'rm', 'power'], ['pn', 'bl', 'power'], ['bl', 'rf', 'air'], ['pn', 'lt', 'power'], ['if', 'p1', 'power'], ['cwp', 'p1', 'cooling'], ['ac', 'p2', 'air'], ['rf', 'p3', 'heat'], ['rm', 'p4', 'power'], ['lt', 'p5', 'power'], ['m1', 'p1', 'material'], ['p1', 'p2', 'material'], ['p2', 'p3', 'material'], ['p3', 'p4', 'material'], ['p4', 'p5', 'material'], ['p5', 'm2', 'material']] },
    { id: 'foundry', name: 'Foundry and metal casting', desc: 'Melting, moulding, casting, heat treatment and fettling.',
      nodes: [['g', 'grid', 'Grid supply'], ['dg', 'dg', 'DG set'], ['tx', 'transformer', 'Transformer'], ['pn', 'panel', 'Main panel'], ['ap', 'apfc', 'Capacitor bank'], ['if', 'furnace_ind', 'Melting furnace'], ['cw', 'pump', 'Cooling water pump'], ['ct', 'ctower', 'Cooling tower'], ['ac', 'compressor', 'Air compressor'], ['sm', 'motor', 'Sand plant and moulding'], ['ht', 'furnace_fuel', 'Heat-treatment furnace'], ['fn', 'motor', 'Fettling and shot-blasting'], ['ex', 'fan', 'Fume extraction'], ['lt', 'lighting', 'Lighting'], ['p1', 'process', 'Melting and pouring'], ['p2', 'process', 'Moulding and casting'], ['p3', 'process', 'Heat treatment'], ['p4', 'process', 'Fettling and finishing']],
      edges: [['pn', 'ct', 'power'], ['g', 'tx', 'power'], ['tx', 'pn', 'power'], ['dg', 'pn', 'power'], ['pn', 'ap', 'power'], ['pn', 'if', 'power'], ['pn', 'cw', 'power'], ['cw', 'ct', 'cooling'], ['ct', 'if', 'cooling'], ['pn', 'ac', 'power'], ['pn', 'sm', 'power'], ['pn', 'fn', 'power'], ['pn', 'ex', 'power'], ['pn', 'lt', 'power'], ['if', 'p1', 'power'], ['sm', 'p2', 'power'], ['ac', 'p2', 'air'], ['ht', 'p3', 'heat'], ['fn', 'p4', 'power'], ['ex', 'p4', 'power'], ['p1', 'p2', 'material'], ['p2', 'p3', 'material'], ['p3', 'p4', 'material']] },
    { id: 'textile', name: 'Textile: spinning, weaving, dyeing', desc: 'Spinning and weaving with humidification, plus a boiler for dyeing.',
      nodes: [['g', 'grid', 'Grid supply'], ['dg', 'dg', 'DG set'], ['tx', 'transformer', 'Transformer'], ['pn', 'panel', 'Main panel'], ['ap', 'apfc', 'Capacitor bank'], ['sp', 'machine', 'Spinning frames'], ['lm', 'machine', 'Looms'], ['ac', 'compressor', 'Air compressor'], ['hu', 'fan', 'Humidification fans'], ['hp', 'pump', 'Humidification pumps'], ['ch', 'chiller', 'Chiller'], ['bo', 'boiler', 'Steam boiler'], ['dy', 'motor', 'Dyeing machines'], ['st', 'oven', 'Stenter and dryers'], ['lt', 'lighting', 'Lighting'], ['p1', 'process', 'Spinning'], ['p2', 'process', 'Weaving'], ['p3', 'process', 'Dyeing and processing'], ['p4', 'process', 'Finishing and packing']],
      edges: [['g', 'tx', 'power'], ['tx', 'pn', 'power'], ['dg', 'pn', 'power'], ['pn', 'ap', 'power'], ['pn', 'sp', 'power'], ['pn', 'lm', 'power'], ['pn', 'ac', 'power'], ['pn', 'hu', 'power'], ['pn', 'hp', 'power'], ['pn', 'ch', 'power'], ['pn', 'dy', 'power'], ['pn', 'st', 'power'], ['pn', 'lt', 'power'], ['sp', 'p1', 'power'], ['hu', 'p1', 'air'], ['lm', 'p2', 'power'], ['ac', 'p2', 'air'], ['dy', 'p3', 'power'], ['bo', 'p3', 'heat'], ['st', 'p4', 'power'], ['bo', 'st', 'heat'], ['ch', 'hu', 'cooling'], ['p1', 'p2', 'material'], ['p2', 'p3', 'material'], ['p3', 'p4', 'material']] },
    { id: 'plastics', name: 'Plastics and rubber moulding', desc: 'Injection moulding or extrusion with chilled water and compressed air.',
      nodes: [['g', 'grid', 'Grid supply'], ['dg', 'dg', 'DG set'], ['tx', 'transformer', 'Transformer'], ['pn', 'panel', 'Main panel'], ['ap', 'apfc', 'Capacitor bank'], ['im', 'machine', 'Injection or extrusion machines'], ['ch', 'chiller', 'Process chiller'], ['ct', 'ctower', 'Cooling tower'], ['cp', 'pump', 'Chilled water pump'], ['ac', 'compressor', 'Air compressor'], ['dr', 'oven', 'Hopper dryers'], ['gr', 'motor', 'Granulator'], ['lt', 'lighting', 'Lighting'], ['hv', 'hvac', 'Air conditioning'], ['p1', 'process', 'Drying and feeding'], ['p2', 'process', 'Moulding or extrusion'], ['p3', 'process', 'Cooling and finishing'], ['p4', 'process', 'Packing']],
      edges: [['pn', 'ct', 'power'], ['g', 'tx', 'power'], ['tx', 'pn', 'power'], ['dg', 'pn', 'power'], ['pn', 'ap', 'power'], ['pn', 'im', 'power'], ['pn', 'ch', 'power'], ['pn', 'cp', 'power'], ['cp', 'ch', 'cooling'], ['ch', 'im', 'cooling'], ['ct', 'ch', 'cooling'], ['pn', 'ac', 'power'], ['pn', 'dr', 'power'], ['pn', 'gr', 'power'], ['pn', 'lt', 'power'], ['pn', 'hv', 'power'], ['dr', 'p1', 'power'], ['im', 'p2', 'power'], ['ch', 'p3', 'cooling'], ['ac', 'p3', 'air'], ['hv', 'p4', 'power'], ['lt', 'p4', 'power'], ['p1', 'p2', 'material'], ['p2', 'p3', 'material'], ['p3', 'p4', 'material']] },
    { id: 'engineering', name: 'Engineering and machine shop', desc: 'CNC, presses, welding, painting and heat treatment.',
      nodes: [['g', 'grid', 'Grid supply'], ['dg', 'dg', 'DG set'], ['tx', 'transformer', 'Transformer'], ['pn', 'panel', 'Main panel'], ['ap', 'apfc', 'Capacitor bank'], ['cn', 'machine', 'CNC and machining centres'], ['pr', 'machine', 'Presses'], ['wd', 'machine', 'Welding sets'], ['ac', 'compressor', 'Air compressor'], ['ht', 'oven', 'Heat-treatment furnace'], ['pt', 'oven', 'Paint booth and curing oven'], ['lt', 'lighting', 'Lighting'], ['hv', 'hvac', 'Air conditioning'], ['p1', 'process', 'Cutting and forming'], ['p2', 'process', 'Machining'], ['p3', 'process', 'Welding and assembly'], ['p4', 'process', 'Coating and finishing']],
      edges: [['g', 'tx', 'power'], ['tx', 'pn', 'power'], ['dg', 'pn', 'power'], ['pn', 'ap', 'power'], ['pn', 'cn', 'power'], ['pn', 'pr', 'power'], ['pn', 'wd', 'power'], ['pn', 'ac', 'power'], ['pn', 'ht', 'power'], ['pn', 'pt', 'power'], ['pn', 'lt', 'power'], ['pn', 'hv', 'power'], ['pr', 'p1', 'power'], ['cn', 'p2', 'power'], ['ac', 'p2', 'air'], ['wd', 'p3', 'power'], ['pt', 'p4', 'power'], ['ht', 'p4', 'power'], ['p1', 'p2', 'material'], ['p2', 'p3', 'material'], ['p3', 'p4', 'material']] },
    { id: 'food', name: 'Food processing and cold chain', desc: 'Processing with a boiler, refrigeration and packaging.',
      nodes: [['g', 'grid', 'Grid supply'], ['dg', 'dg', 'DG set'], ['tx', 'transformer', 'Transformer'], ['pn', 'panel', 'Main panel'], ['ap', 'apfc', 'Capacitor bank'], ['bo', 'boiler', 'Steam boiler'], ['rf', 'chiller', 'Refrigeration plant'], ['cr', 'hvac', 'Cold rooms'], ['pc', 'machine', 'Processing lines'], ['ac', 'compressor', 'Air compressor'], ['pk', 'machine', 'Packaging lines'], ['wp', 'pump', 'Water and ETP pumps'], ['lt', 'lighting', 'Lighting'], ['p1', 'process', 'Receiving and cleaning'], ['p2', 'process', 'Cooking or processing'], ['p3', 'process', 'Chilling and storage'], ['p4', 'process', 'Packing and dispatch']],
      edges: [['pn', 'cr', 'power'], ['g', 'tx', 'power'], ['tx', 'pn', 'power'], ['dg', 'pn', 'power'], ['pn', 'ap', 'power'], ['pn', 'rf', 'power'], ['pn', 'pc', 'power'], ['pn', 'ac', 'power'], ['pn', 'pk', 'power'], ['pn', 'wp', 'power'], ['pn', 'lt', 'power'], ['rf', 'cr', 'cooling'], ['wp', 'p1', 'water'], ['pc', 'p1', 'power'], ['bo', 'p2', 'heat'], ['pc', 'p2', 'power'], ['cr', 'p3', 'cooling'], ['pk', 'p4', 'power'], ['ac', 'p4', 'air'], ['p1', 'p2', 'material'], ['p2', 'p3', 'material'], ['p3', 'p4', 'material']] },
    { id: 'pharma', name: 'Pharma, chemicals and cleanrooms', desc: 'Batch processing with chillers, HVAC, a boiler and utilities.',
      nodes: [['g', 'grid', 'Grid supply'], ['dg', 'dg', 'DG set'], ['tx', 'transformer', 'Transformer'], ['pn', 'panel', 'Main panel'], ['ap', 'apfc', 'Capacitor bank'], ['ch', 'chiller', 'Chilled water plant'], ['cp', 'pump', 'Chilled water pumps'], ['ct', 'ctower', 'Cooling tower'], ['bo', 'boiler', 'Steam boiler'], ['ah', 'fan', 'Air-handling units'], ['hv', 'hvac', 'Package air conditioning'], ['ac', 'compressor', 'Air compressor'], ['rx', 'machine', 'Reactors and mixers'], ['wp', 'pump', 'Process and water pumps'], ['lt', 'lighting', 'Lighting'], ['p1', 'process', 'Dispensing and weighing'], ['p2', 'process', 'Reaction or granulation'], ['p3', 'process', 'Drying and finishing'], ['p4', 'process', 'Packing']],
      edges: [['pn', 'ct', 'power'], ['g', 'tx', 'power'], ['tx', 'pn', 'power'], ['dg', 'pn', 'power'], ['pn', 'ap', 'power'], ['pn', 'ch', 'power'], ['pn', 'cp', 'power'], ['ct', 'ch', 'cooling'], ['cp', 'ch', 'cooling'], ['pn', 'ah', 'power'], ['pn', 'hv', 'power'], ['pn', 'ac', 'power'], ['pn', 'rx', 'power'], ['pn', 'wp', 'power'], ['pn', 'lt', 'power'], ['ah', 'p1', 'air'], ['rx', 'p2', 'power'], ['bo', 'p2', 'heat'], ['ch', 'p2', 'cooling'], ['bo', 'p3', 'heat'], ['ac', 'p4', 'air'], ['p1', 'p2', 'material'], ['p2', 'p3', 'material'], ['p3', 'p4', 'material']] },
    { id: 'building', name: 'Commercial building, hotel or hospital', desc: 'Chillers, air handling, lifts, lighting and a back-up DG.',
      nodes: [['g', 'grid', 'Grid supply'], ['dg', 'dg', 'DG set'], ['so', 'solar', 'Rooftop solar'], ['tx', 'transformer', 'Transformer'], ['pn', 'panel', 'Main panel'], ['ap', 'apfc', 'Capacitor bank'], ['ch', 'chiller', 'Chiller plant'], ['cp', 'pump', 'Chilled water pumps'], ['ct', 'ctower', 'Cooling tower'], ['ah', 'fan', 'Air-handling units'], ['sp', 'hvac', 'Split and VRF air conditioning'], ['lf', 'motor', 'Lifts'], ['lt', 'lighting', 'Lighting'], ['wp', 'pump', 'Water pumps'], ['bo', 'boiler', 'Hot water boiler'], ['ot', 'other_elec', 'Plug loads and IT']],
      edges: [['bo', 'ah', 'heat'], ['pn', 'ct', 'power'], ['g', 'tx', 'power'], ['tx', 'pn', 'power'], ['dg', 'pn', 'power'], ['so', 'pn', 'power'], ['pn', 'ap', 'power'], ['pn', 'ch', 'power'], ['pn', 'cp', 'power'], ['ct', 'ch', 'cooling'], ['cp', 'ch', 'cooling'], ['ch', 'ah', 'cooling'], ['pn', 'ah', 'power'], ['pn', 'sp', 'power'], ['pn', 'lf', 'power'], ['pn', 'lt', 'power'], ['pn', 'wp', 'power'], ['pn', 'ot', 'power']] }
  ];
  /* More starting points, built from the same node types. Structure only: every rating, hour and quantity stays blank. */
  function build(id, name, desc, o) {
    var NOPOWER = { boiler: 1, furnace_fuel: 1, other_thermal: 1 };
    var nodes = [['g', 'grid', 'Grid supply'], ['dg', 'dg', 'DG set'], ['tx', 'transformer', 'Transformer'], ['pn', 'panel', 'Main panel'], ['ap', 'apfc', 'Capacitor bank']];
    var edges = [['g', 'tx', 'power'], ['tx', 'pn', 'power'], ['dg', 'pn', 'power'], ['pn', 'ap', 'power']];
    if (o.solar) { nodes.splice(2, 0, ['so', 'solar', 'Solar PV (rooftop or captive)']); edges.push(['so', 'pn', 'power']); }
    (o.eq || []).forEach(function (e) { nodes.push([e[0], e[1], e[2]]); if (!NOPOWER[e[1]]) edges.push(['pn', e[0], 'power']); });
    (o.link || []).forEach(function (l) { edges.push(l); });
    var prev = null;
    if (o.mi) nodes.push(['mi', 'mat_in', o.mi]);
    (o.proc || []).forEach(function (pr, i) {
      var pid = 'p' + (i + 1); nodes.push([pid, 'process', pr[0]]);
      (pr[1] || []).forEach(function (f) { edges.push([f[0], pid, f[1]]); });
      if (prev) edges.push([prev, pid, 'material']); else if (o.mi) edges.push(['mi', pid, 'material']);
      prev = pid;
    });
    if (o.mo && prev) { nodes.push(['mo', 'mat_out', o.mo]); edges.push([prev, 'mo', 'material']); }
    TEMPLATES.push({ id: id, name: name, desc: desc, nodes: nodes, edges: edges });
  }
  build('cement', 'Cement and building materials', 'Raw mill, kiln, clinker cooler, cement mill and packing.', { mi: 'Limestone, clay and additives', mo: 'Cement',
    eq: [['rm', 'motor', 'Raw mill drive'], ['kn', 'furnace_fuel', 'Rotary kiln and precalciner'], ['kf', 'fan', 'Kiln and preheater fans'], ['cf', 'fan', 'Clinker cooler fans'], ['cm', 'motor', 'Cement mill drive'], ['sf', 'fan', 'Separator and mill fans'], ['cw', 'pump', 'Cooling water pumps'], ['ac', 'compressor', 'Air compressor'], ['cv', 'motor', 'Conveyors and elevators'], ['pk', 'machine', 'Packing plant'], ['lt', 'lighting', 'Lighting']],
    link: [['kf', 'kn', 'air'], ['cf', 'kn', 'air']],
    proc: [['Crushing and raw grinding', [['rm', 'power'], ['cv', 'power']]], ['Burning in the kiln', [['kn', 'heat'], ['kf', 'power']]], ['Clinker cooling', [['cf', 'power']]], ['Cement grinding', [['cm', 'power'], ['sf', 'power']]], ['Packing and dispatch', [['pk', 'power'], ['ac', 'air']]]] });
  build('paper', 'Paper and pulp', 'Pulping, stock preparation, paper machine, steam and drying.', { mi: 'Wood, agro-residue or recovered paper', mo: 'Paper or board',
    eq: [['pu', 'motor', 'Pulper and refiners'], ['sp', 'pump', 'Stock and fan pumps'], ['pm', 'motor', 'Paper machine drives'], ['vp', 'pump', 'Vacuum pumps'], ['bo', 'boiler', 'Steam boiler'], ['dr', 'other_thermal', 'Dryer section (steam or fuel)'], ['ac', 'compressor', 'Air compressor'], ['ep', 'pump', 'Effluent treatment pumps and aerators'], ['fn', 'fan', 'Hood and ventilation fans'], ['lt', 'lighting', 'Lighting']],
    link: [['bo', 'dr', 'heat']],
    proc: [['Pulping', [['pu', 'power']]], ['Stock preparation', [['sp', 'power']]], ['Paper machine: forming and pressing', [['pm', 'power'], ['vp', 'power']]], ['Drying', [['dr', 'heat'], ['fn', 'power']]], ['Finishing and dispatch', [['ac', 'air']]]] });
  build('chemicals', 'Chemicals and fertilisers (continuous process)', 'Feed preparation, reactors with fired heaters, steam, separation, cooling and storage.', { mi: 'Feedstock and raw materials', mo: 'Products',
    eq: [['pc', 'compressor', 'Process gas compressor'], ['fh', 'furnace_fuel', 'Fired heater or reformer'], ['bo', 'boiler', 'Steam boiler'], ['pp', 'pump', 'Process and transfer pumps'], ['ch', 'chiller', 'Chilled water plant'], ['ct', 'ctower', 'Cooling tower'], ['cp', 'pump', 'Cooling water pumps'], ['ac', 'compressor', 'Instrument and plant air compressor'], ['rx', 'other_elec', 'Electrically driven process units'], ['ep', 'pump', 'Effluent treatment'], ['lt', 'lighting', 'Lighting']],
    link: [['cp', 'ct', 'cooling'], ['ct', 'ch', 'cooling']],
    proc: [['Feed preparation', [['pp', 'power']]], ['Reaction', [['fh', 'heat'], ['bo', 'heat'], ['pc', 'power'], ['rx', 'power']]], ['Separation and purification', [['bo', 'heat'], ['ch', 'cooling']]], ['Storage, packing and dispatch', [['ac', 'air']]]] });
  build('nonferrous', 'Aluminium and non-ferrous metals', 'Melting, casting, rolling or extrusion and finishing.', { mi: 'Metal, scrap and alloys', mo: 'Cast or worked metal',
    eq: [['ef', 'furnace_ind', 'Electric melting or holding furnace'], ['ff', 'furnace_fuel', 'Fuel-fired melting furnace'], ['rc', 'other_elec', 'Rectifier or electrolysis line'], ['cl', 'machine', 'Casting line'], ['rd', 'motor', 'Rolling or extrusion drives'], ['cw', 'pump', 'Cooling water pumps'], ['ct', 'ctower', 'Cooling tower'], ['ac', 'compressor', 'Air compressor'], ['fn', 'fan', 'Fume extraction fans'], ['lt', 'lighting', 'Lighting']],
    link: [['cw', 'ct', 'cooling'], ['ct', 'ef', 'cooling']],
    proc: [['Melting and alloying', [['ef', 'power'], ['ff', 'heat'], ['rc', 'power']]], ['Casting', [['cl', 'power'], ['cw', 'cooling']]], ['Rolling or extrusion', [['rd', 'power']]], ['Finishing and dispatch', [['ac', 'air'], ['fn', 'power']]]] });
  build('glass', 'Glass, ceramics and refractories', 'Batching, melting or firing, forming, annealing and finishing.', { mi: 'Sand, minerals and cullet', mo: 'Glass or ceramic products',
    eq: [['bt', 'motor', 'Batch plant and crushers'], ['fm', 'furnace_fuel', 'Melting furnace or kiln'], ['eb', 'other_elec', 'Electric boosting'], ['cf', 'fan', 'Combustion air and cooling fans'], ['fo', 'machine', 'Forming machines'], ['an', 'furnace_fuel', 'Annealing lehr or dryer'], ['ac', 'compressor', 'Air compressor'], ['lt', 'lighting', 'Lighting']],
    link: [['cf', 'fm', 'air']],
    proc: [['Batching', [['bt', 'power']]], ['Melting or firing', [['fm', 'heat'], ['eb', 'power'], ['cf', 'power']]], ['Forming', [['fo', 'power'], ['ac', 'air']]], ['Annealing and finishing', [['an', 'heat']]]] });
  build('mining', 'Mine, quarry and mineral processing', 'Extraction, crushing, grinding, dewatering and a diesel fleet.', { mi: 'Ore or rock', mo: 'Concentrate or aggregates',
    eq: [['fl', 'other_thermal', 'Diesel mining fleet and drills'], ['cr', 'motor', 'Crusher drives'], ['cv', 'motor', 'Conveyors'], ['gm', 'motor', 'Mill drives (ball, SAG or roller)'], ['sl', 'pump', 'Slurry and process pumps'], ['dw', 'pump', 'Mine dewatering pumps'], ['vf', 'fan', 'Ventilation fans'], ['ac', 'compressor', 'Air compressor'], ['lt', 'lighting', 'Lighting']],
    proc: [['Extraction', [['fl', 'heat'], ['dw', 'water'], ['vf', 'power']]], ['Crushing', [['cr', 'power'], ['cv', 'power']]], ['Grinding and separation', [['gm', 'power'], ['sl', 'power']]], ['Dewatering and dispatch', [['ac', 'air']]]] });
  build('datacentre', 'Data centre, server rooms and telecom sites', 'IT load, UPS, precision cooling and a back-up DG.', { solar: true,
    eq: [['it', 'machine', 'IT equipment (servers, storage, network)'], ['up', 'other_elec', 'UPS and power distribution'], ['ch', 'chiller', 'Chiller plant'], ['cp', 'pump', 'Chilled water pumps'], ['ct', 'ctower', 'Cooling tower'], ['cr', 'hvac', 'Precision air conditioning'], ['lt', 'lighting', 'Lighting']],
    link: [['ct', 'ch', 'cooling'], ['cp', 'ch', 'cooling'], ['ch', 'cr', 'cooling']] });
  build('sugar', 'Sugar mill and distillery', 'Cane crushing, boiling house, bagasse boiler, fermentation and distillation.', { mi: 'Sugarcane', mo: 'Sugar, ethanol and power',
    eq: [['cm', 'motor', 'Cane preparation and mill drives'], ['bo', 'boiler', 'Bagasse-fired boiler'], ['bf', 'fan', 'Boiler draught fans'], ['jp', 'pump', 'Juice and condensate pumps'], ['ev', 'other_thermal', 'Evaporators and pans (steam)'], ['ce', 'motor', 'Centrifugals'], ['ds', 'other_thermal', 'Distillation (steam)'], ['ct', 'ctower', 'Cooling tower'], ['cw', 'pump', 'Cooling water pumps'], ['ac', 'compressor', 'Air compressor'], ['lt', 'lighting', 'Lighting']],
    link: [['bf', 'bo', 'air'], ['bo', 'ev', 'heat'], ['bo', 'ds', 'heat'], ['cw', 'ct', 'cooling']],
    proc: [['Cane crushing', [['cm', 'power']]], ['Juice heating and evaporation', [['ev', 'heat'], ['jp', 'power']]], ['Crystallisation and centrifuging', [['ce', 'power']]], ['Fermentation and distillation', [['ds', 'heat']]], ['Drying, bagging and dispatch', [['ac', 'air']]]] });
  build('auto', 'Automobile and component assembly', 'Press shop, body shop, paint shop, assembly and testing.', { mi: 'Steel, components and paint', mo: 'Vehicles or assemblies',
    eq: [['ps', 'machine', 'Presses'], ['bs', 'machine', 'Body shop and welding'], ['pb', 'oven', 'Paint curing ovens (electric)'], ['pf', 'furnace_fuel', 'Paint shop burners and ovens (fuel)'], ['pa', 'hvac', 'Paint booth air supply'], ['as', 'machine', 'Assembly lines and conveyors'], ['ts', 'machine', 'Test tracks, rigs and dyno'], ['ch', 'chiller', 'Process chilled water'], ['ct', 'ctower', 'Cooling tower'], ['ac', 'compressor', 'Air compressor'], ['lt', 'lighting', 'Lighting']],
    link: [['ct', 'ch', 'cooling']],
    proc: [['Pressing', [['ps', 'power']]], ['Body shop', [['bs', 'power'], ['ac', 'air']]], ['Paint shop', [['pb', 'power'], ['pf', 'heat'], ['pa', 'power']]], ['Assembly', [['as', 'power']]], ['Testing and dispatch', [['ts', 'power']]]] });
  build('water', 'Water supply, pumping and treatment', 'Intake, treatment, blowers and distribution pumping.', { solar: true, mi: 'Raw water or sewage', mo: 'Treated water or effluent',
    eq: [['rw', 'pump', 'Raw water or intake pumps'], ['tp', 'machine', 'Treatment plant (clarifiers, filters, dosing)'], ['bl', 'fan', 'Aeration blowers'], ['tw', 'pump', 'Treated water or transfer pumps'], ['bp', 'pump', 'Booster and distribution pumps'], ['lt', 'lighting', 'Lighting']],
    proc: [['Intake', [['rw', 'water']]], ['Treatment', [['tp', 'power'], ['bl', 'air']]], ['Distribution or discharge', [['tw', 'water'], ['bp', 'water']]]] });
  build('coldstore', 'Cold storage, warehouse and agri processing', 'Refrigeration plant, cold rooms, sorting and grading, and packing.', { solar: true, mi: 'Produce or goods received', mo: 'Goods dispatched',
    eq: [['rf', 'chiller', 'Refrigeration plant (compressors)'], ['ec', 'ctower', 'Evaporative condensers'], ['cp', 'pump', 'Condenser water pumps'], ['cr', 'hvac', 'Cold rooms and evaporators'], ['ef', 'fan', 'Evaporator and ventilation fans'], ['sg', 'machine', 'Sorting, grading and packing lines'], ['ac', 'compressor', 'Air compressor'], ['lt', 'lighting', 'Lighting']],
    link: [['cp', 'ec', 'cooling'], ['ec', 'rf', 'cooling'], ['rf', 'cr', 'cooling']],
    proc: [['Receiving and sorting', [['sg', 'power']]], ['Chilling', [['cr', 'cooling']]], ['Storage', [['ef', 'power'], ['cr', 'cooling']]], ['Packing and dispatch', [['ac', 'air']]]] });

  /* Which starting point suits which industry. First in the list is the nearest. */
  var TPL_FOR = {
    'Textiles and apparel': ['textile'], 'Leather and footwear': ['textile', 'engineering'], 'Iron and steel': ['steel', 'foundry'], 'Aluminium and other metals': ['nonferrous', 'foundry'],
    'Metal products and fabrication': ['engineering', 'foundry'], 'Cement and building materials': ['cement'], 'Glass and ceramics': ['glass'], 'Chemicals and fertilisers': ['chemicals', 'pharma'],
    'Pharmaceuticals': ['pharma'], 'Medical devices': ['pharma', 'plastics'], 'Cosmetics and personal care': ['pharma', 'food'], 'Plastics and rubber': ['plastics'], 'Paper and pulp': ['paper'],
    'Printing and packaging': ['plastics', 'engineering'], 'Wood and furniture': ['engineering'], 'Automotive and engineering': ['auto', 'engineering'], 'Electronics and electrical': ['engineering', 'plastics'],
    'Semiconductors': ['pharma'], 'Machinery and equipment': ['engineering'], 'Aerospace and defence': ['engineering'], 'Shipbuilding and rail equipment': ['engineering'], 'Dairy': ['food'],
    'Food and beverage processing': ['food'], 'Meat, poultry and seafood processing': ['food', 'coldstore'], 'Sugar and ethanol': ['sugar'], 'Brewing, distilling and soft drinks': ['food', 'sugar'],
    'Tobacco': ['food'], 'Toys, sports goods and other consumer goods': ['plastics'], 'Other manufacturing': ['engineering'],
    'Horticulture and floriculture': ['coldstore'], 'Fisheries and aquaculture': ['coldstore'], 'Agricultural services and cold storage': ['coldstore'], 'Poultry and egg farming': ['coldstore'], 'Crop farming': ['water'], 'Plantations (tea, coffee, rubber, palm, spices)': ['food'], 'Fuel retail and distribution': ['building'],
    'Coal and lignite mining': ['mining'], 'Metal ore mining': ['mining'], 'Stone, sand and quarrying': ['mining'], 'Salt and other minerals': ['mining'], 'Mining services': ['mining'],
    'Oil and gas': ['chemicals'], 'Hydrogen and biofuels': ['chemicals', 'sugar'], 'Water supply': ['water'], 'Sewage and wastewater treatment': ['water'], 'Waste collection and recycling': ['engineering'],
    'Warehousing and cold chain': ['coldstore'], 'Grocery and supermarkets': ['building', 'coldstore'], 'Vehicle sales and repair': ['engineering'], 'Restaurants and catering': ['food', 'building'],
    'Data centres and hosting': ['datacentre'], 'Mobile and broadband operators': ['datacentre', 'building'], 'Telecom towers and infrastructure': ['datacentre'], 'Satellite and broadcasting infrastructure': ['datacentre', 'building'],
    'Broadcasting and streaming': ['datacentre', 'building'], 'Pharmacies and medical retail': ['building']
  };
  var TPL_SERVICE = { realestate: 1, trade: 1, hospitality: 1, it: 1, telecom: 1, prof: 1, finance: 1, health: 1, education: 1, media: 1, public: 1, transport: 1 };
  function templatesFor(sector, sub) {
    var l = TPL_FOR[sub]; if (l) return l.slice();
    return TPL_SERVICE[sector] ? ['building'] : [];
  }

  function fromTemplate(id) {
    var t = TEMPLATES.filter(function (x) { return x.id === id; })[0]; var net = newNet(); if (!t) return net;
    var map = {};
    t.nodes.forEach(function (d) { var n = addNode(net, d[1], d[2]); map[d[0]] = n.id; });
    t.edges.forEach(function (e) { connect(net, map[e[0]], map[e[1]], e[2]); });
    return net;
  }
  function fieldList(type) { return T[type] ? T[type].fields : []; }

  /* ---------- plant map as a fallback when no bills or fuel records are filed ---------- */
  /* Electricity the map says is bought from the grid: everything the equipment draws (and the transformer and cable
     losses), less what the map says is generated on site. It rests on ratings, load and hours unless measured. */
  function boughtKwh(an) {
    if (!an || !an.totals) return null;
    var t = an.totals, modelled = (t.elecKwh || 0) + (t.lossKwh || 0), kwh = modelled - (t.onsiteGen || 0);
    if (!(kwh > 0)) return null;
    var share = t.measuredShare;
    return { kwh: kwh, modelled: modelled, gen: t.onsiteGen || 0, nodes: t.nodes, measuredShare: share,
      note: 'The plant map draws ' + Math.round(modelled / 1000).toLocaleString('en-US') + ' MWh a year' + (t.onsiteGen > 0 ? ', of which ' + Math.round(t.onsiteGen / 1000).toLocaleString('en-US') + ' MWh is generated on site' : '') + '. ' + (share != null ? Math.round(share) + '% of the map\'s electricity is measured; the rest is worked out from rating, load factor and running hours.' : 'Equipment energy is worked out from rating, load factor and running hours, not measured.') };
  }
  /* Fuel quantities typed into fired equipment and generator sets on the map, as ordinary fuel rows. */
  function plantFuelRows(net) {
    var rows = [];
    ((net && net.nodes) || []).forEach(function (n) {
      var p = n.p || {};
      if (p.fuel && pos(p.fuel_qty) && p.fuel_unit) rows.push({ fuel: p.fuel, qty: p.fuel_qty, unit: p.fuel_unit, use: 'stationary', basis: 'From the plant map', what: n.name });
      else if (n.type === 'dg' && pos(p.litres)) rows.push({ fuel: 'diesel', qty: p.litres, unit: 'litre', use: 'stationary', basis: 'From the plant map', what: n.name });
    });
    return rows;
  }
  /* One place that works out the inventory, the plant inputs and the plant analysis together, so the dashboard, the
     report and the tests all agree. ctx = { DATA, convert, FACTORS, CALC }. sum = bill summary or null. */
  function resolve(a, net, sum, ctx) {
    var base = { DATA: ctx.DATA, convert: ctx.convert, FACTORS: ctx.FACTORS };
    var inv = ctx.CALC.inventory(a, base);
    var hasBills = !!(sum && sum.n > 0);
    var env = envOf(a, { FACTORS: ctx.FACTORS }, inv, hasBills ? sum : null);
    if (env.gridEf == null) { var g = ctx.CALC.gridEf(a, base); if (g) { env.gridEf = g.ef; env.gridEfScreening = !!g.screening; } }
    var hasNet = !!(net && net.nodes && net.nodes.length), an = null, screening = null, err = null;
    try { an = hasNet ? analyse(net, env) : null; } catch (e) { an = null; err = e.message; }
    if (an) {
      var pk = inv.elec.rows === 0 ? boughtKwh(an) : null;
      var pf = !(a.d_fuels && a.d_fuels.length) && a.d_fuels_have !== 'nofuel' ? plantFuelRows(net) : [];
      if (pk || pf.length) {
        var inv2 = ctx.CALC.inventory(a, Object.assign({ plantKwh: pk, plantFuel: pf }, base));
        inv = inv2; screening = { elec: !!(inv2.elec && inv2.elec.screening), fuel: !!(inv2.fuels && inv2.fuels.fromPlant), kwh: pk, fuelRows: pf };
      }
    }
    return { inv: inv, env: env, an: an, hasNet: hasNet, hasBills: hasBills, screening: screening, err: err };
  }

  return { TYPES: T, CATS: CATS, KINDS: KINDS, VERDICT: VERDICT, TEMPLATES: TEMPLATES, templatesFor: templatesFor, TPL_FOR: TPL_FOR, newNet: newNet, addNode: addNode, removeNode: removeNode, connect: connect, disconnect: disconnect, node: node, clean: clean, analyse: analyse, measures: measures, layout: layout, fromTemplate: fromTemplate, envOf: envOf, fieldList: fieldList, boughtKwh: boughtKwh, plantFuelRows: plantFuelRows, resolve: resolve, unitsFor: unitsFor, fuelGJ: fuelGJ, fuelEfKgGJ: fuelEfKgGJ, stackEff: stackEff, combClass: combClass, FUEL_SEL: FUEL_SEL, NW: NW, NH: NH, KWH_PER_GJ: KWH_PER_GJ };
})();
if (typeof module !== 'undefined') module.exports = NET;

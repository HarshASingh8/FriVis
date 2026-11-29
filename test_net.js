var assert = require('assert');
var NET = require('./net.js'), FACTORS = require('./factors.js'), CALC = require('./calc.js'), C = require('./core.js'), DATA = require('./gwp.json');
var n = 0; function ok(m) { n++; console.log('ok', m); }
function close(a, b, tol, msg) { assert(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), msg + ': got ' + a + ' want ' + b); }
var env = { factors: FACTORS, tariff: 8, gridEf: 0.7, billedKwh: null };
function one(type, p, e) { var net = NET.newNet(); NET.addNode(net, type, 'T', p); var r = NET.analyse(net, e || env); return r.nodes[0]; }

// 1. Transformer: 1000 kVA, NLL 1.5, FLL 10, load 500 kVA, 8760 h
var t = one('transformer', { qty: 1, rated_kva: 1000, nll_kw: 1.5, fll_kw: 10, load_kva: 500, pf: 0.9 });
close(t.lossKwh, 10 * 0.25 * 8760 + 1.5 * 8760, 1e-9, 'transformer losses'); assert.equal(t.verdict, 'ok');
var best = t.metrics.filter(function (x) { return x.label.indexOf('Best') === 0; })[0]; close(best.v, Math.sqrt(1.5 / 10) * 100, 0.01, 'best loading');
var eta = t.metrics.filter(function (x) { return x.label.indexOf('Efficiency') === 0; })[0]; var po = 450; close(eta.v, po / (po + 1.5 + 10 * 0.25) * 100, 0.01, 'transformer efficiency');
var am = t.ecms.filter(function (e) { return e.id === 'amorph'; })[0]; close(am.kwh, 0.65 * 1.5 * 8760, 1e-9, 'amorphous saving');
ok('transformer');
// 2. Two lightly loaded transformers -> switch one off
var t2 = one('transformer', { qty: 2, rated_kva: 1000, nll_kw: 1.5, fll_kw: 10, load_kva: 500, pf: 0.9 });
close(t2.metrics[0].v, 25, 1e-9, 'loading 25%'); assert.equal(t2.verdict, 'check');
assert(t2.ecms.some(function (e) { return e.id === 'switchoff'; })); ok('two transformers');
// 3. Servo on a steady supply
var sv = one('servo', { qty: 1, kva: 100, load_kw: 60, eff_pct: 97, hours: 8000, v_min: 405, v_max: 425 });
close(sv.lossKwh, 60 * (1 / 0.97 - 1) * 8000, 1e-9, 'servo loss'); assert.equal(sv.verdict, 'poor'); assert(sv.ecms[0].id === 'bypass'); ok('servo');
// 4. Compressor: 55 kW measured, 8.0 m3/min, 8000 h, 35% unloaded, 28% leakage
var cp = one('compressor', { ctype: 'screw', qty: 1, rated_kw: 55, fad: 8, meas_kw: 52, unload_pct: 35, leak_pct: 28, hours: 8000 });
close(cp.metrics[0].v, 6.5, 1e-9, 'spc'); assert.equal(cp.verdict, 'poor');
var lk = cp.ecms.filter(function (e) { return e.id === 'leak'; })[0]; close(lk.kwh, 52 * 8000 * 0.18, 1e-9, 'leak saving');
var vsd = cp.ecms.filter(function (e) { return e.id === 'vsd'; })[0]; close(vsd.kwh, 52 * 8000 * 0.35 * 0.27, 1e-9, 'vsd saving');
assert.equal(cp.kwh, 52 * 8000); assert.equal(cp.basis, 'measured'); ok('compressor');
// 4b. maker's rated figure beats the indicative band
var cp2 = one('compressor', { ctype: 'screw', qty: 1, fad: 8, meas_kw: 52, rated_spc: 6.0, hours: 8000 });
assert.equal(cp2.checks[0].sev, 'ok'); ok('compressor maker figure');
// 5. Chiller
var ch = one('chiller', { ctype: 'water', qty: 1, cap_tr: 100, meas_kw: 110, flow_m3h: 60, t_ret: 12, t_sup: 7, hours: 6000 });
var tr = 60 * 1000 * 5 / 3024; close(ch.metrics[0].v, Math.round(tr * 10) / 10, 0.01, 'TR'); close(ch.metrics[1].v, Math.round(110 / tr * 100) / 100, 0.01, 'kW/TR');
assert.equal(ch.verdict, 'poor'); var cg = ch.ecms.filter(function (e) { return e.id === 'chgap'; })[0]; close(cg.kwh, (110 / tr - 0.85) * tr * 6000, 1e-6, 'chiller gap'); assert(cg.upper); ok('chiller');
// 6. Pump: 30 m3/h, 40 m, 5 kW -> 30*40/(367*5)=65.4%
var pu = one('pump', { ptype: 'cw', qty: 1, rated_kw: 7.5, meas_kw: 5, flow_m3h: 30, head_m: 40, hours: 8000 });
close(pu.metrics[0].v, 65.4, 0.01, 'pump efficiency'); assert.equal(pu.verdict, 'ok');
var pu2 = one('pump', { qty: 1, meas_kw: 5, flow_m3h: 100, head_m: 40, hours: 8000, throttle: 'heavy' }); assert.equal(pu2.checks[0].sev, 'check'); ok('pump');
// 7. Fan efficiency
var fn = one('fan', { qty: 1, meas_kw: 20, flow_m3s: 10, pressure_pa: 1200, hours: 8000, damper: 'heavy' });
close(fn.metrics[0].v, 60, 1e-9, 'fan eff'); assert(fn.ecms.some(function (e) { return e.id === 'fanvfd'; })); ok('fan');
// 8. Motor loading
var mo = one('motor', { qty: 1, shaft_kw: 37, meas_kw: 20, ie: 'ie1', hours: 6000 });
close(mo.metrics[0].v, 20 * 0.89 / 37 * 100, 0.01, 'motor load'); assert(mo.ecms.some(function (e) { return e.id === 'ie3'; })); ok('motor');
// 9. Induction furnace
var fi = one('furnace_ind', { metal: 'iron', qty: 1, kwh_year: 7200000, tonnes: 10000 });
close(fi.metrics[0].v, 720, 1e-9, 'kwh/t'); assert.equal(fi.verdict, 'check'); assert.equal(fi.basis, 'measured');
close(fi.ecms[0].kwh, (720 - 650) * 10000, 1e-9, 'furnace gap'); ok('induction furnace');
// 10. Boiler: natural gas, 100000 m3, O2 6%, stack 260C, ambient 30C
var bo = one('boiler', { fuel: 'natgas', fuel_qty: 100000, fuel_unit: 'm3', o2: 6, t_stack: 260, t_amb: 30, hours: 8000 });
var gjwant = 100000 / 0.028316846592 * 0.001026 * 1.055056; close(bo.gj, gjwant, 1e-9, 'boiler GJ');
var co2 = 11.9 * (21 - 6) / 21, qa = 0.37 * 230 / co2, eff = 100 - qa - 2; var em = bo.metrics.filter(function (x) { return x.label.indexOf('Combustion') === 0; })[0]; close(em.v, Math.round(eff * 10) / 10, 0.002, 'stack efficiency');
assert(bo.ecms.some(function (e) { return e.id === 'o2'; })); var e1 = bo.ecms.filter(function (e) { return e.id === 'o2'; })[0];
var eff2 = 100 - 0.37 * 230 / (11.9 * (21 - 2.5) / 21) - 2; close(e1.gj, bo.gj * (1 - eff / eff2), 1e-9, 'o2 trim saving'); ok('boiler stack');
// 11. DG efficiency and gen counted as supply
var dg = one('dg', { rated_kva: 500, pf: 0.8, hours: 400, litres: 20000, kwh_gen: 50000, diesel_price: 90 });
close(dg.metrics[0].v, 2.5, 1e-9, 'dg kwh/l'); assert.equal(dg.verdict, 'poor'); assert.equal(dg.gen, 50000);
close(dg.metrics[1].v, 36, 1e-9, 'own power cost'); ok('dg');
// 12. Grid contract demand
var gr = one('grid', { contract_kva: 1000, md_kva: 500, pf: 0.99 }); assert(gr.checks.some(function (c) { return c.sev === 'check'; })); assert(gr.ecms.some(function (e) { return e.id === 'cd'; }));
var gr2 = one('grid', { contract_kva: 1000, md_kva: 1100, pf: 0.99 }); assert.equal(gr2.verdict, 'poor'); ok('grid');
// 13. Power factor ECM uses transformer copper losses
var net = NET.newNet(); var tx = NET.addNode(net, 'transformer', 'TX', { qty: 1, rated_kva: 1000, nll_kw: 1.5, fll_kw: 10, load_kva: 500, pf: 0.9 });
var ap = NET.addNode(net, 'apfc', 'APFC', { avg_kw: 450, pf_now: 0.9, pf_target: 0.99 }); NET.connect(net, tx.id, ap.id, 'power');
var an = NET.analyse(net, env); var pfe = an.ecms.filter(function (e) { return e.id === 'pf'; })[0];
close(pfe.elecKwh, 10 * 0.25 * 8760 * (1 - Math.pow(0.9 / 0.99, 2)), 1e-9, 'pf saving');
var kv = 450 * (Math.tan(Math.acos(0.9)) - Math.tan(Math.acos(0.99))); close(an.nodes[1].metrics[1].v, Math.round(kv), 1, 'kvar needed'); ok('apfc');
// 14. Lighting
var li = one('lighting', { tech: 't12', n: 100, watts: 55, hours: 4000 }); close(li.ecms[0].kwh, 5.5 * 0.6 * 4000, 1e-9, 'led saving'); assert.equal(li.verdict, 'poor'); ok('lighting');
// 15. Machine with idle running
var ma = one('machine', { qty: 2, run_kw: 20, idle_kw: 6, idle_pct: 40, hours: 5000 });
close(ma.kwh, 2 * 5000 * (20 * 0.6 + 6 * 0.4), 1e-9, 'machine kwh'); close(ma.ecms[0].kwh, 2 * 5000 * 6 * 0.4 * 0.7, 1e-9, 'idle saving'); ok('machine');
// 16. Not enough data never invents a number
['compressor', 'chiller', 'pump', 'fan', 'motor', 'boiler', 'furnace_ind', 'transformer', 'dg', 'solar', 'lighting', 'hvac', 'machine', 'grid', 'apfc'].forEach(function (ty) { var x = one(ty, {}); assert.equal(x.verdict, 'nodata', ty); assert.equal(x.kwh, null, ty + ' kwh'); assert(x.ecms.every(function (e) { return e.kwh == null || e.kwh >= 0; }), ty); });
ok('empty nodes say not enough data');
// 17. Energy balance and process attribution
var net2 = NET.fromTemplate('steel'); var cnt = net2.nodes.length;
function by(name) { return net2.nodes.filter(function (x) { return x.name === name; })[0]; }
Object.assign(by('Air compressor').p, { ctype: 'screw', qty: 1, meas_kw: 100, hours: 8000, fad: 15 });
Object.assign(by('Induction melting furnace').p, { metal: 'iron', kwh_year: 4000000, tonnes: 6000 });
Object.assign(by('Rolling mill drive').p, { qty: 1, shaft_kw: 200, meas_kw: 150, ie: 'ie3', hours: 4000 });
Object.assign(by('Main transformer').p, { qty: 1, rated_kva: 2000, nll_kw: 3, fll_kw: 20, load_kva: 1000, pf: 0.95 });
var envB = Object.assign({}, env, { billedKwh: 5600000 }); var a2 = NET.analyse(net2, envB);
var modelled = 800000 + 4000000 + 600000 + (20 * 0.25 * 8760 + 3 * 8760); close(a2.balance.modelled, modelled, 1e-9, 'modelled'); close(a2.balance.gapPct, (modelled - 5600000) / 5600000 * 100, 1e-9, 'gap');
assert.equal(a2.orphan.length, 0); assert.equal(a2.unfed.length, 0, 'steel template is fully connected: ' + a2.unfed);
// Process energy: compressor feeds only Casting; furnace feeds Melting; mill feeds Rolling; losses are shared by load
var P = {}; a2.processes.forEach(function (p) { P[p.name] = p; });
var melt = P['Scrap charging and melting'], cast = P['Casting into billets'], roll = P['Rolling'];
assert(melt.mix.some(function (m) { return m.type === 'Induction furnace' && Math.abs(m.kwh - 4000000) < 1e-6; }), 'furnace to melting');
assert(cast.mix.some(function (m) { return m.type === 'Air compressor' && Math.abs(m.kwh - 800000) < 1e-6; }), 'compressor to casting');
assert(roll.mix.some(function (m) { return m.type === 'Motor-driven equipment' && Math.abs(m.kwh - 600000) < 1e-6; }), 'mill to rolling');
var lossTotal = 20 * 0.25 * 8760 + 3 * 8760, lossShare = 0; a2.processes.forEach(function (p) { p.mix.forEach(function (m) { if (m.type === 'Transformer') lossShare += m.kwh; }); });
assert(lossShare > 0 && lossShare <= lossTotal + 1e-6, 'transformer losses shared'); assert(melt.kwh > roll.kwh);
ok('balance and attribution');
// conservation: allocated + unallocated = total
var totE = a2.totals.elecKwh + a2.totals.lossKwh, sumE = a2.processes.reduce(function (s, p) { return s + p.kwh; }, 0);
close(sumE + a2.unallocated.kwh, totE, 1e-9, 'energy conserved across processes'); ok('conservation');
// 18. Stated shares
var net3 = NET.newNet(); var c1 = NET.addNode(net3, 'compressor', 'C', { ctype: 'screw', qty: 1, meas_kw: 100, hours: 1000 }); var pa = NET.addNode(net3, 'process', 'A', { output: 100, output_unit: 'units' }), pb = NET.addNode(net3, 'process', 'B', {});
NET.connect(net3, c1.id, pa.id, 'air', 25); NET.connect(net3, c1.id, pb.id, 'air');
var a3 = NET.analyse(net3, env); var PA = a3.processes.filter(function (p) { return p.name === 'A'; })[0], PB = a3.processes.filter(function (p) { return p.name === 'B'; })[0];
close(PA.kwh, 25000, 1e-9, 'share A'); close(PB.kwh, 75000, 1e-9, 'share B'); close(PA.sec, 250, 1e-9, 'kWh per unit'); ok('stated shares');
// 19. Templates are complete and every analysis runs without throwing
NET.TEMPLATES.forEach(function (t) { var nn = NET.fromTemplate(t.id); var an = NET.analyse(nn, env); assert.equal(an.orphan.length, 0, t.id + ' orphans ' + an.orphan); assert.equal(an.unfed.length, 0, t.id + ' unfed ' + an.unfed); var L = NET.layout(nn, an, 'util'); assert(L.width > 0 && L.height > 0); NET.layout(nn, an, 'process'); });
ok('templates');
// 20. Sub-meter check
var net4 = NET.newNet(); var pn = NET.addNode(net4, 'panel', 'P', { kwh_year: 200000 }); var m1 = NET.addNode(net4, 'motor', 'M1', { qty: 1, shaft_kw: 20, meas_kw: 10, ie: 'ie3', hours: 10000 }), m2 = NET.addNode(net4, 'motor', 'M2', { qty: 1, shaft_kw: 20, meas_kw: 10, ie: 'ie3', hours: 10000 });
NET.connect(net4, pn.id, m1.id, 'power'); NET.connect(net4, pn.id, m2.id, 'power'); var a4 = NET.analyse(net4, env); close(a4.meters[0].modelled, 200000, 1e-9, 'meter'); assert.equal(a4.meters[0].verdict, 'ok'); ok('sub-meter');
// 21. Hostile and broken saved networks never throw
var bad = { nodes: [{ id: 'a', type: 'nope', p: {} }, { id: 'b', type: 'pump', p: { qty: 'x', flow_m3h: NaN, head_m: Infinity, hours: -5 } }, null, { id: 'b', type: 'pump' }], edges: [{ from: 'b', to: 'b', kind: 'power' }, { from: 'q', to: 'b', kind: 'power' }, null], ecm: 5, seq: 'x' };
var an5 = NET.analyse(bad, env); assert.equal(an5.nodes.length, 1); NET.layout(bad, an5, 'util'); NET.analyse(null, env); NET.analyse(undefined, undefined); ok('hostile input');
// 22. Cycles do not hang
var net6 = NET.newNet(); var x1 = NET.addNode(net6, 'pump', 'x1', { qty: 1, meas_kw: 5, hours: 1000 }), x2 = NET.addNode(net6, 'pump', 'x2', { qty: 1, meas_kw: 5, hours: 1000 }), pp = NET.addNode(net6, 'process', 'p', {});
NET.connect(net6, x1.id, x2.id, 'water'); NET.connect(net6, x2.id, x1.id, 'water'); NET.connect(net6, x2.id, pp.id, 'water'); var a6 = NET.analyse(net6, env); NET.layout(net6, a6, 'util'); ok('cycles');
// 23. Remove a node removes its links and ECM settings
NET.removeNode(net6, x1.id); assert.equal(net6.edges.length, 1); ok('remove node');
// 24. ECM investment feeds the money tests
var net7 = NET.newNet(); var cc = NET.addNode(net7, 'compressor', 'C', { ctype: 'screw', qty: 1, meas_kw: 52, hours: 8000, leak_pct: 28 }); net7.ecm[cc.id + ':leak'] = { invest: 100000 };
var a7 = NET.analyse(net7, env); var le = a7.ecms.filter(function (e) { return e.id === 'leak'; })[0]; close(le.money, 52 * 8000 * 0.18 * 8, 1e-9, 'money'); close(le.payback, 100000 / le.money, 1e-9, 'payback'); close(le.tco2, 52 * 8000 * 0.18 * 0.7 / 1000, 1e-9, 'tco2');
var ms = NET.measures(a7, CALC, 0.1, 0.7); assert.equal(ms.length, 1); close(ms[0].saving, le.money, 1e-9, 'measure saving'); assert(ms[0].npv > 0); ok('money tests');
// 25. Fuel ECM money from fuel price
var net8 = NET.newNet(); var bb = NET.addNode(net8, 'boiler', 'B', { fuel: 'natgas', fuel_qty: 100000, fuel_unit: 'm3', fuel_cost: 40, o2: 6, t_stack: 260, t_amb: 30 }); var a8 = NET.analyse(net8, env);
var o2e = a8.ecms.filter(function (e) { return e.id === 'o2'; })[0]; var unitGJ = 0.001026 / 0.028316846592 * 1.055056; close(o2e.money, o2e.fuelGJ / unitGJ * 40, 1e-9, 'fuel money'); assert(o2e.tco2 > 0); ok('fuel ecm money');
console.log('\nALL', n, 'GROUPS PASSED');

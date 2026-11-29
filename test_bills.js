var assert = require('assert'), B = require('./bills.js'); var n = 0; function ok(m) { n++; console.log('ok', m); }
function close(a, b, t, m) { assert(Math.abs(a - b) <= t, m + ': got ' + a + ' want ' + b); }
var t1 = [
  'STATE ELECTRICITY BOARD - HT CONSUMER BILL',
  'Consumer No: 123456789   Bill Date: 05-May-2025',
  'Billing Period: 01-Apr-2025 to 30-Apr-2025',
  'Contract Demand : 500 kVA',
  'Maximum Demand Recorded : 412.5 kVA',
  'Units Consumed (kWh) : 1,86,450',
  'kVAh Consumption : 1,91,200',
  'Power Factor : 0.975',
  'Energy Charges (Rs) : 13,05,150.00',
  'Demand Charges (Rs) : 1,25,000.00',
  'Power factor incentive : -12,300.00',
  'Total Amount Payable : 14,61,830.00'].join('\n');
var r = B.parseText(t1); assert(r.ok);
close(r.fields.kwh, 186450, 0, 'kwh'); close(r.fields.kvah, 191200, 0, 'kvah'); close(r.fields.md, 412.5, 0, 'md'); close(r.fields.cd, 500, 0, 'cd'); close(r.fields.pf, 0.975, 0, 'pf'); close(r.fields.amount, 1461830, 0, 'amount');
close(r.fields.energyCharge, 1305150, 0, 'energy charge'); assert.equal(r.period.days, 30); assert.equal(r.period.start.iso, '2025-04-01'); assert.equal(B.monthOf(r.period), 3);
assert(r.found.every(function (f) { return f.line && f.line.length; }), 'every value shows its source line'); ok('HT bill text');
// kVAh must not be read as kWh
var r2 = B.parseText('Billing period 01/05/2025 to 31/05/2025\nkVAh consumption 120000\nTotal amount payable 950000'); assert(r2.fields.kwh == null && r2.fields.kvah === 120000); assert(r2.notes.some(function (x) { return /kVAh but no kWh/.test(x); })); ok('kVAh is not kWh');
// PF as percent, and bad PF
var r3 = B.parseText('Units consumed kWh 5000\nPower factor 96\nTotal bill 40000'); close(r3.fields.pf, 0.96, 1e-9, 'pf percent'); var r4 = B.parseText('Units consumed kWh 5000\nPower factor 1500'); assert(r4.fields.pf == null); ok('power factor forms');
// nothing found
var r5 = B.parseText('hello world, this is not a bill at all'); assert(!r5.ok && r5.notes.length); assert(!B.parseText('').ok); ok('no match is said plainly');
// rate lines must not be read as consumption
var r6 = B.parseText('Rate per kWh : 7.20\nUnits consumed : 4,200\nAmount payable : 30,240'); close(r6.fields.kwh, 4200, 0, 'rate line ignored'); ok('rate line ignored');
// diesel invoice
var f = B.parseFuelText('TAX INVOICE\nInvoice Date: 12-Jul-2025\nHigh Speed Diesel\nQuantity (Ltrs): 1,000.00\nRate per litre 91.50\nTotal Amount 91,500.00'); close(f.fields.litres, 1000, 0, 'litres'); close(f.fields.rate, 91.5, 0, 'rate'); close(f.fields.amount, 91500, 0, 'amount'); assert.equal(f.date.m, 6); assert(!f.notes.length); ok('diesel invoice');
var f2 = B.parseFuelText('Quantity litres 1000\nRate per litre 90\nTotal amount 150000'); assert(f2.notes.some(function (x) { return /does not match/.test(x); })); ok('fuel invoice mismatch flagged');
// CSV
var csv = 'Month,kWh,kVAh,MD (kVA),PF,Amount (Rs)\nApr-2025,186450,191200,412,0.975,1461830\nMay-2025,"2,01,000",208000,430,0.97,1590000\nJun,210000,,445,97,1700000\nNotamonth,1,2,3,0.9,4';
var c = B.parseCsv(csv); assert(c.ok); assert.equal(c.rows.length, 3); close(c.rows[1].kwh, 201000, 0, 'csv indian number'); close(c.rows[2].pf, 0.97, 1e-9, 'csv pf'); assert(c.warnings.some(function (x) { return /not recognised/.test(x); })); assert.equal(c.rows[0].month, 3); ok('CSV');
assert(!B.parseCsv('a,b\n1,2').ok); assert(!B.parseCsv('').ok); ok('CSV rejects what it cannot read');
// check
assert(B.check({ kwh: 100, kvah: 90 }).length === 1); assert(B.check({ kwh: 10000, amount: 5000 }).length === 1); assert(B.check({ kwh: 10000, amount: 80000 }).length === 0); assert(B.check({ days: 90 }).length === 1); assert(B.check({ kwh: 100, kvah: 120, pf: 0.7 }).length === 1); ok('bill checks');
// summarise
var order = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
var list = [{ kind: 'grid', month: 3, kwh: 1000, amount: 8000, pf: 0.9, md: 100 }, { kind: 'grid', month: 3, kwh: 1000, amount: 8000, pf: 1.0, md: 120 }, { kind: 'grid', month: 4, kwh: 3000, amount: 24000, pf: 0.95 }, { kind: 'dg', litres: 200, amount: 18000 }, { kind: 'grid', month: 5, kwh: 500, use: false }];
var s = B.summarise(list, order); close(s.months[0].kwh, 2000, 0, 'two bills same month add'); close(s.months[0].md, 120, 0, 'md is the max'); close(s.months[0].pf, 0.95, 1e-9, 'pf weighted by kWh'); close(s.kwh, 5000, 0, 'total'); assert.equal(s.n, 2); close(s.annualKwh, 5000 / 2 * 12, 1e-9, 'annualised'); assert(s.annualIsEstimate);
close(s.pf, (0.9 * 1000 + 1.0 * 1000 + 0.95 * 3000) / 5000, 1e-9, 'overall pf'); close(s.dg.litres, 200, 0, 'dg litres'); close(s.tariff, 8, 1e-9, 'tariff'); var rows = B.toMonthRows(s); assert.equal(rows[0].kwh, 2000); assert.equal(rows[2].kwh, undefined); ok('summarise');
// anomalies
var mo = order.map(function (m, i) { return { m: m, kwh: i === 4 ? 400000 : i === 8 ? 40000 : 200000 }; }); var an = B.anomalies(mo); assert.equal(an.length, 2); assert(an.some(function (x) { return x.kind === 'high' && x.m === 'Aug'; }) && an.some(function (x) { return x.kind === 'low' && x.m === 'Dec'; })); assert.equal(B.anomalies(mo.slice(0, 4)).length, 0); ok('anomalies');
console.log('\nALL', n, 'BILL TESTS PASSED');

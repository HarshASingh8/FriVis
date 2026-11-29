var assert = require('assert'), CERTS = require('./certs.js'); var n = 0; function ok(m) { n++; console.log('ok', m); }
function close(a, b, t, m) { assert(Math.abs(a - b) <= t, m + ': got ' + a + ' want ' + b); }
function inv(s1, s2) { return { scope1: s1, scope2loc: s2, elec: { ok: true }, fuels: { rows: [1] }, s3: { quantified: 0 } }; }
var a = { i_sub: 'Steel', d_prod_qty: 100000, d_prod_unit: 'tonnes' };
// 1.5 t/t -> 5 stars, greenness (2.2-1.5)/2.2
var g = CERTS.greenSteel(a, inv(100000, 50000)); assert(g.ok); close(g.intensity, 1.5, 1e-12, 'intensity'); assert.equal(g.stars, 5); close(g.greenness, (2.2 - 1.5) / 2.2 * 100, 1e-9, 'greenness'); assert.equal(g.next, undefined); ok('five star');
assert.equal(CERTS.greenSteel(a, inv(120000, 70000)).stars, 4, '1.9'); assert.equal(CERTS.greenSteel(a, inv(140000, 70000)).stars, 3, '2.1'); assert.equal(CERTS.greenSteel(a, inv(150000, 70000)).stars, 3, '2.2 is the limit, inclusive');
var g0 = CERTS.greenSteel(a, inv(160000, 70000)); assert.equal(g0.stars, 0); assert.equal(g0.greenness, 0); assert(g0.next.cut > 0); ok('bands');
var g4 = CERTS.greenSteel(a, inv(120000, 70000)); close(g4.next.cut, 1.9 - 1.6, 1e-9, 'cut to five stars'); ok('next star');
// upstream added moves the band
var gu = CERTS.greenSteel(Object.assign({ cert_s3: 30000 }, a), inv(100000, 50000)); close(gu.intensity, 1.8, 1e-12, 'upstream included'); assert.equal(gu.stars, 4); assert(!gu.flags.some(function (f) { return /Upstream/.test(f); })); assert(g.flags.some(function (f) { return /Upstream/.test(f); })); ok('upstream');
// missing data is said, not guessed
assert(!CERTS.greenSteel({}, inv(1, 1)).ok); assert(!CERTS.greenSteel(a, { scope1: null, elec: { ok: false } }).ok); assert(!CERTS.greenSteel({ d_prod_qty: 5, d_prod_unit: 'pieces' }, inv(1, 1)).ok); ok('not enough data');
// readiness scoring
var packs = CERTS.all(a, inv(1, 1), { gs: g }, { BRSR_CORE: ['x', 'y'] }); assert.equal(packs.length, 6); packs.forEach(function (p) { assert(p.pct >= 0 && p.pct <= 100 && ['ready', 'partial', 'start'].indexOf(p.status) >= 0 && p.items.length); }); 
var empty = CERTS.iso50001({}, null); assert.equal(empty.status, 'start'); var items = empty.items.filter(function (x) { return x.st === 'yours'; }); assert(items.length >= 4, 'management-system items are the company\'s own'); ok('readiness');
console.log('\nALL', n, 'CERT TESTS PASSED');

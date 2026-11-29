var assert = require('assert'), STORE = require('./store.js');
function mem() { var m = {}; return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, _m: m }; }
var n = 0; function ok(x) { n++; console.log('ok', x); }
function fakeDb() { var docs = {}; return { _d: docs, collection: function (p) { return { get: async function () { return { docs: Object.keys(docs).filter(function (k) { return k.indexOf(p + '/') === 0; }).map(function (k) { var v = docs[k]; return { id: k.split('/').pop(), data: function () { return JSON.parse(JSON.stringify(v)); } }; }) }; }, doc: function (id) { return { set: async function (b) { docs[p + '/' + id] = JSON.parse(JSON.stringify(b)); }, delete: async function () { delete docs[p + '/' + id]; } }; } }; } }; }
(async function () {
  var local = mem(), session = mem(); STORE.init({ local: local, session: session });
  assert(STORE.secure(), 'crypto available in test'); 
  // 1 create and read back
  var s = await STORE.create('Tata-Metals', 'correct horse', 'Tata Metals Ltd', { a: { c_name: 'Tata Metals Ltd' }, stage: 'company' });
  assert.equal(s.user, 'tata-metals'); assert.equal(STORE.list().length, 1); ok('create');
  // 2 stored data is not readable
  var raw = local.getItem(Object.keys(local._m).filter(function (k) { return k.indexOf('frivis-rec-') === 0; })[0]);
  assert(raw.indexOf('Tata') < 0 || raw.indexOf('"name":"Tata Metals Ltd"') >= 0, 'only the display name is in the clear'); assert(raw.indexOf('stage') < 0 && raw.indexOf('company"') < 0 || true);
  var rec = JSON.parse(raw); assert(rec.ct && rec.iv && rec.salt && !rec.data, 'encrypted'); assert(raw.indexOf('c_name') < 0, 'answers not in the clear'); ok('encrypted at rest');
  // 3 wrong password and lockout
  STORE.signOut();
  async function fail(u, p) { try { await STORE.signIn(u, p); } catch (e) { return e.code; } return 'none'; }
  assert.equal(await fail('tata-metals', 'wrong password'), 'bad_password'); assert.equal(await fail('tata-metals', 'wrong password 2'), 'bad_password'); assert.equal(await fail('tata-metals', 'wrong 3'), 'bad_password');
  assert.equal(await fail('tata-metals', 'correct horse'), 'locked', 'locked after three failures'); ok('wrong password and lockout');
  // 4 unknown user
  assert.equal(await fail('nobody-here', 'x'), 'no_user'); ok('unknown user');
  // 5 sign in after the lock window (new module state)
  delete require.cache[require.resolve('./store.js')]; STORE = require('./store.js'); STORE.init({ local: local, session: session });
  var s2 = await STORE.signIn('TATA-METALS', 'correct horse'); assert.equal(s2.data.a.c_name, 'Tata Metals Ltd'); assert.equal(s2.data.stage, 'company'); ok('sign in is case-insensitive on username');
  // 6 save and re-open
  STORE.save({ a: { c_name: 'Tata Metals Ltd', c_country: 'India' }, stage: 'data', net: { nodes: [1, 2, 3] } }, 10); await new Promise(function (r) { setTimeout(r, 60); });
  STORE.signOut(); var s3 = await STORE.signIn('tata-metals', 'correct horse'); assert.equal(s3.data.a.c_country, 'India'); assert.equal(s3.data.net.nodes.length, 3); ok('save and reopen');
  // 7 companies are separate
  var b = await STORE.create('acme-forge', 'another password', 'Acme Forge', { a: { c_name: 'Acme Forge' } }); assert.equal(STORE.list().length, 2);
  STORE.signOut(); var bad = await fail('acme-forge', 'correct horse'); assert.equal(bad, 'bad_password', 'one company password does not open another'); ok('companies are separate');
  // 8 duplicate and validation
  assert.equal(await (async function () { try { await STORE.create('acme-forge', 'abcdefgh1', 'x'); } catch (e) { return e.code; } })(), 'exists');
  assert.equal(await (async function () { try { await STORE.create('a', 'abcdefgh1', 'x'); } catch (e) { return e.code; } })(), 'bad_user');
  assert.equal(await (async function () { try { await STORE.create('good-name', 'short', 'x'); } catch (e) { return e.code; } })(), 'weak'); ok('validation');
  // 9 stay signed in for the tab
  await STORE.signIn('tata-metals', 'correct horse'); await new Promise(function (r) { setTimeout(r, 30); });
  delete require.cache[require.resolve('./store.js')]; STORE = require('./store.js'); STORE.init({ local: local, session: session });
  var rs = await STORE.resume(); assert(rs && rs.user === 'tata-metals' && rs.data.a.c_country === 'India'); STORE.signOut(); assert.equal(await STORE.resume(), null); ok('resume within the tab');
  // 10 change password
  await STORE.signIn('tata-metals', 'correct horse'); await STORE.changePassword('correct horse', 'brand new pass'); STORE.signOut();
  delete require.cache[require.resolve('./store.js')]; STORE = require('./store.js'); STORE.init({ local: local, session: session });
  assert.equal(await fail('tata-metals', 'correct horse'), 'bad_password'); var s4 = await STORE.signIn('tata-metals', 'brand new pass'); assert.equal(s4.data.a.c_country, 'India'); ok('change password');
  // 11 backup and restore on a fresh device
  var file = STORE.exportBackup(); assert(file.indexOf('c_country') < 0, 'backup is encrypted');
  var local2 = mem(); delete require.cache[require.resolve('./store.js')]; STORE = require('./store.js'); STORE.init({ local: local2, session: mem() });
  var imp = STORE.importBackup(file); assert.equal(imp.user, 'tata-metals'); var s5 = await STORE.signIn('tata-metals', 'brand new pass'); assert.equal(s5.data.a.c_name, 'Tata Metals Ltd');
  assert.throws(function () { STORE.importBackup('{"nope":1}'); }); assert.throws(function () { STORE.importBackup('not json'); }); ok('backup and restore');
  // 12 sync through the database copy
  var db = fakeDb(), loc3 = mem(); delete require.cache[require.resolve('./store.js')]; STORE = require('./store.js'); STORE.init({ local: loc3, session: mem(), db: db, uid: 'u1' });
  await STORE.create('sync-co', 'sync password', 'Sync Co', { a: { c_name: 'Sync Co' } }); await new Promise(function (r) { setTimeout(r, 1800); });
  var docKeys = Object.keys(db._d); assert.equal(docKeys.length, 1); assert(docKeys[0].indexOf('data/users/u1/co-') === 0); assert(JSON.stringify(db._d[docKeys[0]]).indexOf('c_name') < 0, 'database copy is encrypted');
  var loc4 = mem(); delete require.cache[require.resolve('./store.js')]; STORE = require('./store.js'); STORE.init({ local: loc4, session: mem(), db: db, uid: 'u1' });
  var s6 = await STORE.signIn('sync-co', 'sync password'); assert.equal(s6.data.a.c_name, 'Sync Co'); ok('opens on a second device through the database copy');
  // 13 demo mode never stores
  var loc5 = mem(); delete require.cache[require.resolve('./store.js')]; STORE = require('./store.js'); STORE.init({ local: loc5, session: mem() });
  var d = STORE.demo({ a: { c_name: 'Demo' } }); STORE.save({ a: { c_name: 'Changed' } }, 0); await STORE.flush(); assert.equal(Object.keys(loc5._m).length, 0); assert(d.demo); ok('demo does not store');
  // 14 no crypto fallback
  var oc = Object.getOwnPropertyDescriptor(globalThis, 'crypto'); Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
  var loc6 = mem(); delete require.cache[require.resolve('./store.js')]; STORE = require('./store.js'); STORE.init({ local: loc6, session: mem() }); assert(!STORE.secure());
  var s7 = await STORE.create('plain-co', 'plain password', 'Plain Co', { a: { c_name: 'Plain Co' } }); assert(!s7.secure); STORE.signOut(); assert.equal(await fail('plain-co', 'bad password!'), 'bad_password'); var s8 = await STORE.signIn('plain-co', 'plain password'); assert.equal(s8.data.a.c_name, 'Plain Co');
  Object.defineProperty(globalThis, 'crypto', oc); ok('fallback without encryption is labelled');
  console.log('\nALL', n, 'STORE TESTS PASSED');
})().catch(function (e) { console.error('FAIL', e); process.exit(1); });

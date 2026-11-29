/* FriVis company accounts.
   One login per company. The company's data is encrypted in the browser (password-derived key, AES-GCM) before it is stored, so what sits in storage is unreadable without the password.
   A copy is also kept in the viewer's own private space on the page's database when that is available, so the same company opens on another device.
   What this is: separation between companies and protection of stored data. What it is not: a multi-tenant server. There is no server-side password check, and a forgotten password cannot be reset (the data cannot be opened without it).
   Backup and restore move the encrypted record as a file. */
var STORE = (function () {
  'use strict';
  var ITER = 210000, VERSION = 2, LOCK_MS = 4000;
  var cfg = { local: null, session: null, db: null, uid: null, onRemote: null };
  var cur = null;            // { id, key, rec, demo, plain, pass }
  var fails = {}, timers = {}, syncing = {}, dirty = {};
  var enc = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null, dec = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
  function subtle() { try { return (typeof crypto !== 'undefined' && crypto.subtle) ? crypto.subtle : null; } catch (e) { return null; } }
  function secure() { return !!subtle(); }
  function rnd(n) { var a = new Uint8Array(n); if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a); else for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); return a; }
  function b64(buf) { var a = new Uint8Array(buf), s = '', i; for (i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); }
  function unb64(t) { var s = atob(t), a = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function cyrb(str) { var h1 = 0xdeadbeef, h2 = 0x41c6ce57, i, ch; for (i = 0; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16); }
  function normUser(u) { return String(u == null ? '' : u).trim().toLowerCase(); }
  function userOk(u) { return /^[a-z0-9][a-z0-9._@+-]{2,39}$/.test(u); }
  async function idFor(u) { var s = subtle(); if (s) { var d = await s.digest('SHA-256', enc.encode('frivis|' + u)); return 'co-' + hex(d).slice(0, 24); } return 'co-' + cyrb('frivis|' + u); }
  async function derive(pass, salt, iter) {
    var s = subtle(), base = await s.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return s.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }
  async function seal(key, obj) { var s = subtle(), iv = rnd(12), ct = await s.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(JSON.stringify(obj))); return { iv: b64(iv), ct: b64(ct) }; }
  async function open(key, iv, ct) { var s = subtle(), pt = await s.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct)); return JSON.parse(dec.decode(pt)); }
  function err(code, message) { var e = new Error(message); e.code = code; return e; }

  /* ---------- plain storage helpers ---------- */
  function lget(k) { try { return cfg.local ? cfg.local.getItem(k) : null; } catch (e) { return null; } }
  function lset(k, v) { try { if (cfg.local) { cfg.local.setItem(k, v); return true; } } catch (e) { } return false; }
  function ldel(k) { try { if (cfg.local) cfg.local.removeItem(k); } catch (e) { } }
  var IDX = 'frivis-accts-v2';
  function readIdx() { try { var l = JSON.parse(lget(IDX) || '[]'); return Array.isArray(l) ? l.filter(function (x) { return x && typeof x.id === 'string'; }) : []; } catch (e) { return []; } }
  function writeIdx(l) { lset(IDX, JSON.stringify(l)); }
  function recKey(id) { return 'frivis-rec-' + id; }
  function readRec(id) { try { var r = JSON.parse(lget(recKey(id)) || 'null'); return r && r.id === id ? r : null; } catch (e) { return null; } }
  function putRec(rec) {
    if (!lset(recKey(rec.id), JSON.stringify(rec))) return false;
    var l = readIdx().filter(function (x) { return x.id !== rec.id; }); l.push({ id: rec.id, user: rec.user, name: rec.name, created: rec.created, updated: rec.updated, plain: !!rec.plain }); writeIdx(l); return true;
  }

  function init(o) { cfg.local = o.local || null; cfg.session = o.session || null; cfg.db = o.db || null; cfg.uid = o.uid || null; cfg.onRemote = o.onRemote || null; }
  function attachDb(db, uid) { cfg.db = db || null; cfg.uid = uid || null; }
  function list() { return readIdx().map(function (x) { return { id: x.id, user: x.user, name: x.name, created: x.created, updated: x.updated, plain: !!x.plain }; }).sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }); }

  /* ---------- sign-up, sign-in ---------- */
  async function create(user, pass, name, data) {
    var u = normUser(user);
    if (!userOk(u)) throw err('bad_user', 'The username needs 3 to 40 characters: letters, digits, and . _ @ + -');
    if (typeof pass !== 'string' || pass.length < 8) throw err('weak', 'The password needs at least 8 characters.');
    var id = await idFor(u);
    if (readRec(id)) throw err('exists', 'That username is already used on this device. Sign in instead.');
    var now = Date.now(), rec = { v: VERSION, id: id, user: u, name: String(name || '').slice(0, 120), created: now, updated: now }, key = null;
    var payload = Object.assign({}, data || {});
    if (secure()) {
      var salt = rnd(16); rec.salt = b64(salt); rec.iter = ITER; key = await derive(pass, salt, ITER);
      var sl = await seal(key, payload); rec.iv = sl.iv; rec.ct = sl.ct;
    } else { var s2 = b64(rnd(16)); rec.plain = true; rec.salt = s2; rec.pw = cyrb(pass + '|' + s2); rec.data = payload; }
    if (!putRec(rec)) throw err('storage', 'This browser would not save the company. Storage may be switched off or full.');
    cur = { id: id, key: key, rec: rec, plain: !!rec.plain, pass: rec.plain ? pass : null, data: payload };
    remember();
    queueSync(id);
    return { id: id, user: u, name: rec.name, data: payload, secure: !rec.plain };
  }
  async function signIn(user, pass) {
    var u = normUser(user), id = await idFor(u), now = Date.now(), f = fails[id] || { n: 0, until: 0 };
    if (f.until > now) throw err('locked', 'Too many wrong passwords. Wait a few seconds and try again.');
    var rec = readRec(id);
    if (!rec && cfg.db && cfg.uid) { await pull(); rec = readRec(id); }
    if (!rec) throw err('no_user', 'No company with that username was found on this device or in your synced companies.');
    var data, key = null;
    if (rec.plain) {
      if (rec.pw !== cyrb(String(pass) + '|' + rec.salt)) return bad(id, f);
      data = rec.data || {};
    } else {
      if (!secure()) throw err('no_crypto', 'This browser cannot decrypt the saved company here.');
      try { key = await derive(String(pass), unb64(rec.salt), rec.iter || ITER); data = await open(key, rec.iv, rec.ct); } catch (e) { return bad(id, f); }
    }
    fails[id] = { n: 0, until: 0 };
    cur = { id: id, key: key, rec: rec, plain: !!rec.plain, pass: rec.plain ? String(pass) : null, data: data };
    remember();
    return { id: id, user: rec.user, name: rec.name, data: data, secure: !rec.plain };
  }
  function bad(id, f) { f.n++; if (f.n >= 3) { f.until = Date.now() + LOCK_MS * Math.min(f.n - 2, 6); } fails[id] = f; throw err('bad_password', 'That password does not open this company.'); }
  async function remember() {
    if (!cfg.session || !cur || cur.demo) return;
    try { if (cur.key && subtle()) cfg.session.setItem('frivis-sess-v2', JSON.stringify({ id: cur.id, jwk: await subtle().exportKey('jwk', cur.key) })); else if (cur.plain) cfg.session.setItem('frivis-sess-v2', JSON.stringify({ id: cur.id, pw: cur.pass })); } catch (e) { }
  }
  async function resume() {
    try {
      var s = cfg.session && JSON.parse(cfg.session.getItem('frivis-sess-v2') || 'null'); if (!s || !s.id) return null;
      var rec = readRec(s.id); if (!rec) return null;
      if (rec.plain) { if (rec.pw !== cyrb(String(s.pw) + '|' + rec.salt)) return null; cur = { id: rec.id, key: null, rec: rec, plain: true, pass: s.pw, data: rec.data || {} }; return { id: rec.id, user: rec.user, name: rec.name, data: rec.data || {}, secure: false }; }
      if (!s.jwk || !secure()) return null;
      var key = await subtle().importKey('jwk', s.jwk, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']), data = await open(key, rec.iv, rec.ct);
      cur = { id: rec.id, key: key, rec: rec, plain: false, pass: null, data: data }; return { id: rec.id, user: rec.user, name: rec.name, data: data, secure: true };
    } catch (e) { try { cfg.session && cfg.session.removeItem('frivis-sess-v2'); } catch (e2) { } return null; }
  }
  function signOut() { if (cur && timers[cur.id]) { /* pending save is flushed by the caller first */ } cur = null; try { cfg.session && cfg.session.removeItem('frivis-sess-v2'); } catch (e) { } }
  function demo(data) { cur = { id: 'demo', demo: true, key: null, rec: null, data: data || {} }; return { id: 'demo', user: 'demo', name: (data && data.a && data.a.c_name) || 'Demo company', data: cur.data, secure: false, demo: true }; }
  function current() { return cur ? { id: cur.id, user: cur.rec ? cur.rec.user : 'demo', name: cur.rec ? cur.rec.name : 'Demo company', demo: !!cur.demo, secure: !cur.plain } : null; }

  /* ---------- saving ---------- */
  async function writeNow(data) {
    if (!cur || cur.demo) return { ok: true, demo: true };
    var rec = Object.assign({}, cur.rec), now = Date.now();
    if (data && data.a && data.a.c_name && String(data.a.c_name).trim()) rec.name = String(data.a.c_name).trim().slice(0, 120);
    rec.updated = now;
    if (cur.plain) rec.data = data; else { var sl = await seal(cur.key, data); rec.iv = sl.iv; rec.ct = sl.ct; }
    if (!putRec(rec)) return { ok: false, why: 'storage' };
    cur.rec = rec; cur.data = data; queueSync(rec.id);
    return { ok: true, updated: now };
  }
  var pending = null, saveTimer = null;
  function save(data, delay) {
    if (!cur || cur.demo) return;
    pending = data; if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; var d = pending; pending = null; if (d) writeNow(d).catch(function () { }); }, delay == null ? 400 : delay);
  }
  async function flush() { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; } var d = pending; pending = null; if (d) return writeNow(d); return { ok: true }; }

  /* ---------- the database copy ---------- */
  function col() { return cfg.db && cfg.uid ? cfg.db.collection('data/users/' + cfg.uid) : null; }
  function queueSync(id) {
    if (!col()) return; dirty[id] = true; if (syncing[id]) return;
    if (timers[id]) clearTimeout(timers[id]);
    timers[id] = setTimeout(async function () {
      timers[id] = null; syncing[id] = true;
      try { while (dirty[id]) { dirty[id] = false; var rec = readRec(id); if (!rec || !col()) break; var body = JSON.stringify(rec); if (body.length > 250000) { dbStatus = 'too_big'; break; } await col().doc(id).set(JSON.parse(body)); dbStatus = 'ok'; } } catch (e) { dbStatus = e && e.code ? e.code : 'error'; }
      syncing[id] = false;
    }, 1500);
  }
  var dbStatus = 'off';
  async function pull() {
    var c = col(); if (!c) return { n: 0 };
    var n = 0;
    try {
      var snap = await c.get();
      snap.docs.forEach(function (d) {
        var r = d.data(); if (!r || r.v !== VERSION || typeof r.id !== 'string' || r.id.indexOf('co-') !== 0 || r.id !== d.id || typeof r.user !== 'string') return;
        var mine = readRec(r.id); if (mine && (mine.updated || 0) >= (r.updated || 0)) return;
        if (!r.plain && !(r.salt && r.iv && r.ct)) return;
        putRec(JSON.parse(JSON.stringify(r))); n++;
      });
      dbStatus = 'ok';
    } catch (e) { dbStatus = e && e.code ? e.code : 'error'; }
    if (n && cfg.onRemote) cfg.onRemote(n);
    return { n: n };
  }

  /* ---------- password, backup, delete ---------- */
  async function changePassword(oldPass, newPass) {
    if (!cur || cur.demo) throw err('no_session', 'Sign in first.');
    if (typeof newPass !== 'string' || newPass.length < 8) throw err('weak', 'The new password needs at least 8 characters.');
    if (cur.plain) { if (cur.pass !== oldPass) throw err('bad_password', 'That is not the current password.'); cur.pass = newPass; var r0 = Object.assign({}, cur.rec); r0.pw = cyrb(newPass + '|' + r0.salt); r0.updated = Date.now(); putRec(r0); cur.rec = r0; queueSync(r0.id); return true; }
    try { var k0 = await derive(String(oldPass), unb64(cur.rec.salt), cur.rec.iter || ITER); await open(k0, cur.rec.iv, cur.rec.ct); } catch (e) { throw err('bad_password', 'That is not the current password.'); }
    await flush();
    var salt = rnd(16), key = await derive(newPass, salt, ITER), sl = await seal(key, cur.data || {}), rec = Object.assign({}, cur.rec, { salt: b64(salt), iter: ITER, iv: sl.iv, ct: sl.ct, updated: Date.now() });
    if (!putRec(rec)) throw err('storage', 'This browser would not save the new password.');
    cur.key = key; cur.rec = rec; remember(); queueSync(rec.id); return true;
  }
  function exportBackup(id) { var rec = readRec(id || (cur && cur.id)); if (!rec) return null; return JSON.stringify({ frivis: 'company-backup', v: VERSION, record: rec }); }
  function importBackup(text) {
    var o; try { o = JSON.parse(text); } catch (e) { throw err('bad_file', 'That file is not a FriVis backup.'); }
    var r = o && o.frivis === 'company-backup' && o.record;
    if (!r || r.v !== VERSION || typeof r.id !== 'string' || r.id.indexOf('co-') !== 0 || typeof r.user !== 'string' || !userOk(r.user)) throw err('bad_file', 'That file is not a FriVis backup.');
    if (!r.plain && !(typeof r.salt === 'string' && typeof r.iv === 'string' && typeof r.ct === 'string')) throw err('bad_file', 'That backup is incomplete.');
    var mine = readRec(r.id); if (mine && (mine.updated || 0) > (r.updated || 0)) throw err('older', 'This device already has a newer copy of that company.');
    var clean = { v: VERSION, id: r.id, user: r.user, name: String(r.name || '').slice(0, 120), created: r.created || Date.now(), updated: r.updated || Date.now() };
    if (r.plain) { clean.plain = true; clean.salt = String(r.salt); clean.pw = String(r.pw); clean.data = r.data && typeof r.data === 'object' ? r.data : {}; } else { clean.salt = r.salt; clean.iter = Math.min(Math.max(parseInt(r.iter, 10) || ITER, 10000), 2000000); clean.iv = r.iv; clean.ct = r.ct; }
    if (!putRec(clean)) throw err('storage', 'This browser would not save the company.');
    queueSync(clean.id); return { id: clean.id, user: clean.user, name: clean.name };
  }
  async function remove(id) {
    ldel(recKey(id)); writeIdx(readIdx().filter(function (x) { return x.id !== id; }));
    if (cur && cur.id === id) signOut();
    var c = col(); if (c) { try { await c.doc(id).delete(); } catch (e) { } }
  }
  function status() { return { secure: secure(), db: dbStatus, hasDb: !!col() }; }
  return { init: init, attachDb: attachDb, list: list, create: create, signIn: signIn, signOut: signOut, resume: resume, demo: demo, current: current, save: save, flush: flush, writeNow: writeNow, pull: pull, changePassword: changePassword, exportBackup: exportBackup, importBackup: importBackup, remove: remove, status: status, normUser: normUser, userOk: userOk, secure: secure };
})();
if (typeof module !== 'undefined') module.exports = STORE;

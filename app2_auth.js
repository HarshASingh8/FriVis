
/* =====================================================================
   FriVis app: landing, sign-in, account menu
   ===================================================================== */
function saveFile(name, data, mime, okMsg) {
  var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
  function fallback() {
    try { var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 1500); toast(okMsg || 'Downloaded ' + name); }
    catch (e) { toast('This view cannot save files. Open the page in a browser to download.'); }
  }
  if (state.dl) state.dl.save({ filename: name, data: blob }).then(function () { toast(okMsg || 'Saved ' + name); }, function (err) { if (err && err.code === 'declined') toast('The download was cancelled.'); else if (err && err.code === 'host_unavailable') fallback(); else toast(dlError(err)); });
  else fallback();
}

function landingHtml() {
  var cos = STORE.list();
  var tiles = [
    ['lock', 'One login per company', 'Your data is encrypted with your password and kept apart from every other company on this device.'],
    ['plant', 'Any plant, any process', 'Draw your own utility network: transformers, compressors, chillers, furnaces and the steps of your process.'],
    ['camera', 'Bills read for you', 'Paste or photograph a bill. FriVis shows what it found, line by line, and you confirm it.'],
    ['shield', 'Reports and certificates', 'GHG inventory, energy audit, CBAM, CCTS, BRSR and green steel, prepared from the same data.']
  ];
  return '<main class="lp"><div class="lpnav"><button type="button" class="link" data-act="library">Reference library</button><button type="button" class="btn ghost sm" data-act="to-auth" data-v="signin">Sign in</button></div>'
    + '<h1 id="wordmark">FriVis</h1><p class="tag">Every sustainability report and certificate your plant needs, from one set of data.</p>'
    + (state.auth.info ? '<div class="okm" role="status" style="margin-top:14px">' + esc(state.auth.info) + '</div>' : '')
    + '<div class="cta"><button type="button" class="btn big" data-act="to-auth" data-v="create">Create your company account</button><button type="button" class="btn big ghost" data-act="to-auth" data-v="signin">Sign in</button></div>'
    + '<div><button type="button" class="link" data-act="demo">Or look around a sample steel plant first</button></div>'
    + (cos.length ? '<div class="cochips" style="margin-top:18px;justify-content:center" aria-label="Companies on this device">' + cos.slice(0, 5).map(function (c) { return '<button type="button" data-act="pick-co" data-v="' + esc(c.user) + '">' + esc(shortName(c.name || c.user)) + '</button>'; }).join('') + '</div>' : '')
    + '<div class="lpg">' + tiles.map(function (t) { return '<div class="tile"><div class="ti">' + ic(t[0]) + '</div><div class="t1" style="font-weight:600">' + esc(t[1]) + '</div><div class="ts">' + esc(t[2]) + '</div></div>'; }).join('') + '</div>'
    + '<div class="lpf">Reports are generated drafts. FriVis prepares data, self-assessments and checklists; it does not certify, verify or file anything for you.</div></main>';
}

function authHtml() {
  var A = state.auth, create = A.mode === 'create', cos = STORE.list(), sec = STORE.secure();
  var h = '<div class="authwrap"><form class="auth" data-form="auth" novalidate aria-labelledby="auth-h">'
    + '<button type="button" class="brand" data-act="to-landing" aria-label="FriVis home"><i></i>FriVis</button>'
    + '<h2 id="auth-h">' + (create ? 'Create your company account' : 'Sign in to your company') + '</h2>'
    + '<div class="sgm" role="group" aria-label="Sign in or create" style="align-self:flex-start"><button type="button" class="sgb' + (!create ? ' on' : '') + '" aria-pressed="' + !create + '" data-act="auth-mode" data-v="signin">Sign in</button><button type="button" class="sgb' + (create ? ' on' : '') + '" aria-pressed="' + create + '" data-act="auth-mode" data-v="create">New company</button></div>';
  if (A.err) h += '<div class="err" role="alert">' + esc(A.err) + '</div>';
  if (A.info) h += '<div class="okm" role="status">' + esc(A.info) + '</div>';
  if (create) h += '<div class="field"><label for="au-name">Company name</label><input id="au-name" type="text" autocomplete="organization" value="' + esc(A.name) + '" placeholder="For example, Shree Steel Rolling Mills Pvt Ltd" required></div>';
  h += '<div class="field"><label for="au-user">Username' + (create ? ' (this company only)' : '') + '</label><input id="au-user" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" value="' + esc(A.user) + '" placeholder="3 to 40 characters, no spaces" required></div>'
    + '<div class="field"><label for="au-pass">Password' + (create ? ' (at least 8 characters)' : '') + '</label><input id="au-pass" type="password" autocomplete="' + (create ? 'new-password' : 'current-password') + '" required></div>';
  if (create) h += '<div class="field"><label for="au-pass2">Repeat the password</label><input id="au-pass2" type="password" autocomplete="new-password" required></div>';
  h += '<button type="submit" class="btn big"' + (A.busy ? ' disabled' : '') + '>' + (A.busy ? 'One moment...' : create ? 'Create company and start' : 'Sign in') + '</button>';
  if (!create && cos.length) h += '<div><div class="tiny muted" style="margin-bottom:6px">Companies on this device</div><div class="cochips">' + cos.map(function (c) { return '<button type="button" data-act="pick-co" data-v="' + esc(c.user) + '">' + esc(shortName(c.name || c.user)) + '</button>'; }).join('') + '</div></div>';
  h += '<p class="tiny muted">' + (sec ? 'Your company data is encrypted in this browser with a key made from your password. Nobody, including FriVis, can open it without the password, and a forgotten password cannot be reset. Download a backup from the account menu.' : 'This browser cannot encrypt. Your data will be stored on this device without strong protection, and the password only separates companies. Use a current browser for encryption.') + '</p>'
    + '<div class="row" style="justify-content:space-between"><label class="link tiny" style="cursor:pointer">Restore a backup file<input type="file" class="sr" accept=".json,application/json" data-restore></label><button type="button" class="link tiny" data-act="demo">Try the sample plant</button></div>'
    + '</form></div>';
  return h;
}

async function doAuth(form) {
  var A = state.auth, create = A.mode === 'create';
  var name = (form.querySelector('#au-name') || {}).value || '', user = form.querySelector('#au-user').value, pass = form.querySelector('#au-pass').value, pass2 = (form.querySelector('#au-pass2') || {}).value;
  A.user = user; A.name = name; A.err = ''; A.info = '';
  if (create && !name.trim()) { A.err = 'Enter the company name.'; render(); return; }
  if (!user.trim()) { A.err = 'Enter the username.'; render(); return; }
  if (!pass) { A.err = 'Enter the password.'; render(); return; }
  if (create && pass !== pass2) { A.err = 'The two passwords are not the same.'; render(); return; }
  A.busy = true; render();
  try {
    var info = create ? await STORE.create(user, pass, name.trim(), { a: { c_name: name.trim() }, stage: 'about' }) : await STORE.signIn(user, pass);
    A.busy = false; A.pass = ''; A.name = ''; A.user = '';
    openSession(info);
    if (create) toast('Company created. Start with the questions below.');
  } catch (e) { A.busy = false; A.err = e && e.message ? e.message : 'That did not work. Try again.'; render(); var f = document.getElementById(e && e.code === 'bad_user' ? 'au-user' : 'au-pass'); if (f) f.focus(); }
}
function startDemo() {
  var d = DEMO.make(NET);
  var info = STORE.demo({ a: d.a, net: d.net, bills: d.bills, stage: d.stage });
  openSession(info);
}
function doRestore(file) {
  if (!file) return;
  var r = new FileReader();
  r.onload = function () {
    try { var res = STORE.importBackup(String(r.result)); state.auth.mode = 'signin'; state.auth.user = res.user; state.auth.err = ''; state.auth.info = 'Restored ' + shortName(res.name || res.user) + '. Sign in with its username and password.'; state.view = 'auth'; render(); }
    catch (e) { state.auth.err = e && e.message ? e.message : 'That file could not be restored.'; state.view = 'auth'; render(); }
  };
  r.onerror = function () { state.auth.err = 'That file could not be read.'; render(); };
  r.readAsText(file);
}
function doBackup() {
  var t = STORE.exportBackup(state.user && state.user.id);
  if (!t) { toast('Nothing to back up yet.'); return; }
  saveFile('frivis-backup-' + slug(state.user.user) + '.json', t, 'application/json', 'Backup saved. It is encrypted: you need the password to open it.');
}
async function doChangePw(form) {
  var o = form.querySelector('#pw-old').value, n = form.querySelector('#pw-new').value, n2 = form.querySelector('#pw-new2').value;
  if (n !== n2) { state.pwMsg = 'The new passwords are not the same.'; render(); return; }
  try { await STORE.changePassword(o, n); state.pwForm = false; state.pwMsg = ''; state.menu = false; render(); toast('Password changed.'); }
  catch (e) { state.pwMsg = e && e.message ? e.message : 'The password was not changed.'; render(); }
}
function setTheme(t) {
  state.theme = t;
  try { if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); } catch (e) { }
  try { localStorage.setItem('frivis-theme', t || ''); } catch (e) { }
  render();
}

function accountMenuHtml() {
  var u = state.user, h = '<div class="acct"><button type="button" class="avatar" aria-haspopup="true" aria-expanded="' + state.menu + '" aria-label="Account menu" data-act="menu">' + esc(initials(state.a.c_name || u.name)) + '</button>';
  if (!state.menu) return h + '</div>';
  h += '<div class="menu" role="menu"><div class="who"><strong style="color:var(--ink);display:block">' + esc(shortName(state.a.c_name || u.name)) + '</strong>' + (u.demo ? 'Sample data' : 'Signed in as ' + esc(u.user)) + '<div id="syncnote" class="sync">' + esc(syncText()) + '</div></div><hr>';
  h += '<div class="who" style="padding-bottom:2px">Appearance</div><div class="sgm" style="margin:0 6px 6px"><button type="button" class="sgb' + (!state.theme ? ' on' : '') + '" data-act="theme" data-v="" style="width:auto">' + ic('gauge') + ' Auto</button><button type="button" class="sgb' + (state.theme === 'light' ? ' on' : '') + '" data-act="theme" data-v="light" style="width:auto">' + ic('sun') + ' Light</button><button type="button" class="sgb' + (state.theme === 'dark' ? ' on' : '') + '" data-act="theme" data-v="dark" style="width:auto">' + ic('moon') + ' Dark</button></div><hr>';
  h += '<button type="button" role="menuitem" data-act="library">Reference library</button>';
  if (!u.demo) {
    h += '<button type="button" role="menuitem" data-act="backup">Download an encrypted backup</button><button type="button" role="menuitem" data-act="pw-form">Change password</button>';
    if (state.pwForm) h += '<form data-form="pw" style="padding:6px 8px;display:flex;flex-direction:column;gap:8px"><div class="field"><label for="pw-old">Current password</label><input id="pw-old" type="password" autocomplete="current-password"></div><div class="field"><label for="pw-new">New password (8 or more characters)</label><input id="pw-new" type="password" autocomplete="new-password"></div><div class="field"><label for="pw-new2">Repeat the new password</label><input id="pw-new2" type="password" autocomplete="new-password"></div>' + (state.pwMsg ? '<div class="err" role="alert">' + esc(state.pwMsg) + '</div>' : '') + '<button type="submit" class="btn sm">Change password</button></form>';
    h += '<hr><button type="button" role="menuitem" data-act="signout">Sign out</button>';
  } else {
    h += '<button type="button" role="menuitem" data-act="to-auth" data-v="create">Create your own company account</button><hr><button type="button" role="menuitem" data-act="signout">Leave the sample</button>';
  }
  return h + '</div></div>';
}

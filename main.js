const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const SELFTEST = process.argv.includes('--selftest');
const OUT_DIR = process.env.HMFLY_SELFTEST_OUT || path.join(app.getPath('userData'), 'selftest');
const OWNER = 'mohamedmemyatallah2006-cpu', REPO = 'memy-apps', FILE = 'licenses-fly.json';
let win = null;

const cfgPath = () => path.join(app.getPath('userData'), 'admin-config.json');
function readCfg() { try { return JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch (e) { return { pass: '0000', token: '' }; } }
function writeCfg(c) { try { fs.mkdirSync(path.dirname(cfgPath()), { recursive: true }); fs.writeFileSync(cfgPath(), JSON.stringify(c, null, 1), 'utf8'); return true; } catch (e) { return false; } }

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 780, minWidth: 1000, minHeight: 660, title: 'HM Fly Admin',
    backgroundColor: '#f8f2e2', icon: path.join(__dirname, 'build', 'icon.ico'),
    autoHideMenuBar: true, show: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  Menu.setApplicationMenu(null);
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.once('ready-to-show', () => { win.maximize(); win.show(); win.focus(); win.webContents.focus(); });
  win.on('focus', () => { try { win.webContents.focus(); } catch (e) {} });
  win.webContents.on('did-finish-load', () => { try { win.focus(); win.webContents.focus(); } catch (e) {} });
}

app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.whenReady().then(() => {
  ipcMain.handle('cfg:get', () => { const c = readCfg(); return { pass: c.pass || '0000', token: c.token || '' }; });
  ipcMain.handle('cfg:set', (_e, c) => writeCfg(Object.assign(readCfg(), c)));
  ipcMain.on('app:quit', () => app.quit());

  ipcMain.handle('gh:get', async (_e, p) => {
    const cfg = readCfg();
    if (!cfg.token) return { ok: false, error: 'مفيش GitHub Token محفوظ في البرنامج' };
    try {
      const r = await fetch('https://api.github.com/repos/' + OWNER + '/' + REPO + '/contents/' + p, { headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'User-Agent': 'HM-Fly-Admin' } });
      if (r.status === 404) return { ok: true, missing: true, sha: null };
      const j = await r.json();
      if (!r.ok) return { ok: false, error: 'GitHub: ' + (j.message || r.status) };
      return { ok: true, sha: j.sha, content: Buffer.from(j.content || '', 'base64').toString('utf8') };
    } catch (e) { return { ok: false, error: 'مش قادر يوصل للإنترنت: ' + e.message }; }
  });

  ipcMain.handle('gh:put', async (_e, { path: p, content, message }) => {
    const cfg = readCfg();
    if (!cfg.token) return { ok: false, error: 'مفيش GitHub Token محفوظ في البرنامج' };
    try {
      let sha = null;
      const g = await fetch('https://api.github.com/repos/' + OWNER + '/' + REPO + '/contents/' + p, { headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'User-Agent': 'HM-Fly-Admin' } });
      if (g.ok) { const gj = await g.json(); sha = gj.sha; }
      const body = { message: message || ('HM Fly licenses ' + new Date().toISOString()), content: Buffer.from(content, 'utf8').toString('base64') };
      if (sha) body.sha = sha;
      const r = await fetch('https://api.github.com/repos/' + OWNER + '/' + REPO + '/contents/' + p, { method: 'PUT', headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'HM-Fly-Admin' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok && r.status !== 201) return { ok: false, error: 'GitHub رفض الحفظ (' + r.status + '): ' + (j.message || '') };
      return { ok: true, sha: j.content && j.content.sha };
    } catch (e) { return { ok: false, error: 'مش قادر يوصل للإنترنت: ' + e.message }; }
  });

  createWindow();
  if (SELFTEST) win.webContents.once('did-finish-load', () => setTimeout(runSelftest, 1200));
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

const TEST = `
(async () => {
  await new Promise(r => setTimeout(r, 600));
  window.confirm = function () { return false; };
  window.alert = function () {};
  const out = { steps: [], errors: [], screens: {} };
  const ok = (n, c, x) => out.steps.push({ name: n, pass: !!c, extra: x === undefined ? '' : String(x) });
  try {
    // known-answer test: must match the code the shop program already accepts
    const known = await makeCode('صيدلية النور', '2027-12-31');
    ok('code matches shop app (known answer)', known === 'HMFLY-RM23-48JY-LFJ5', known);
    const other = await makeCode('صيدلية الشفاء', '2027-12-31');
    ok('different shop -> different code', other !== known, other);
    ok('code format', /^HMFLY-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(known), known);

    // password gate
    document.getElementById('pass').value = '9999';
    document.getElementById('loginBtn').click();
    ok('wrong password refused', document.getElementById('app').classList.contains('hide'));
    document.getElementById('pass').value = '0000';
    document.getElementById('loginBtn').click();
    await new Promise(r => setTimeout(r, 200));
    ok('correct password opens panel', !document.getElementById('app').classList.contains('hide'));

    // generate
    document.getElementById('shop').value = 'صيدلية الاختبار';
    document.getElementById('months').value = '12';
    document.getElementById('genBtn').click();
    await new Promise(r => setTimeout(r, 400));
    ok('code generated and listed', list.length === 1 && list[0].shop === 'صيدلية الاختبار', list.length && list[0].code);

    // renew / stop / delete
    const before = list[0].expires;
    document.querySelector('[data-renew="0"]').click();
    await new Promise(r => setTimeout(r, 400));
    ok('renew extends expiry', list[0].expires > before, before + ' -> ' + list[0].expires);
    document.querySelector('[data-toggle="0"]').click();
    ok('stop sets stopped', list[0].status === 'stopped');
    document.querySelector('[data-toggle="0"]').click();
    ok('start sets active', list[0].status === 'active');

    // offline save must NOT claim success
    const saveRes = await saveToSite();
    ok('offline/unauthorised save reports failure', saveRes && saveRes.ok === false, saveRes && saveRes.error);
    ok('page shows not-saved warning', (document.getElementById('syncMsg').innerText || '').length > 0, (document.getElementById('syncMsg').innerText || '').slice(0, 40));

    // screens
    for (const k of ['login', 'panel']) {
      const vis = k === 'panel' ? !document.getElementById('app').classList.contains('hide') : true;
      out.screens[k] = { visible: vis };
      ok('screen ' + k, vis);
    }
    // button sweep
    let clicked = 0, crashes = [];
    const btns = Array.from(document.querySelectorAll('button'));
    for (const b of btns) {
      if (b.id === 'saveBtn') continue;
      try { b.click(); clicked++; } catch (e) { crashes.push((b.textContent || '').slice(0, 14) + ':' + e.message); }
    }
    out.clicked = clicked; out.crashes = crashes;
    ok('button sweep no crashes', crashes.length === 0, 'clicked=' + clicked);
  } catch (e) { out.errors.push('FATAL ' + (e && e.message)); }
  out.pass = out.steps.filter(s => s.pass).length;
  out.fail = out.steps.filter(s => !s.pass).length;
  out.result = (out.fail === 0 && out.errors.length === 0) ? 'PASS' : 'FAIL';
  return JSON.stringify(out);
})()
`;

async function runSelftest() {
  const out = { started: new Date().toISOString(), version: app.getVersion() };
  try { out.test = JSON.parse(await win.webContents.executeJavaScript(TEST, true)); }
  catch (e) { out.test = { result: 'ERROR', errors: [String(e && e.message)] }; }
  try {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT_DIR, 'shot-admin.png'), img.toPNG());
    fs.writeFileSync(path.join(OUT_DIR, 'selftest-result.json'), JSON.stringify(out, null, 1), 'utf8');
  } catch (e) { out.error = String(e && e.message); }
  console.log('SELFTEST ' + JSON.stringify(out));
  app.exit(out.test && out.test.result === 'PASS' ? 0 : 1);
}

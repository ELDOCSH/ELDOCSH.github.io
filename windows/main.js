'use strict';
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, screen, session, desktopCapturer, powerSaveBlocker, powerMonitor, safeStorage, nativeImage } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os'), { execFile } = require('child_process');
const x = require('./extras'), net = require('./net');
const WIN = process.platform === 'win32', TEST = process.argv.includes('--selftest'), TASK = 'RemoteElBeit';
let win, viewer, tray, quitting = false, index = 0, sound = true, onlySound = false, target = null, input = () => {}, blocker = null;
app.setAppUserModelId('com.eldocsh.remotebeit');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,WebRtcHideLocalIpsWithMdns');
app.commandLine.appendSwitch('force-fieldtrials', 'WebRTC-ForceSendPlayoutDelay/min_ms:0,max_ms:0/');      // show each picture the moment it arrives
if (TEST) app.setPath('userData', path.join(os.tmpdir(), 'rb-test-' + Date.now()));
const live = global.live || { version: require('./package.json').version, fine() {}, notes: [], check: async () => false };      // from boot.js
app.on('second-instance', () => { win?.show(); win?.focus(); });

const logs = [];     // no keys or addresses go in here
function log(s) { logs.push(new Date().toISOString().slice(0, 19) + ' ' + String(s).slice(0, 300)); if (logs.length > 300) logs.shift(); try { fs.writeFileSync(path.join(app.getPath('userData'), 'log.txt'), logs.join('\r\n')); } catch {} if (TEST) console.log('log:', s); }

/* ---- settings, encrypted for this Windows user ---- */
const file = () => path.join(app.getPath('userData'), 'config.bin');
function load() {
  try { const raw = fs.readFileSync(file()); return JSON.parse(raw[0] === 1 ? safeStorage.decryptString(raw.subarray(1)) : raw.subarray(1).toString()); } catch (e) { if (e.code !== 'ENOENT') { log('settings could not be read: ' + e.message); try { fs.copyFileSync(file(), file() + '.lost'); } catch {} } return { devices: [] }; }
}
function save(cfg) {
  const s = JSON.stringify(cfg), ok = safeStorage.isEncryptionAvailable();
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(file() + '.tmp', Buffer.concat([Buffer.from([ok ? 1 : 0]), ok ? safeStorage.encryptString(s) : Buffer.from(s)]));
  fs.renameSync(file() + '.tmp', file());
}
const ps = script => new Promise(ok => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true }, (e, out) => ok(e ? null : out.trim())));
async function autostart(on) {
  if (!WIN || !app.isPackaged) return false;
  if (on === true) await ps(`$ErrorActionPreference='Stop';$u=[Security.Principal.WindowsIdentity]::GetCurrent().Name;
$a=New-ScheduledTaskAction -Execute '${process.execPath.replace(/'/g, "''")}' -Argument '--hidden';$t=New-ScheduledTaskTrigger -AtLogOn -User $u;
$s=New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew;
$p=New-ScheduledTaskPrincipal -UserId $u -LogonType Interactive -RunLevel Highest;Register-ScheduledTask -TaskName ${TASK} -Action $a -Trigger $t -Settings $s -Principal $p -Force|Out-Null`);
  if (on === false) await ps(`Unregister-ScheduledTask -TaskName ${TASK} -Confirm:$false`);
  return (await ps(`if(Get-ScheduledTask -TaskName ${TASK} -ErrorAction SilentlyContinue){'yes'}`)) === 'yes';
}
/* new versions arrive by themselves and start when nobody is connected */
let busy = false, waiting = false;
async function update(now) {
  if (!waiting) { waiting = await live.check(); if (waiting) log('update ' + live.latest + ' is ready'); }
  if (waiting && live.restart) { win.webContents.send('busy'); await new Promise(r => setTimeout(r, 500)); if (!busy && (!viewer || viewer.isDestroyed())) setTimeout(() => { input({ t: 'up' }); live.restart(...(win.isVisible() ? [] : ['--hidden'])); }, now ? 1500 : 0); }
  return waiting;
}
let gdi = null;
function reader(onframe) {
  const w = new (require('worker_threads').Worker)(path.join(__dirname, 'gdi.js').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), { workerData: { rect: rect(), koffi: require.resolve('koffi') } });
  let at = JSON.stringify(rect()); const t = setInterval(() => { const r = rect(); if (JSON.stringify(r) !== at) { at = JSON.stringify(r); w.postMessage(r); } }, 1000);
  w.on('message', f => f.note ? log(f.note) : onframe(f)); w.on('error', e => onframe({ err: e.message })); w.on('exit', () => clearInterval(t)); return w;
}
function rect() {
  const d = target || screen.getPrimaryDisplay();
  return WIN ? screen.dipToScreenRect(null, d.bounds) : d.bounds;
}
const pick = async () => {
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
  sources.sort((a, b) => (b.display_id === String(screen.getPrimaryDisplay().id)) - (a.display_id === String(screen.getPrimaryDisplay().id)));
  const s = sources[index % sources.length];
  target = screen.getAllDisplays().find(d => String(d.id) === s.display_id) || screen.getPrimaryDisplay();
  return { s, n: sources.length };
};
function handlers() {
  const h = (n, f) => ipcMain.handle(n, (e, v) => { if (e.sender !== win.webContents) throw new Error('no'); return f(v); });
  h('load', () => ({ ...load(), name: os.hostname() })); h('save', save); h('where', () => {
    const p = screen.getCursorScreenPoint(), b = (target || screen.getPrimaryDisplay()).bounds;
    return { x: (p.x - b.x) / b.width, y: (p.y - b.y) / b.height };
  });
  h('qr', t => require('qrcode').toDataURL(t, { margin: 2, width: 580, errorCorrectionLevel: 'M' }));
  h('autostart', autostart);
  h('grab', async ({ n, how, audio }) => {
    index = n | 0; sound = !!audio; onlySound = how === 'sound'; const { s, n: count } = await pick(); if (how === 'gdi') return count;
    const err = await win.webContents.executeJavaScript(`grab(${JSON.stringify(String(how))},${JSON.stringify(s.id)})`, true); return err ? { err } : count;
  });
  h('gdi', on => { gdi?.postMessage('stop'); gdi = null; if (on) gdi = reader(f => win.webContents.send('frame', f)); });
  ipcMain.on('gdinext', e => { if (e.sender === win.webContents) gdi?.postMessage('next'); });
  h('turn', async () => {
    const t = load().turn; if (!t?.id || !t.token) return [];
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(t.id)}/credentials/generate-ice-servers`, { method: 'POST', signal: AbortSignal.timeout(4000), headers: { Authorization: 'Bearer ' + t.token, 'Content-Type': 'application/json' }, body: '{"ttl":86400}' });
      return r.ok ? [(await r.json()).iceServers].flat() : [];
    } catch { return []; }
  });
  h('paired', async () => {     // start with Windows only on the computer that is being controlled
    const f = path.join(app.getPath('userData'), 'autostart-asked');
    if (!app.isPackaged || fs.existsSync(f)) return autostart();
    fs.writeFileSync(f, ''); return autostart(true);
  });
  h('macs', x.macs); h('f-open', x.file.open); h('f-write', x.file.write); h('f-end', x.file.end); h('f-read', x.file.read);
  h('f-pick', () => x.file.pick(TEST ? [process.env.RB_TESTFILE] : null));
  h('wakesetup', async () => {
    const r = WIN && await ps(x.WAKE); if (!r) return 'الويندوز رفض التغيير.'; const [n, wired] = r.split(' ');
    return n === '0' ? 'كارت النت مش بيدعم التشغيل من بعيد، أو محتاج تعريفه الأصلي.' : wired === 'True' ? 'الويندوز جاهز. فاضل إعداد BIOS.' : 'اتجهز، بس الكمبيوتر على واي فاي. غالباً مش هيشتغل غير بكابل.';
  });
  h('ports', s => net.addPorts(String(s))); ipcMain.on('log', (e, s) => { if (e.sender === win.webContents) log(s); });
  h('nolock', async () => !!(WIN && await ps(x.NOLOCK)));
  const on = (n, f) => ipcMain.on(n, (e, v) => { if (e.sender === win.webContents) f(v); });
  on('clip', x.clip.set); on('f-shut', x.file.shut); on('power', v => { if (!TEST) x.power(v); });
  ipcMain.on('viewer-version', e => { e.returnValue = live.version; });
  ipcMain.on('account', e => { e.returnValue = viewer && !viewer.isDestroyed() && e.sender === viewer.webContents ? load().acct || null : null; });
  h('version', async ask => {
    let more = ''; if (ask) try { more = await update(true) ? '، والجديد هيشتغل حالاً' : live.big ? '، وفيه نسخة كبيرة محتاجة تثبيت' : '، ودي أحدث نسخة'; } catch { more = '، ومعرفتش أوصل للتحديثات'; }
    return 'نسخة ' + live.version + more;
  });
  ipcMain.on('fine', e => {
    if (e.sender !== win.webContents) return; const good = () => { live.fine(); log('running version ' + live.version); }; if (!WIN) return good();
    // a new version must also prove that it can read the screen; if its own parts are broken, stay silent and boot.js goes back
    let done = false; const w = reader(f => { if (done) return; done = true; w.postMessage('stop'); if (f.err && /module|not a function|not defined|undefined|null/i.test(f.err)) log('version ' + live.version + ' cannot read the screen: ' + f.err); else good(); });
  });
  ipcMain.on('busy', (e, b) => { if (e.sender === win.webContents) busy = !!b; });
  ipcMain.on('wol', (e, v) => { if (viewer && !viewer.isDestroyed() && e.sender === viewer.webContents) x.wol(v); });
  ipcMain.on('viewer', e => { if (e.sender === win.webContents) openViewer(); });
  ipcMain.on('input', (e, m) => { if (e.sender === win.webContents && m) input(m); });
  ipcMain.on('connected', (e, name) => {
    if (e.sender !== win.webContents) return;
    if (blocker !== null) { powerSaveBlocker.stop(blocker); blocker = null; }
    name ? x.clip.start(s => win.webContents.send('clip', s)) : x.clip.stop();
    if (name) { blocker = powerSaveBlocker.start('prevent-display-sleep'); if (!TEST) new Notification({ title: 'ريموت البيت', body: name + ' فتح الكمبيوتر دلوقتي' }).show(); }
    if (!name && waiting) setTimeout(() => update().catch(() => {}), 4000);
    tray?.setToolTip(name ? 'ريموت البيت: ' + name + ' متوصل' : 'ريموت البيت');
  });
}
function openViewer(show = true) {
  if (viewer && !viewer.isDestroyed()) { viewer.show(); viewer.focus(); return viewer; }
  viewer = new BrowserWindow({ width: 1180, height: 760, show, icon: path.join(__dirname, 'icon.png'), backgroundColor: '#ffb531', title: 'ريموت البيت', webPreferences: { preload: path.join(__dirname, 'preload-viewer.js'), partition: 'persist:viewer', sandbox: true, contextIsolation: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' } });
  viewer.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); viewer.webContents.on('will-navigate', e => e.preventDefault());
  const ses = viewer.webContents.session, flush = () => ses.flushStorageData(), t = setInterval(flush, 5000);     // a sudden shutdown must not forget the account
  viewer.on('close', flush); viewer.on('closed', () => { clearInterval(t); flush(); });
  viewer.loadFile(path.join(__dirname, 'client/index.html'), { query: { name: os.hostname(), self: load().room || '' } });
  return viewer;
}
app.whenReady().then(async () => {
  const out = process.argv.find(a => a.startsWith('--readtest='))?.slice(11);    // used by the build to check the installed files
  if (out) { const w = reader(f => { fs.writeFileSync(out, f.err ? 'FAIL ' + f.err : `OK ${f.w}x${f.h} ${f.b.length}`); w.postMessage('stop'); setTimeout(() => app.exit(0), 200); }); return; }
  if (WIN) input = require('./input').create(rect);
  handlers(); Menu.setApplicationMenu(null);
  const ses = session.fromPartition('persist:host');
  ses.setDisplayMediaRequestHandler(async (_, cb) => { try { if (onlySound) return cb({ video: win.webContents.mainFrame, audio: 'loopback' }); const { s } = await pick(); cb(WIN && sound ? { video: s, audio: 'loopback' } : { video: s }); } catch { cb({}); } });
  const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
  win = new BrowserWindow({ width: 440, height: 780, show: false, icon, backgroundColor: '#ffb531', title: 'ريموت البيت', webPreferences: { preload: path.join(__dirname, 'preload.js'), session: ses, sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('render-process-gone', () => { input({ t: 'up' }); win.reload(); });
  win.on('close', e => { if (!quitting && !TEST) { e.preventDefault(); win.hide(); } });
  win.webContents.setWebRTCUDPPortRange(net.PORTS);
  await win.loadFile(path.join(__dirname, 'host.html'));
  if (TEST) return require('./test/selftest')(win, openViewer);
  if (!process.argv.includes('--hidden')) win.show();
  tray = new Tray(icon.resize({ width: 16, height: 16 })); tray.setToolTip('ريموت البيت'); tray.on('click', () => win.show());
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'افتح', click: () => win.show() }, { label: 'اتحكم في كمبيوتر تاني', click: () => openViewer() }, { label: 'اقفل البرنامج', click: () => { quitting = true; input({ t: 'up' }); app.quit(); } }]));
  if (WIN) net.firewall(process.execPath).then(ok => log('firewall rule ' + ok)); net.router(log); setInterval(() => net.router(log), 50 * 60000);
  for (const n of live.notes) log(n);
  const look = () => update().catch(e => log('update: ' + e.message)); setTimeout(look, 20000); setInterval(look, 15 * 60000);
  powerSaveBlocker.start('prevent-app-suspension');
  powerMonitor.on('lock-screen', () => win.webContents.send('lock', true)); powerMonitor.on('unlock-screen', () => win.webContents.send('lock', false));
  powerMonitor.on('resume', () => { win.webContents.send('wake'); setTimeout(() => net.router(log), 8000); });
});
app.on('window-all-closed', () => { if (TEST) app.quit(); });

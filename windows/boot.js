'use strict';
/* The only part that never updates itself. It starts the newest signed version, or the one before it when that
   version fails to start, so that a bad update can never lock its owner out of the computer. */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), Module = require('module');
const { app } = require('electron');
const SHELL = 1, KEY = '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEMIt9z91MtVcu8LlZ4VPV3xxi9Yy8TrFkUFkaU0LgP+Nd2l3wdPUN08M8IwwhPzb1OaIZTbAWjnx5ZRIgSmGokw==\n-----END PUBLIC KEY-----';
const HOME = process.env.RB_UPDATES || 'https://raw.githubusercontent.com/ELDOCSH/ELDOCSH.github.io/remote-elbeit/updates/';
// Next to the program, where only administrators can write.
const DIR = path.join(app.isPackaged ? path.dirname(process.execPath) : path.join(require('os').tmpdir(), 'rb-live'), 'live'), STATE = path.join(DIR, 'state.json');
const own = require('./package.json').version, num = v => String(v).split('.').reduce((a, n) => a * 1000 + (parseInt(n, 10) || 0), 0);
const read = () => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return {}; } };
const write = s => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(STATE + '.tmp', JSON.stringify(s)); fs.renameSync(STATE + '.tmp', STATE); };
/* a package = { manifest (text), sig, data (gzip) }; returns its contents only if everything matches */
function open(manifest, sig, data) {
  if (!crypto.verify('sha256', Buffer.from(manifest), KEY, Buffer.from(sig, 'base64'))) throw new Error('bad signature');
  const m = JSON.parse(manifest); if (crypto.createHash('sha256').update(data).digest('hex') !== m.sha256) throw new Error('damaged');
  return { m, files: JSON.parse(zlib.gunzipSync(data, { maxOutputLength: 64e6 })).files };
}
function unpack(v) {      // checked again on every start, then written out fresh
  const p = path.join(DIR, v + '.pkg'), k = JSON.parse(fs.readFileSync(p, 'utf8')), { m, files } = open(k.manifest, k.sig, Buffer.from(k.data, 'base64')); if (m.version !== v) throw new Error('wrong version');
  const to = path.join(DIR, 'run'); fs.rmSync(to, { recursive: true, force: true });
  for (const [n, b] of Object.entries(files)) { if (!/^(client\/)?[\w-]+(\.[\w-]+)+$/.test(n)) throw new Error('odd name'); const f = path.join(to, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b, 'base64')); }
  return to;
}
const live = { version: own, shell: SHELL, note: '', notes: [] };
function choose() {
  const s = read(), bad = s.bad || [];
  if (s.trying) { bad.push(s.trying); live.notes.push('version ' + s.trying + ' did not start, going back'); delete s.trying; }
  for (const v of [s.now, s.before]) {
    if (!v || bad.includes(v) || num(v) <= num(own)) continue;
    try { const to = unpack(v); write({ ...s, bad, ...(s.good === v ? {} : { trying: v }) }); live.version = v; return to; } catch (e) { bad.push(v); live.notes.push('version ' + v + ': ' + e.message); }
  }
  if (Object.keys(s).length) write({ ...s, bad, trying: undefined }); return __dirname;
}
live.fine = () => { const s = read(); if (s.trying || s.good !== live.version) { if (s.trying === live.version) delete s.trying; if (live.version !== own) s.good = live.version; write(s); } clearTimeout(live.watch); };
/* returns true when a newer version is ready for the next start */
live.check = async () => {
  const get = async (f, max) => { const r = await fetch(HOME + f + '?' + Date.now(), { signal: AbortSignal.timeout(120000), cache: 'no-store' }); if (!r.ok) throw new Error('no answer ' + r.status); const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) throw new Error('too big'); return b; };
  const manifest = (await get('latest.json', 20000)).toString(), sig = (await get('latest.sig', 1000)).toString().trim();
  if (!crypto.verify('sha256', Buffer.from(manifest), KEY, Buffer.from(sig, 'base64'))) throw new Error('bad signature');
  const m = JSON.parse(manifest), s = read(); live.latest = m.version;
  if (num(m.version) <= num(live.version) || (s.bad || []).includes(m.version)) return false;
  if (m.shell.windows > SHELL) { live.big = true; return false; }     // needs a full install
  if (s.now === m.version) return true;
  const data = await get('update-' + m.version + '.gz', 40e6); open(manifest, sig, data);
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, m.version + '.pkg'), JSON.stringify({ manifest, sig, data: data.toString('base64') }));
  write({ ...s, before: live.version === own ? undefined : live.version, now: m.version });
  for (const f of fs.readdirSync(DIR)) if (f.endsWith('.pkg') && ![m.version, live.version].includes(f.slice(0, -4))) fs.rmSync(path.join(DIR, f), { force: true });
  return true;
};
live.restart = (...args) => { app.relaunch({ args: [...process.argv.slice(1).filter(a => a !== '--hidden'), ...args] }); app.exit(0); };
global.live = live;
// let an updated copy find the libraries that came with the program
process.env.NODE_PATH = [path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'node_modules'), path.join(__dirname, 'node_modules')].join(path.delimiter); Module._initPaths();
const oops = e => { try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.appendFileSync(path.join(app.getPath('userData'), 'boot-errors.txt'), new Date().toISOString() + ' ' + (e?.stack || e) + '\r\n'); } catch {} };
if (!process.argv.some(a => /^--(selftest|readtest)/.test(a)) && !app.requestSingleInstanceLock()) app.exit(0);
else {
  const dir = process.argv.includes('--selftest') ? __dirname : choose();
  if (dir !== __dirname) live.watch = setTimeout(() => live.restart('--hidden'), 90000);     // it never said it was fine: the next start goes back
  try { require(path.join(dir, 'main.js')); } catch (e) { oops(e); if (dir === __dirname) throw e; live.restart('--hidden'); }
}

'use strict';
/* Files, clipboard, power and wake-on-LAN for main.js */
const { app, BrowserWindow, clipboard, dialog } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os'), dgram = require('dgram'), { randomUUID } = require('crypto'), { execFile } = require('child_process');

const files = new Map();
const clean = n => { let s = String(n).split(/[\\/]/).pop().replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').slice(-150).trim(); return !s || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s) ? '_' + s : s; };
function free(dir, name) { const e = path.extname(name), b = name.slice(0, name.length - e.length); for (let i = 0; ; i++) { const p = path.join(dir, i ? `${b} (${i})${e}` : name); if (!fs.existsSync(p)) return p; } }
const file = {
  async open(name) { const id = randomUUID(), dir = app.getPath('downloads'); await fs.promises.mkdir(dir, { recursive: true }); const tmp = path.join(dir, `${id}.part`); files.set(id, { h: await fs.promises.open(tmp, 'wx'), tmp, dir, name: clean(name) }); return id; },
  async write({ id, d }) { const f = files.get(id); if (!f?.tmp) return false; try { await f.h.writeFile(Buffer.from(d)); return true; } catch { return false; } },
  async end({ id, ok }) { const f = files.get(id); if (!f?.tmp) return false; files.delete(id); try { await f.h.close(); if (ok) { await fs.promises.rename(f.tmp, free(f.dir, f.name)); return true; } } catch {} await fs.promises.rm(f.tmp, { force: true }).catch(() => {}); return false; },
  async pick(test) {
    let list = test;
    if (!list) {    // a tiny window on top, so the dialog is never hidden behind something
      const w = new BrowserWindow({ width: 1, height: 1, frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: true }); w.focus();
      const r = await dialog.showOpenDialog(w, { title: 'اختار الملف اللي عايزه', properties: ['openFile', 'multiSelections'] }).finally(() => w.destroy()); list = r.canceled ? [] : r.filePaths;
    }
    const out = [];
    for (const p of list) try { const h = await fs.promises.open(p, 'r'), size = (await h.stat()).size, id = randomUUID(); files.set(id, { h, left: size }); out.push({ id, name: path.basename(p), size }); } catch {}
    return out;
  },
  async read(id) { const f = files.get(id); if (!f || f.tmp || !f.left) return null; const b = Buffer.alloc(Math.min(262144, f.left)), { bytesRead } = await f.h.read(b, 0, b.length, null); f.left -= bytesRead; return new Uint8Array(b.subarray(0, bytesRead)); },
  shut(id) { const f = files.get(id); if (f && !f.tmp) { files.delete(id); f.h.close().catch(() => {}); } },
};

let last = '', poll = 0;
// Password managers mark what they copy; leave that on this computer.
const hush = async () => { for (const f of ['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore']) if (await clipboard.has(`electron application/osclipboard;format="${f}"`).catch(() => false)) return true; return false; };
const text = () => clipboard.readText().catch(() => '');   // another program may be holding it
const clip = {
  async start(tell) {
    const me = ++poll; last = await text();
    while (me === poll) {
      await new Promise(r => setTimeout(r, 700)); const s = await text();
      if (me !== poll || !s || s === last) continue; last = s;
      if (s.length <= 50000 && !await hush()) tell(s);
    }
  },
  stop() { poll++; },
  async set(s) { if (typeof s === 'string' && s.length <= 50000) { last = s; await clipboard.writeText(s).catch(() => {}); last = await text(); } },
};

const POWER = {
  lock: ['rundll32.exe', ['user32.dll,LockWorkStation']], restart: ['shutdown.exe', ['/r', '/t', '3']], shutdown: ['shutdown.exe', ['/s', '/t', '3']],
  sleep: ['powershell.exe', ['-NoProfile', '-Command', 'Start-Sleep 1; Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.Application]::SetSuspendState([System.Windows.Forms.PowerState]::Suspend,$false,$false)']],
};
const power = v => { if (process.platform === 'win32' && Object.hasOwn(POWER, v)) execFile(...POWER[v], { windowsHide: true }, () => {}); };

const nets = () => Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal);
const macs = () => [...new Set(nets().map(a => a.mac).filter(m => m !== '00:00:00:00:00:00'))].slice(0, 6);
function wol(json) {
  let list; try { list = JSON.parse(json); } catch { return; } if (!Array.isArray(list)) return;
  for (const net of nets()) {
    const ip = net.address.split('.').map(Number), mask = net.netmask.split('.').map(Number), to = ip.map((x, i) => (x & mask[i]) | (~mask[i] & 255)).join('.');
    const s = dgram.createSocket('udp4'); s.on('error', () => s.close());
    s.bind(0, net.address, () => {
      s.setBroadcast(true); let n = 0;
      const t = setInterval(() => { for (const m of list.slice(0, 6)) if (/^([\da-f]{2}:){5}[\da-f]{2}$/i.test(m)) for (const host of [to, '255.255.255.255']) for (const port of [9, 7]) s.send(magic(m), port, host, () => {}); if (++n === 3) { clearInterval(t); setTimeout(() => { try { s.close(); } catch {} }, 300); } }, 400);
    });
  }
}
const magic = m => { const b = Buffer.from(m.replace(/:/g, ''), 'hex'); return Buffer.concat([Buffer.alloc(6, 255), ...Array(16).fill(b)]); };

const WAKE = `$n=0;$wired=$false
Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object Status -eq 'Up' | ForEach-Object {
  if($_.PhysicalMediaType -eq '802.3'){$wired=$true}
  try{ Set-NetAdapterPowerManagement -Name $_.Name -WakeOnMagicPacket Enabled -ErrorAction Stop; $n++ }catch{}
  powercfg /deviceenablewake "$($_.InterfaceDescription)" 2>$null | Out-Null }
Set-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power' HiberbootEnabled 0 -Type DWord
"$n $wired"`;
const NOLOCK = `powercfg /SETACVALUEINDEX SCHEME_CURRENT SUB_NONE CONSOLELOCK 0
powercfg /SETDCVALUEINDEX SCHEME_CURRENT SUB_NONE CONSOLELOCK 0
powercfg /SETACTIVE SCHEME_CURRENT
Set-ItemProperty 'HKCU:\\Control Panel\\Desktop' DelayLockInterval 0xffffffff -Type DWord
'ok'`;
module.exports = { file, clip, power, macs, wol, magic, clean, WAKE, NOLOCK };

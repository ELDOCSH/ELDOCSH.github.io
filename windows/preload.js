const { contextBridge: c, ipcRenderer: i } = require('electron');
c.exposeInMainWorld('rb', {
  load: () => i.invoke('load'), save: v => i.invoke('save', v), qr: t => i.invoke('qr', t), turn: () => i.invoke('turn'),
  grab: (n, how, audio) => i.invoke('grab', { n, how, audio }), gdi: on => i.invoke('gdi', on), gdiNext: () => i.send('gdinext'), onframe: f => i.on('frame', (_, m) => f(m)), where: () => i.invoke('where'), autostart: v => i.invoke('autostart', v),
  paired: () => i.invoke('paired'), viewer: () => i.send('viewer'),
  input: m => i.send('input', m), connected: n => i.send('connected', n),
  macs: () => i.invoke('macs'), clip: s => i.send('clip', s), power: v => i.send('power', v), wakeSetup: () => i.invoke('wakesetup'), noLock: () => i.invoke('nolock'),
  fileOpen: n => i.invoke('f-open', n), fileWrite: (id, d) => i.invoke('f-write', { id, d }), fileEnd: (id, ok) => i.invoke('f-end', { id, ok }),
  filePick: () => i.invoke('f-pick'), fileRead: id => i.invoke('f-read', id), fileShut: id => i.send('f-shut', id),
  log: s => i.send('log', String(s)), openPorts: s => i.invoke('ports', s),
  version: ask => i.invoke('version', ask), fine: () => i.send('fine'), onbusy: f => i.on('busy', () => i.send('busy', f())),
  onclip: f => i.on('clip', (_, s) => f(s)), onlock: f => i.on('lock', (_, v) => f(v)), onwake: f => i.on('wake', () => f()),
});

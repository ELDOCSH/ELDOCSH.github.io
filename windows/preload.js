const { contextBridge: c, ipcRenderer: i } = require('electron');
c.exposeInMainWorld('rb', {
  load: () => i.invoke('load'), save: v => i.invoke('save', v), qr: t => i.invoke('qr', t), turn: () => i.invoke('turn'),
  grab: (n, audio) => i.invoke('grab', { n, audio }), where: () => i.invoke('where'), autostart: v => i.invoke('autostart', v),
  paired: () => i.invoke('paired'), viewer: () => i.send('viewer'),
  input: m => i.send('input', m), connected: n => i.send('connected', n),
  onlock: f => i.on('lock', (_, v) => f(v)), onwake: f => i.on('wake', () => f()),
});

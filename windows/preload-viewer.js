const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('Desk', { account: () => ipcRenderer.sendSync('account'), wake: macs => ipcRenderer.send('wol', macs) });

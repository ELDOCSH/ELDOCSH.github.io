const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('Desk', { wake: macs => ipcRenderer.send('wol', macs) });

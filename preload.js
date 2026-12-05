const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('appDesktop', { refocar: () => ipcRenderer.send('refocar') });

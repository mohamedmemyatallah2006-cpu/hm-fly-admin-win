const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('adminApi', {
  getConfig: () => ipcRenderer.invoke('cfg:get'),
  setConfig: (c) => ipcRenderer.invoke('cfg:set', c),
  ghGet: (path) => ipcRenderer.invoke('gh:get', path),
  ghPut: (path, content, message) => ipcRenderer.invoke('gh:put', { path, content, message }),
  quit: () => ipcRenderer.send('app:quit')
});

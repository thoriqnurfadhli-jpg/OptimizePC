const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nova', {
  info: () => ipcRenderer.invoke('info'),
  stats: () => ipcRenderer.invoke('stats'),
  procs: () => ipcRenderer.invoke('procs'),
  kill: (pid, name) => ipcRenderer.invoke('kill', pid, name),
  action: (n) => ipcRenderer.invoke('action', n),
  min: () => ipcRenderer.send('win:min'),
  max: () => ipcRenderer.send('win:max'),
  fullscreen: () => ipcRenderer.send('win:fs'),
  close: () => ipcRenderer.send('win:close'),
  onFullscreen: (cb) => ipcRenderer.on('fs-state', (_, v) => cb(v))
});

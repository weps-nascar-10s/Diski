const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('diskiDesktop', {
  isElectron: true,
  listSources: () => ipcRenderer.invoke('sources:list'),
  selectSource: (id) => ipcRenderer.invoke('sources:select', id),
  getVersion: () => ipcRenderer.invoke('app:version'),
});

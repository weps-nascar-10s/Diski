const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('diskiDesktop', {
  isElectron: true,
  listSources: () => ipcRenderer.invoke('sources:list'),
  selectSource: (id) => ipcRenderer.invoke('sources:select', id),
  openResultWindow: () => ipcRenderer.invoke('result:open'),
  publishRecognition: (payload) => ipcRenderer.invoke('result:publish', payload),
  getVersion: () => ipcRenderer.invoke('app:version'),
  onRecognition: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('recognition:update', handler);
    return () => ipcRenderer.removeListener('recognition:update', handler);
  },
});

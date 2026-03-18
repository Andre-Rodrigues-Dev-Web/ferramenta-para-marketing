const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  fetchBytes(url) {
    return ipcRenderer.invoke('fetch-bytes', { url });
  },
  saveFile(payload) {
    return ipcRenderer.invoke('save-file', payload);
  },
  exportPdf(payload) {
    return ipcRenderer.invoke('export-pdf', payload);
  }
});

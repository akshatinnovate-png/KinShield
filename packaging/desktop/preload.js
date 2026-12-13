// Rakshak desktop: safe bridge between the web app and the Windows speech recogniser
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('RakshakDesktop', {
  startListening: lang => ipcRenderer.invoke('sr-start', lang),
  stopListening: () => ipcRenderer.invoke('sr-stop'),
  openExternal: url => ipcRenderer.invoke('open-external', url),
  onResult: cb => ipcRenderer.on('sr-result', (e, text, isFinal) => cb(text, isFinal)),
  onLevel: cb => ipcRenderer.on('sr-level', (e, v) => cb(v))
});

/**
 * Il ponte SICURO tra la pagina e il guscio (docs/MODULE_DESKTOP.md): la UI vede
 * solo window.benchDesktop, mai Node né Electron.
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('benchDesktop', {
  platform: process.platform,
  saves: {
    list: () => ipcRenderer.invoke('saves:list'),
    read: (id) => ipcRenderer.invoke('saves:read', id),
    write: (id, text, summaryJson) => ipcRenderer.invoke('saves:write', id, text, summaryJson),
    remove: (id) => ipcRenderer.invoke('saves:remove', id),
    dir: () => ipcRenderer.invoke('saves:dir'),
  },
});

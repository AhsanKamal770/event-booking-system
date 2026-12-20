const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  app: {
    getInfo: () => ipcRenderer.invoke('app:getInfo'),
    print: () => ipcRenderer.invoke('app:print'),
  },
  auth: {
    hashPassword: (password) => ipcRenderer.invoke('auth:hashPassword', password),
    verifyPassword: (password, storedHash) => ipcRenderer.invoke('auth:verifyPassword', password, storedHash),
    createSession: (user, rememberMe) => ipcRenderer.invoke('auth:createSession', user, rememberMe),
    getSession: () => ipcRenderer.invoke('auth:getSession'),
    verifyToken: (token) => ipcRenderer.invoke('auth:verifyToken', token),
    clearSession: () => ipcRenderer.invoke('auth:clearSession'),
  },
  backup: {
    saveManual: (payload) => ipcRenderer.invoke('backup:saveManual', payload),
    saveAuto: (payload, reason) => ipcRenderer.invoke('backup:saveAuto', payload, reason),
    selectAndRead: () => ipcRenderer.invoke('backup:selectAndRead'),
    listAuto: () => ipcRenderer.invoke('backup:listAuto'),
    readAuto: (fileName) => ipcRenderer.invoke('backup:readAuto', fileName),
  },
  license: {
    verify: (licenseKey) => ipcRenderer.invoke('license:verify', licenseKey),
  },
  updates: {
    check: () => ipcRenderer.invoke('updates:check'),
    download: () => ipcRenderer.invoke('updates:download'),
    install: () => ipcRenderer.invoke('updates:install'),
    getStatus: () => ipcRenderer.invoke('updates:getStatus'),
    onStatus: (callback) => {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, status) => callback(status);
      ipcRenderer.on('updates:status', listener);
      return () => ipcRenderer.removeListener('updates:status', listener);
    },
  },
});

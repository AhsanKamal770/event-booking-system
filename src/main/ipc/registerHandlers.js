const { ipcMain, app } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const authService = require('../services/authService');
const backupService = require('../backup/backupService');
const licenseService = require('../license/licenseService');
const updateService = require('../updates/updateService');

function isAuthorizedSender(event, mainWindow) {
  if (!event || !event.senderFrame) return false;
  if (mainWindow && event.sender !== mainWindow.webContents) return false;

  const frameUrl = event.senderFrame.url || '';
  const isDev = process.env.NODE_ENV === 'development';
  if (isDev) {
    return frameUrl.startsWith('http://localhost:5173');
  }
  const indexFileUrl = pathToFileURL(path.join(app.getAppPath(), 'dist', 'index.html')).href;
  return frameUrl.startsWith(indexFileUrl);
}

function secureHandle(channel, mainWindow, handler) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!isAuthorizedSender(event, mainWindow)) {
      throw new Error(`Unauthorized IPC sender on channel "${channel}".`);
    }
    return handler(event, ...args);
  });
}

function registerIpcHandlers(mainWindow) {
  // App info
  secureHandle('app:getInfo', mainWindow, () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    isPackaged: app.isPackaged,
    userDataPath: app.getPath('userData'),
  }));

  secureHandle('app:print', mainWindow, async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false };
    return new Promise((resolve) => {
      mainWindow.webContents.print({ silent: false, printBackground: true }, (success, failureReason) => {
        resolve({ ok: success, error: failureReason || null });
      });
    });
  });

  // Auth & Password Hashing (Main Process crypto)
  secureHandle('auth:hashPassword', mainWindow, (_event, password) => {
    if (typeof password !== 'string') throw new Error('Password must be a string.');
    return authService.hashPassword(password);
  });

  secureHandle('auth:verifyPassword', mainWindow, (_event, password, storedHash) => {
    return authService.verifyPassword(password, storedHash);
  });

  secureHandle('auth:createSession', mainWindow, (_event, user, rememberMe) => {
    return authService.createSession(user, Boolean(rememberMe));
  });

  secureHandle('auth:getSession', mainWindow, () => {
    return authService.getActiveSession() || authService.getRememberedSession();
  });

  secureHandle('auth:verifyToken', mainWindow, (_event, token) => {
    return authService.verifyToken(token);
  });

  secureHandle('auth:clearSession', mainWindow, () => {
    return authService.clearSession();
  });

  // Backup & Restore
  secureHandle('backup:saveManual', mainWindow, async (_event, payload) => {
    return backupService.saveManualBackup(mainWindow, payload);
  });

  secureHandle('backup:saveAuto', mainWindow, (_event, payload, reason) => {
    return backupService.saveAutoBackup(payload, typeof reason === 'string' ? reason : 'pre-update');
  });

  secureHandle('backup:selectAndRead', mainWindow, async () => {
    return backupService.selectAndReadBackup(mainWindow);
  });

  secureHandle('backup:listAuto', mainWindow, () => {
    return backupService.listAutoBackups();
  });

  secureHandle('backup:readAuto', mainWindow, (_event, fileName) => {
    return backupService.readAutoBackup(fileName);
  });

  // License verification
  secureHandle('license:verify', mainWindow, (_event, licenseKey) => {
    return licenseService.verifySignedLicense(licenseKey);
  });

  // GitHub Updates
  secureHandle('updates:check', mainWindow, async () => {
    return updateService.checkForUpdates();
  });

  secureHandle('updates:download', mainWindow, async () => {
    return updateService.downloadUpdate();
  });

  secureHandle('updates:install', mainWindow, () => {
    return updateService.installUpdate();
  });

  secureHandle('updates:getStatus', mainWindow, () => {
    return updateService.getUpdateStatus();
  });
}

module.exports = { registerIpcHandlers };

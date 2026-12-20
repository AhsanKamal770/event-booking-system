const { app } = require('electron');
const { autoUpdater } = require('electron-updater');

let mainWindowRef = null;
let initialized = false;
let latestStatus = {
  state: 'idle',
  currentVersion: app.getVersion(),
  availableVersion: null,
  progress: 0,
  message: 'Ready to check for updates.',
};

function sendStatus(patch) {
  latestStatus = { ...latestStatus, ...patch, currentVersion: app.getVersion() };
  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    mainWindowRef.webContents.send('updates:status', latestStatus);
  }
}

function initUpdater(mainWindow) {
  mainWindowRef = mainWindow;
  if (initialized) return;
  initialized = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('checking-for-update', () => {
    sendStatus({ state: 'checking', message: 'Checking GitHub Releases for updates...' });
  });

  autoUpdater.on('update-available', (info) => {
    sendStatus({
      state: 'available',
      availableVersion: info.version,
      releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : '',
      message: `Version ${info.version} is available for download.`,
    });
  });

  autoUpdater.on('update-not-available', () => {
    sendStatus({
      state: 'up-to-date',
      availableVersion: null,
      progress: 0,
      message: 'You are running the latest version.',
    });
  });

  autoUpdater.on('download-progress', (progressObj) => {
    const percent = Math.round(progressObj.percent || 0);
    sendStatus({
      state: 'downloading',
      progress: percent,
      message: `Downloading update... ${percent}%`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendStatus({
      state: 'downloaded',
      availableVersion: info.version,
      progress: 100,
      message: `Version ${info.version} downloaded and ready to install.`,
    });
  });

  autoUpdater.on('error', (err) => {
    const msg = err && err.message ? err.message : 'Unable to reach GitHub Releases.';
    sendStatus({
      state: 'error',
      progress: 0,
      message: `Update check failed (offline mode continues normally): ${msg}`,
    });
  });
}

async function checkForUpdates() {
  if (!app.isPackaged) {
    sendStatus({
      state: 'dev-mode',
      availableVersion: null,
      message: 'Development mode: GitHub Releases auto-update is active in packaged builds.',
    });
    return latestStatus;
  }

  try {
    await autoUpdater.checkForUpdates();
    return latestStatus;
  } catch (err) {
    sendStatus({
      state: 'error',
      message: `Could not check for updates (working offline): ${err.message || 'Network unavailable'}`,
    });
    return latestStatus;
  }
}

async function downloadUpdate() {
  if (!app.isPackaged) {
    return latestStatus;
  }
  try {
    sendStatus({ state: 'downloading', progress: 0, message: 'Starting download...' });
    await autoUpdater.downloadUpdate();
    return latestStatus;
  } catch (err) {
    sendStatus({
      state: 'error',
      message: `Download failed: ${err.message || 'Network error'}`,
    });
    return latestStatus;
  }
}

function installUpdate() {
  if (!app.isPackaged) {
    return { ok: false, message: 'Cannot install updates in development mode.' };
  }
  autoUpdater.quitAndInstall(false, true);
  return { ok: true };
}

function getUpdateStatus() {
  return { ...latestStatus, currentVersion: app.getVersion() };
}

module.exports = {
  initUpdater,
  checkForUpdates,
  downloadUpdate,
  installUpdate,
  getUpdateStatus,
};

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
function getElectron() {
  return require('electron');
}

const BACKUP_APP_ID = 'EventHallBookingSystem';
const MAX_AUTO_BACKUPS = 10;

function getAutoBackupDir() {
  const { app } = getElectron();
  const dir = path.join(app.getPath('userData'), 'backups');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function computeTablesChecksum(tables) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(tables))
    .digest('hex');
}

function buildBackupEnvelope(payload) {
  if (!payload || typeof payload !== 'object' || !payload.tables) {
    throw new Error('Invalid backup payload.');
  }
  let appVersion = payload.appVersion || '1.0.0';
  if (!payload.appVersion) {
    try {
      appVersion = getElectron().app.getVersion();
    } catch {
      // Fallback when running outside Electron
    }
  }
  const envelope = {
    app: BACKUP_APP_ID,
    formatVersion: 1,
    schemaVersion: Number(payload.schemaVersion) || 1,
    exportedAt: payload.exportedAt || new Date().toISOString(),
    appVersion,
    reason: payload.reason || 'manual',
    checksum: computeTablesChecksum(payload.tables),
    tables: payload.tables,
  };
  return envelope;
}

function validateBackupEnvelope(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  if (!parsed || parsed.app !== BACKUP_APP_ID) {
    throw new Error('This file is not a valid Event Hall Booking System backup.');
  }
  if (!parsed.tables || typeof parsed.tables !== 'object') {
    throw new Error('Backup file is missing database tables.');
  }
  const expectedChecksum = computeTablesChecksum(parsed.tables);
  if (!parsed.checksum || parsed.checksum !== expectedChecksum) {
    throw new Error('Backup integrity check failed (checksum mismatch). File may be corrupted.');
  }
  const counts = {};
  for (const [tableName, rows] of Object.entries(parsed.tables)) {
    counts[tableName] = Array.isArray(rows) ? rows.length : 0;
  }
  return {
    backup: parsed,
    summary: {
      exportedAt: parsed.exportedAt,
      schemaVersion: parsed.schemaVersion,
      appVersion: parsed.appVersion,
      reason: parsed.reason || 'manual',
      counts,
    },
  };
}

function writeFileAtomic(targetPath, content) {
  const tempPath = `${targetPath}.tmp-${Date.now()}`;
  fs.writeFileSync(tempPath, content, 'utf8');
  fs.renameSync(tempPath, targetPath);
}

async function saveManualBackup(mainWindow, payload) {
  const { app, dialog } = getElectron();
  const envelope = buildBackupEnvelope({ ...payload, reason: 'manual' });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const defaultName = `ehbs-backup-${stamp}.ehbs-backup`;

  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Database Backup',
    defaultPath: path.join(app.getPath('documents'), defaultName),
    filters: [
      { name: 'Event Hall Backup', extensions: ['ehbs-backup', 'json'] },
    ],
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }

  writeFileAtomic(result.filePath, JSON.stringify(envelope, null, 2));
  return {
    canceled: false,
    filePath: result.filePath,
    exportedAt: envelope.exportedAt,
    checksum: envelope.checksum,
  };
}

function saveAutoBackup(payload, reason = 'pre-update') {
  const dir = getAutoBackupDir();
  const envelope = buildBackupEnvelope({ ...payload, reason });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const fileName = `auto-${reason}-${stamp}.ehbs-backup`;
  const targetPath = path.join(dir, fileName);

  writeFileAtomic(targetPath, JSON.stringify(envelope, null, 2));

  // Prune older auto backups beyond MAX_AUTO_BACKUPS
  try {
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ehbs-backup'))
      .map((f) => ({
        name: f,
        fullPath: path.join(dir, f),
        mtime: fs.statSync(path.join(dir, f)).mtimeMs,
      }))
      .sort((a, b) => b.mtime - a.mtime);

    for (const oldFile of files.slice(MAX_AUTO_BACKUPS)) {
      fs.unlinkSync(oldFile.fullPath);
    }
  } catch {
    // Non-fatal
  }

  return {
    fileName,
    filePath: targetPath,
    exportedAt: envelope.exportedAt,
    checksum: envelope.checksum,
  };
}

async function selectAndReadBackup(mainWindow) {
  const { dialog } = getElectron();
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Backup File to Restore',
    properties: ['openFile'],
    filters: [
      { name: 'Event Hall Backup', extensions: ['ehbs-backup', 'json'] },
    ],
  });

  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return { canceled: true };
  }

  const filePath = result.filePaths[0];
  const rawText = fs.readFileSync(filePath, 'utf8');
  const validated = validateBackupEnvelope(rawText);
  return {
    canceled: false,
    filePath,
    ...validated,
  };
}

function listAutoBackups() {
  const dir = getAutoBackupDir();
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.ehbs-backup'))
    .map((f) => {
      const fullPath = path.join(dir, f);
      const stat = fs.statSync(fullPath);
      return {
        fileName: f,
        filePath: fullPath,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return files;
}

function readAutoBackup(fileName) {
  if (typeof fileName !== 'string' || fileName.includes('..') || path.isAbsolute(fileName)) {
    throw new Error('Invalid backup filename.');
  }
  const fullPath = path.join(getAutoBackupDir(), path.basename(fileName));
  if (!fs.existsSync(fullPath)) {
    throw new Error('Auto-backup file not found.');
  }
  const rawText = fs.readFileSync(fullPath, 'utf8');
  return validateBackupEnvelope(rawText);
}

module.exports = {
  saveManualBackup,
  saveAutoBackup,
  selectAndReadBackup,
  listAutoBackups,
  readAutoBackup,
  validateBackupEnvelope,
  buildBackupEnvelope,
};

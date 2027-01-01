import React, { useEffect, useState, useCallback } from 'react';
import {
  Download,
  Upload,
  RotateCcw,
  ShieldCheck,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { backupRepository } from '@database';
import { useApp } from '../context/AppContext';
import { formatDateTime } from '../utils/formatters';
import { ConfirmDialog } from '../components/ConfirmDialog';

const BROWSER_BACKUPS_KEY = 'ehbs_browser_auto_backups';

function getBrowserBackups() {
  try {
    return JSON.parse(localStorage.getItem(BROWSER_BACKUPS_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveBrowserBackup(payload, label) {
  const list = getBrowserBackups();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `backup-${label}-${stamp}.json`;
  const entry = {
    fileName,
    createdAt: new Date().toISOString(),
    sizeBytes: JSON.stringify(payload).length,
    backup: payload,
  };
  const next = [entry, ...list].slice(0, 10);
  localStorage.setItem(BROWSER_BACKUPS_KEY, JSON.stringify(next));
  return entry;
}

export function BackupPage() {
  const { addToast, refreshSettings, refreshLicense } = useApp();
  const [autoBackups, setAutoBackups] = useState([]);
  const [busy, setBusy] = useState(false);
  const [pendingRestore, setPendingRestore] = useState(null);

  const loadAutoBackups = useCallback(async () => {
    if (!window.electronAPI?.backup?.listAuto) {
      setAutoBackups(getBrowserBackups());
      return;
    }
    try {
      const list = await window.electronAPI.backup.listAuto();
      setAutoBackups(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadAutoBackups();
  }, [loadAutoBackups]);

  const handleManualBackup = async () => {
    setBusy(true);
    try {
      const payload = await backupRepository.exportDatabasePayload();
      if (window.electronAPI?.backup?.saveManual) {
        const res = await window.electronAPI.backup.saveManual(payload);
        if (!res.canceled) {
          addToast(`Backup saved to ${res.filePath}`, 'success');
        }
      } else {
        const blob = new Blob([JSON.stringify(payload, null, 2)], {
          type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `event-hall-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        addToast('Backup JSON downloaded.', 'success');
      }
    } catch (err) {
      addToast(err.message || 'Backup failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAutoSnapshot = async () => {
    setBusy(true);
    try {
      const payload = await backupRepository.exportDatabasePayload();
      if (window.electronAPI?.backup?.saveAuto) {
        const res = await window.electronAPI.backup.saveAuto(payload, 'manual-snapshot');
        addToast(`Local snapshot saved: ${res.fileName}`, 'success');
      } else {
        const entry = saveBrowserBackup(payload, 'manual-snapshot');
        addToast(`Browser snapshot saved: ${entry.fileName}`, 'success');
      }
      loadAutoBackups();
    } catch (err) {
      addToast(err.message || 'Snapshot failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectRestoreFile = async () => {
    if (window.electronAPI?.backup?.selectAndRead) {
      setBusy(true);
      try {
        const res = await window.electronAPI.backup.selectAndRead();
        if (!res.canceled) {
          setPendingRestore(res);
        }
      } catch (err) {
        addToast(err.message || 'Invalid backup file.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        setPendingRestore({ filePath: file.name, backup: parsed });
      } catch {
        addToast('Invalid JSON backup file.', 'error');
      }
    };
    input.click();
  };

  const handleSelectAutoRestore = async (fileName) => {
    setBusy(true);
    try {
      if (window.electronAPI?.backup?.readAuto) {
        const res = await window.electronAPI.backup.readAuto(fileName);
        setPendingRestore({ filePath: fileName, ...res });
      } else {
        const found = getBrowserBackups().find((b) => b.fileName === fileName);
        if (!found) throw new Error('Snapshot not found.');
        setPendingRestore({ filePath: fileName, backup: found.backup });
      }
    } catch (err) {
      addToast(err.message || 'Could not read auto-backup.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setBusy(true);
    try {
      // Safety snapshot of current state before overwriting
      const currentPayload = await backupRepository.exportDatabasePayload();
      if (window.electronAPI?.backup?.saveAuto) {
        await window.electronAPI.backup.saveAuto(currentPayload, 'pre-restore');
      } else {
        saveBrowserBackup(currentPayload, 'pre-restore');
      }

      await backupRepository.restoreDatabasePayload(pendingRestore.backup);
      await Promise.all([refreshSettings(), refreshLicense()]);
      setPendingRestore(null);
      loadAutoBackups();
      addToast('Database restored successfully!', 'success');
    } catch (err) {
      addToast(err.message || 'Restore failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Backup & Restore</h2>
        <p className="text-sm text-slate-500">
          Protect your IndexedDB business records with checksum-verified backups
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-brand-50 text-brand-600">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Export Database Backup</h3>
              <p className="text-xs text-slate-500">
                Save a complete, SHA-256 verified backup to any folder or USB drive
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              disabled={busy}
              onClick={handleManualBackup}
              className="px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg"
            >
              Backup to File...
            </button>
            <button
              disabled={busy}
              onClick={handleCreateAutoSnapshot}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg"
            >
              Save Local Snapshot
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Restore from Backup</h3>
              <p className="text-xs text-slate-500">
                Validates schema version & checksum before prompting confirmation
              </p>
            </div>
          </div>
          <button
            disabled={busy}
            onClick={handleSelectRestoreFile}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium rounded-lg"
          >
            Select Backup File...
          </button>
        </div>
      </div>

      {/* Automatic Backups */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-slate-600" />
            <h3 className="text-base font-semibold text-slate-900">
              Automatic & Pre-Update Local Backups
            </h3>
          </div>
          <span className="text-xs text-slate-500">Last 10 snapshots kept</span>
        </div>

        {autoBackups.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No automatic backups created yet. Automatic backups are created before
            updates and restores.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {autoBackups.map((item) => (
              <div
                key={item.fileName}
                className="py-3 flex items-center justify-between gap-4 text-sm"
              >
                <div>
                  <p className="font-mono text-xs font-semibold text-slate-800">
                    {item.fileName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(item.createdAt)} •{' '}
                    {(item.sizeBytes / 1024).toFixed(1)} KB
                  </p>
                </div>
                <button
                  disabled={busy}
                  onClick={() => handleSelectAutoRestore(item.fileName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Restore Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingRestore)}
        title="Confirm Database Restore"
        message="Restoring this backup will replace your current database records. An automatic safety backup of your current data will be saved first."
        confirmText="Restore Backup Now"
        onConfirm={handleConfirmRestore}
        onCancel={() => setPendingRestore(null)}
      >
        {pendingRestore?.summary && (
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1">
            <div className="flex items-center gap-1.5 text-emerald-700 font-semibold">
              <ShieldCheck className="w-4 h-4" />
              Checksum Verified (Schema v{pendingRestore.summary.schemaVersion})
            </div>
            <p>Exported: {formatDateTime(pendingRestore.summary.exportedAt)}</p>
            <p>
              Records: {pendingRestore.summary.counts.bookings || 0} bookings,{' '}
              {pendingRestore.summary.counts.customers || 0} customers,{' '}
              {pendingRestore.summary.counts.payments || 0} payments
            </p>
            <div className="flex items-center gap-1 text-amber-700 pt-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Existing data will be overwritten after confirmation.
            </div>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}

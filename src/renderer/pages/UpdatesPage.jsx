import React, { useState } from 'react';
import { RefreshCw, Download, RotateCcw, CheckCircle2, Info } from 'lucide-react';
import { backupRepository } from '@database';
import { useApp } from '../context/AppContext';

export function UpdatesPage() {
  const { appInfo, updateStatus, addToast } = useApp();
  const [busy, setBusy] = useState(false);

  const isDesktopEnv = Boolean(window.electronAPI?.updates);

  const handleCheck = async () => {
    if (!isDesktopEnv) {
      addToast('Auto-updates are available in the packaged Electron desktop app.', 'info');
      return;
    }
    setBusy(true);
    try {
      await window.electronAPI.updates.check();
    } catch (err) {
      addToast(err.message || 'Update check failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    if (!isDesktopEnv) {
      addToast('Auto-updates are available in the packaged Electron desktop app.', 'info');
      return;
    }
    setBusy(true);
    try {
      await window.electronAPI.updates.download();
    } catch (err) {
      addToast(err.message || 'Download failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleInstall = async () => {
    if (!isDesktopEnv) {
      addToast('Auto-updates are available in the packaged Electron desktop app.', 'info');
      return;
    }
    setBusy(true);
    try {
      // Mandatory automatic backup before installing update
      const payload = await backupRepository.exportDatabasePayload();
      if (window.electronAPI?.backup?.saveAuto) {
        await window.electronAPI.backup.saveAuto(payload, 'pre-update');
      }
      addToast('Pre-update database backup created. Restarting to install...', 'success');
      await window.electronAPI.updates.install();
    } catch (err) {
      addToast(err.message || 'Failed to start update installer.', 'error');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">GitHub Update Manager</h2>
        <p className="text-sm text-slate-500">
          Manually check GitHub Releases for application updates with automatic
          pre-update database backup
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 uppercase tracking-wider">
              Current Installed Version
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              v{appInfo.version}
            </p>
          </div>
          {updateStatus.availableVersion && (
            <div className="text-right">
              <p className="text-xs text-slate-500 uppercase tracking-wider">
                Available Version
              </p>
              <p className="text-2xl font-bold text-brand-600 mt-0.5">
                v{updateStatus.availableVersion}
              </p>
            </div>
          )}
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm text-slate-700 flex items-start gap-2.5">
          {updateStatus.state === 'up-to-date' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <p className="font-medium">{updateStatus.message}</p>
            {updateStatus.state === 'downloading' && (
              <div className="mt-2.5">
                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-brand-600 h-2 transition-all"
                    style={{ width: `${updateStatus.progress || 0}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {updateStatus.progress || 0}% downloaded
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            disabled={busy || updateStatus.state === 'downloading'}
            onClick={handleCheck}
            className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg"
          >
            <RefreshCw className="w-4 h-4" />
            Check for Updates
          </button>

          {updateStatus.state === 'available' && (
            <button
              disabled={busy}
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg"
            >
              <Download className="w-4 h-4" />
              Download Update
            </button>
          )}

          {updateStatus.state === 'downloaded' && (
            <button
              disabled={busy}
              onClick={handleInstall}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg"
            >
              <RotateCcw className="w-4 h-4" />
              Backup DB & Install Update
            </button>
          )}
        </div>

        <p className="text-xs text-slate-500">
          Updates are strictly manual and optional. If internet or GitHub is
          unavailable, all offline booking and accounting operations continue normally.
        </p>
      </div>
    </div>
  );
}

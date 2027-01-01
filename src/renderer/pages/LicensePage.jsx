import React, { useState } from 'react';
import { ShieldCheck, KeyRound, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { licenseRepository } from '@database';
import { useApp } from '../context/AppContext';
import { LICENSE_STATUS } from '@shared/constants';
import { formatDateTime } from '../utils/formatters';

export function LicensePage() {
  const { license, isRestricted, refreshLicense, addToast } = useApp();
  const [licenseKey, setLicenseKey] = useState('');
  const [activating, setActivating] = useState(false);

  const handleActivate = async (e) => {
    e.preventDefault();
    setActivating(true);
    try {
      await licenseRepository.activateLicense(licenseKey);
      await refreshLicense();
      setLicenseKey('');
      addToast('License activated successfully!', 'success');
    } catch (err) {
      addToast(err.message || 'License activation failed.', 'error');
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">License Management</h2>
        <p className="text-sm text-slate-500">
          Offline Ed25519 cryptographically signed license verification
        </p>
      </div>

      {/* Status Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`p-3 rounded-xl ${
                isRestricted
                  ? 'bg-red-50 text-red-600'
                  : license.status === LICENSE_STATUS.EXPIRING_SOON
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              {isRestricted ? (
                <AlertTriangle className="w-6 h-6" />
              ) : (
                <ShieldCheck className="w-6 h-6" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {license.licensee || 'Evaluation Trial'}
              </h3>
              <p className="text-xs text-slate-500">
                Plan: <strong>{license.plan || 'Trial'}</strong> • License ID:{' '}
                <span className="font-mono">{license.licenseId || 'TRIAL-LOCAL'}</span>
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 text-xs font-bold uppercase rounded-full ${
              isRestricted
                ? 'bg-red-100 text-red-700'
                : license.status === LICENSE_STATUS.EXPIRING_SOON
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {license.status}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-100">
            <p className="text-xs text-slate-500">Expires On</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">
              {license.expiresAt === null
                ? 'Never (Lifetime)'
                : formatDateTime(license.expiresAt)}
            </p>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-100">
            <p className="text-xs text-slate-500">Days Remaining</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">
              {license.expiresAt === null
                ? 'Unlimited'
                : `${license.daysRemaining ?? 0} day(s)`}
            </p>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-100">
            <p className="text-xs text-slate-500">Operational Mode</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">
              {isRestricted ? 'Restricted (Read-Only)' : 'Full Access'}
            </p>
          </div>
        </div>

        {/* Transparent Licensing Disclosure */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs text-slate-600 space-y-1.5">
          <p className="font-semibold text-slate-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Data Protection Guarantee
          </p>
          <p>
            When a license expires, the application enters <strong>Restricted Mode</strong>:
            creating or editing bookings, halls, customers, and payments is paused until
            renewed. Your existing customer, booking, and payment records are{' '}
            <strong>never deleted or modified</strong>, and full read access, reports,
            and database backups remain available.
          </p>
        </div>
      </div>

      {/* Activate / Renew */}
      <form
        onSubmit={handleActivate}
        className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-brand-600" />
          <h3 className="text-base font-semibold text-slate-900">
            Activate or Renew Signed License
          </h3>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Signed License Key (EHBS-1.payload.signature)
          </label>
          <textarea
            rows={3}
            required
            value={licenseKey}
            onChange={(e) => setLicenseKey(e.target.value)}
            placeholder="Paste your signed EHBS-1.... license key here"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
          />
        </div>
        <button
          type="submit"
          disabled={activating}
          className="px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg"
        >
          {activating ? 'Verifying Signature...' : 'Activate License'}
        </button>
      </form>
    </div>
  );
}

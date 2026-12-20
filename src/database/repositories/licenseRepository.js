import { db, ensureDatabaseSeeded } from '../db';
import { LICENSE_STATUS, EXPIRY_WARNING_DAYS } from '@shared/constants';

function getLicenseBridge(bridge) {
  if (bridge) return bridge;
  if (typeof window !== 'undefined' && window.electronAPI?.license) {
    return window.electronAPI.license;
  }
  return null;
}

export const licenseRepository = {
  async getCurrentLicense(bridge) {
    await ensureDatabaseSeeded();
    const records = await db.licenses.orderBy('id').reverse().toArray();
    const latest = records[0];
    if (!latest) {
      return {
        status: LICENSE_STATUS.EXPIRED,
        restrictedMode: true,
        daysRemaining: 0,
        licensee: 'Unlicensed',
        plan: 'None',
      };
    }

    const nowMs = Date.now();
    // If it's a signed license key, re-verify via Electron Main Process crypto
    if (latest.licenseKey) {
      const licenseBridge = getLicenseBridge(bridge);
      if (licenseBridge) {
        const verified = await licenseBridge.verify(latest.licenseKey);
        if (verified.valid) {
          return {
            ...latest,
            ...verified.payload,
            status: verified.status,
            restrictedMode: Boolean(verified.restrictedMode),
            daysRemaining: verified.daysRemaining,
          };
        }
        return {
          ...latest,
          status: LICENSE_STATUS.INVALID,
          restrictedMode: true,
          daysRemaining: 0,
          error: verified.error,
        };
      }
    }

    // Trial license evaluation
    const expiresMs = new Date(latest.expiresAt).getTime();
    const daysRemaining = Math.max(
      0,
      Math.ceil((expiresMs - nowMs) / (1000 * 60 * 60 * 24))
    );

    if (expiresMs <= nowMs) {
      return {
        ...latest,
        status: LICENSE_STATUS.EXPIRED,
        restrictedMode: true,
        daysRemaining: 0,
      };
    }

    if (daysRemaining <= EXPIRY_WARNING_DAYS) {
      return {
        ...latest,
        status: LICENSE_STATUS.EXPIRING_SOON,
        restrictedMode: false,
        daysRemaining,
      };
    }

    return {
      ...latest,
      status: LICENSE_STATUS.TRIAL,
      restrictedMode: false,
      daysRemaining,
    };
  },

  async activateLicense(licenseKey, bridge) {
    await ensureDatabaseSeeded();
    const licenseBridge = getLicenseBridge(bridge);
    if (!licenseBridge) {
      throw new Error('License verification bridge is unavailable.');
    }

    const verified = await licenseBridge.verify(licenseKey);
    if (!verified.valid) {
      throw new Error(verified.error || 'Invalid license key.');
    }

    const { payload } = verified;
    const now = new Date().toISOString();

    await db.transaction('rw', db.licenses, async () => {
      const existing = await db.licenses
        .where('licenseId')
        .equals(payload.licenseId)
        .first();

      const record = {
        licenseId: payload.licenseId,
        licensee: payload.licensee,
        plan: payload.plan || 'Pro',
        status: verified.status,
        licenseKey: licenseKey.trim(),
        issuedAt: payload.issuedAt,
        expiresAt: payload.expiresAt,
        maxHalls: payload.maxHalls || 10,
        activatedAt: now,
      };

      if (existing) {
        await db.licenses.update(existing.id, record);
      } else {
        await db.licenses.add(record);
      }
    });

    return this.getCurrentLicense(bridge);
  },
};

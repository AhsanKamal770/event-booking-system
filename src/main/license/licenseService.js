const crypto = require('crypto');
const { LICENSE_PUBLIC_KEY_PEM } = require('./publicKey');
const { LICENSE_STATUS, EXPIRY_WARNING_DAYS } = require('../../shared/constants');

function verifySignedLicense(licenseKey, nowDate = new Date()) {
  if (typeof licenseKey !== 'string') {
    return { valid: false, status: LICENSE_STATUS.INVALID, error: 'License key must be a string.' };
  }
  const trimmed = licenseKey.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'EHBS-1') {
    return {
      valid: false,
      status: LICENSE_STATUS.INVALID,
      error: 'Invalid license format. Expected EHBS-1.<payload>.<signature>.',
    };
  }

  const [, payloadB64, sigB64] = parts;
  try {
    const isSigValid = crypto.verify(
      null,
      Buffer.from(payloadB64, 'utf8'),
      LICENSE_PUBLIC_KEY_PEM,
      Buffer.from(sigB64, 'base64url')
    );

    if (!isSigValid) {
      return {
        valid: false,
        status: LICENSE_STATUS.INVALID,
        error: 'Cryptographic signature verification failed.',
      };
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload.licenseId || !payload.licensee) {
      return {
        valid: false,
        status: LICENSE_STATUS.INVALID,
        error: 'License payload is missing required fields.',
      };
    }

    // Lifetime license: expiresAt === null never expires or enters restricted mode
    if (payload.expiresAt === null) {
      return {
        valid: true,
        status: LICENSE_STATUS.ACTIVE,
        restrictedMode: false,
        isLifetime: true,
        daysRemaining: null,
        payload,
      };
    }

    if (!payload.expiresAt) {
      return {
        valid: false,
        status: LICENSE_STATUS.INVALID,
        error: 'License payload is missing expiration date.',
      };
    }

    const expiresAtMs = new Date(payload.expiresAt).getTime();
    if (Number.isNaN(expiresAtMs)) {
      return {
        valid: false,
        status: LICENSE_STATUS.INVALID,
        error: 'Invalid license expiration date.',
      };
    }

    const nowMs = nowDate.getTime();
    const msRemaining = expiresAtMs - nowMs;
    const daysRemaining = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));

    if (msRemaining <= 0) {
      return {
        valid: true,
        status: LICENSE_STATUS.EXPIRED,
        restrictedMode: true,
        daysRemaining: 0,
        payload,
        error: 'License has expired. Application is in restricted read-only mode.',
      };
    }

    if (daysRemaining <= EXPIRY_WARNING_DAYS) {
      return {
        valid: true,
        status: LICENSE_STATUS.EXPIRING_SOON,
        restrictedMode: false,
        daysRemaining,
        payload,
      };
    }

    return {
      valid: true,
      status: LICENSE_STATUS.ACTIVE,
      restrictedMode: false,
      daysRemaining,
      payload,
    };
  } catch (err) {
    return {
      valid: false,
      status: LICENSE_STATUS.INVALID,
      error: `License verification error: ${err.message}`,
    };
  }
}

module.exports = {
  verifySignedLicense,
};

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');

const EPHEMERAL_SECRET = crypto.randomBytes(32);
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days for remembered session

let activeSession = null;

function getSessionFilePath() {
  return path.join(app.getPath('userData'), 'session.dat');
}

function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

function signToken(payload) {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', EPHEMERAL_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', EPHEMERAL_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload.expiresAt || Date.now() > payload.expiresAt) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function createSession(user, rememberMe = false) {
  if (!user || !user.id || !user.username) {
    throw new Error('Invalid user for session creation.');
  }
  const payload = {
    userId: user.id,
    username: user.username,
    fullName: user.fullName || user.username,
    role: user.role || 'owner',
    issuedAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  const token = signToken(payload);
  activeSession = { token, user: payload };

  const sessionPath = getSessionFilePath();
  if (rememberMe) {
    try {
      const data = JSON.stringify({
        userId: user.id,
        username: user.username,
        fullName: user.fullName || user.username,
        role: user.role || 'owner',
        expiresAt: payload.expiresAt,
      });
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        const encrypted = safeStorage.encryptString(data);
        fs.writeFileSync(sessionPath, encrypted);
      }
    } catch {
      // Non-fatal: remember-me persistence is best-effort
    }
  } else if (fs.existsSync(sessionPath)) {
    try {
      fs.unlinkSync(sessionPath);
    } catch {
      // ignore
    }
  }

  return { token, user: payload };
}

function getActiveSession() {
  if (activeSession && verifyToken(activeSession.token)) {
    return activeSession;
  }
  return null;
}

function getRememberedSession() {
  const sessionPath = getSessionFilePath();
  if (!fs.existsSync(sessionPath)) return null;
  try {
    if (!safeStorage || !safeStorage.isEncryptionAvailable()) return null;
    const encrypted = fs.readFileSync(sessionPath);
    const decrypted = safeStorage.decryptString(encrypted);
    const data = JSON.parse(decrypted);
    if (!data.expiresAt || Date.now() > data.expiresAt) {
      fs.unlinkSync(sessionPath);
      return null;
    }
    const token = signToken({
      userId: data.userId,
      username: data.username,
      fullName: data.fullName,
      role: data.role,
      issuedAt: Date.now(),
      expiresAt: data.expiresAt,
    });
    activeSession = { token, user: data };
    return activeSession;
  } catch {
    return null;
  }
}

function clearSession() {
  activeSession = null;
  const sessionPath = getSessionFilePath();
  if (fs.existsSync(sessionPath)) {
    try {
      fs.unlinkSync(sessionPath);
    } catch {
      // ignore
    }
  }
  return true;
}

module.exports = {
  hashPassword,
  verifyPassword,
  createSession,
  verifyToken,
  getActiveSession,
  getRememberedSession,
  clearSession,
};

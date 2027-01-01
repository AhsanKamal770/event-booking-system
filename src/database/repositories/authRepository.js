import { db, ensureDatabaseSeeded } from '../db';
import { validatePasswordStrength } from '@shared/validators';

const BROWSER_SESSION_KEY = 'ehbs_browser_session';

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function createBrowserAuthBridge() {
  return {
    async hashPassword(password) {
      const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      const hash = await sha256Hex(`${salt}:${password}`);
      return `web:${salt}:${hash}`;
    },
    async verifyPassword(password, storedHash) {
      if (!storedHash || !storedHash.startsWith('web:')) return false;
      const [, salt, hash] = storedHash.split(':');
      const check = await sha256Hex(`${salt}:${password}`);
      return check === hash;
    },
    async createSession(user, rememberMe = false) {
      const session = {
        token: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        rememberMe: Boolean(rememberMe),
        user: {
          userId: user.id,
          username: user.username,
          fullName: user.fullName,
          role: user.role,
        },
        createdAt: new Date().toISOString(),
      };
      const target = rememberMe ? localStorage : sessionStorage;
      target.setItem(BROWSER_SESSION_KEY, JSON.stringify(session));
      return session;
    },
    async getSession() {
      const raw =
        sessionStorage.getItem(BROWSER_SESSION_KEY) ||
        localStorage.getItem(BROWSER_SESSION_KEY);
      if (!raw) return null;
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    },
    async clearSession() {
      sessionStorage.removeItem(BROWSER_SESSION_KEY);
      localStorage.removeItem(BROWSER_SESSION_KEY);
      return true;
    },
  };
}

function getAuthBridge(bridge) {
  if (bridge) return bridge;
  if (typeof window !== 'undefined' && window.electronAPI?.auth) {
    return window.electronAPI.auth;
  }
  if (typeof window !== 'undefined' && typeof crypto !== 'undefined' && crypto.subtle) {
    return createBrowserAuthBridge();
  }
  throw new Error('Electron authentication bridge is unavailable.');
}

export const authRepository = {
  async hasOwnerAccount() {
    await ensureDatabaseSeeded();
    const count = await db.users.count();
    return count > 0;
  },

  async registerOwner({ username, fullName, password }, bridge) {
    await ensureDatabaseSeeded();
    const cleanUsername = (username || '').trim().toLowerCase();
    const cleanFullName = (fullName || '').trim();

    if (!cleanUsername || cleanUsername.length < 3) {
      throw new Error('Username must be at least 3 characters.');
    }
    if (!cleanFullName || cleanFullName.length < 2) {
      throw new Error('Full name is required.');
    }
    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      throw new Error(pwCheck.errors.join(' '));
    }

    const existingCount = await db.users.count();
    if (existingCount > 0) {
      throw new Error('Owner account already exists. Please sign in.');
    }

    const authBridge = getAuthBridge(bridge);
    const passwordHash = await authBridge.hashPassword(password);
    const now = new Date().toISOString();

    const id = await db.users.add({
      username: cleanUsername,
      fullName: cleanFullName,
      role: 'owner',
      passwordHash,
      createdAt: now,
      updatedAt: now,
    });

    const user = { id, username: cleanUsername, fullName: cleanFullName, role: 'owner' };
    const session = await authBridge.createSession(user, false);
    return session;
  },

  async login({ username, password, rememberMe = false }, bridge) {
    await ensureDatabaseSeeded();
    const cleanUsername = (username || '').trim().toLowerCase();
    if (!cleanUsername || !password) {
      throw new Error('Username and password are required.');
    }

    const user = await db.users.where('username').equals(cleanUsername).first();
    if (!user) {
      throw new Error('Invalid username or password.');
    }

    const authBridge = getAuthBridge(bridge);
    const isValid = await authBridge.verifyPassword(password, user.passwordHash);
    if (!isValid) {
      throw new Error('Invalid username or password.');
    }

    const session = await authBridge.createSession(
      {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
      },
      rememberMe
    );

    await db.users.update(user.id, { lastLoginAt: new Date().toISOString() });
    return session;
  },

  async restoreSession(bridge) {
    await ensureDatabaseSeeded();
    const authBridge = getAuthBridge(bridge);
    const session = await authBridge.getSession();
    if (!session || !session.user) return null;

    const user = await db.users.get(session.user.userId);
    if (!user) {
      await authBridge.clearSession();
      return null;
    }
    return session;
  },

  async changePassword({ userId, currentPassword, newPassword }, bridge) {
    await ensureDatabaseSeeded();
    const user = await db.users.get(Number(userId));
    if (!user) {
      throw new Error('User account not found.');
    }

    const authBridge = getAuthBridge(bridge);
    const matches = await authBridge.verifyPassword(currentPassword, user.passwordHash);
    if (!matches) {
      throw new Error('Current password is incorrect.');
    }

    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      throw new Error(pwCheck.errors.join(' '));
    }

    const newHash = await authBridge.hashPassword(newPassword);
    await db.users.update(user.id, {
      passwordHash: newHash,
      updatedAt: new Date().toISOString(),
    });
    return true;
  },

  async logout(bridge) {
    const authBridge = getAuthBridge(bridge);
    return authBridge.clearSession();
  },
};

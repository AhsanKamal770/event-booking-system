import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  authRepository,
  settingsRepository,
  licenseRepository,
} from '@database';
import { DEFAULT_SETTINGS, LICENSE_STATUS } from '@shared/constants';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [loading, setLoading] = useState(true);
  const [hasOwner, setHasOwner] = useState(false);
  const [session, setSession] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [license, setLicense] = useState({
    status: LICENSE_STATUS.TRIAL,
    restrictedMode: false,
    daysRemaining: 14,
  });
  const [appInfo, setAppInfo] = useState({ version: '1.0.0', name: 'Event Hall Booking System' });
  const [updateStatus, setUpdateStatus] = useState({
    state: 'idle',
    currentVersion: '1.0.0',
    availableVersion: null,
    progress: 0,
    message: 'Ready to check for updates.',
  });
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshSettings = useCallback(async () => {
    const data = await settingsRepository.getAllSettings();
    setSettings(data);
    return data;
  }, []);

  const refreshLicense = useCallback(async () => {
    const lic = await licenseRepository.getCurrentLicense();
    setLicense(lic);
    return lic;
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      setLoading(true);
      const ownerExists = await authRepository.hasOwnerAccount();
      setHasOwner(ownerExists);

      if (ownerExists) {
        const restored = await authRepository.restoreSession();
        if (restored) {
          setSession(restored);
        }
      }

      await Promise.all([refreshSettings(), refreshLicense()]);

      if (window.electronAPI?.app) {
        const info = await window.electronAPI.app.getInfo();
        setAppInfo(info);
      }
      if (window.electronAPI?.updates) {
        const st = await window.electronAPI.updates.getStatus();
        setUpdateStatus(st);
      }
    } catch (err) {
      addToast(err.message || 'Failed to initialize application.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, refreshLicense, refreshSettings]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!window.electronAPI?.updates?.onStatus) return undefined;
    return window.electronAPI.updates.onStatus((status) => {
      setUpdateStatus(status);
    });
  }, []);

  const registerOwner = async (data) => {
    const newSession = await authRepository.registerOwner(data);
    setHasOwner(true);
    setSession(newSession);
    addToast('Owner account created. Welcome!', 'success');
    return newSession;
  };

  const login = async (data) => {
    const newSession = await authRepository.login(data);
    setSession(newSession);
    addToast(`Welcome back, ${newSession.user.fullName}!`, 'success');
    return newSession;
  };

  const logout = async () => {
    await authRepository.logout();
    setSession(null);
    addToast('Signed out successfully.', 'info');
  };

  return (
    <AppContext.Provider
      value={{
        loading,
        hasOwner,
        session,
        settings,
        license,
        isRestricted: Boolean(license?.restrictedMode),
        appInfo,
        updateStatus,
        toasts,
        addToast,
        removeToast,
        refreshSettings,
        refreshLicense,
        bootstrap,
        registerOwner,
        login,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

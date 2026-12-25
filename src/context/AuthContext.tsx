import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredSession, setStoredSession, setUnauthorizedListener } from '../services/api';
import type { AuthSession, User } from '../types';

interface AuthContextValue {
  user: User | null;
  session: AuthSession | null;
  expiredMessage: string | null;
  clearExpiredMessage: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: (reason?: string) => void;
  simulateSessionExpiry: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<AuthSession | null>(() => {
    const stored = getStoredSession();
    if (stored && Date.now() > stored.expiresAt) {
      setStoredSession(null);
      return null;
    }
    return stored;
  });
  const [expiredMessage, setExpiredMessage] = useState<string | null>(null);

  const logout = useCallback((reason?: string) => {
    setStoredSession(null);
    setSession(null);
    if (reason) {
      setExpiredMessage(reason);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedListener((message) => {
      logout(message || 'Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');
    });
    return () => setUnauthorizedListener(null);
  }, [logout]);

  // Periodic local expiry check
  useEffect(() => {
    if (!session) return;
    const timer = window.setInterval(() => {
      if (Date.now() > session.expiresAt) {
        logout('Session หมดอายุ กรุณาเข้าสู่ระบบใหม่');
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [session, logout]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email, password });
    setStoredSession(res);
    setSession(res);
    setExpiredMessage(null);
  }, []);

  const simulateSessionExpiry = useCallback(async () => {
    try {
      await api.expireSession();
    } catch {
      // ignore
    }
    // Trigger an authenticated call to prove 401 redirects to /login
    try {
      await api.listPages({ page: 1, limit: 1 });
    } catch {
      // Unauthorized listener handles logout & banner
    }
  }, []);

  const clearExpiredMessage = useCallback(() => setExpiredMessage(null), []);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        expiredMessage,
        clearExpiredMessage,
        login,
        logout,
        simulateSessionExpiry,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

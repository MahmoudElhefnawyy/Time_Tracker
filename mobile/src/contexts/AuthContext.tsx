import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  api,
  clearStoredToken,
  decodeJwtExpMs,
  getStoredToken,
  saveStoredToken,
  setOnUnauthorized,
} from '../lib/api';
import type { Profile } from '../types/models';

interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const expiryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearExpiryTimer = () => {
    if (expiryTimerRef.current) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
  };

  const signOut = useCallback(async () => {
    clearExpiryTimer();
    await clearStoredToken();
    setUser(null);
  }, []);

  const scheduleAutoLogout = useCallback(
    (token: string) => {
      clearExpiryTimer();
      const expMs = decodeJwtExpMs(token);
      if (!expMs) return;
      const msUntilExpiry = expMs - Date.now();
      if (msUntilExpiry <= 0) {
        void signOut();
        return;
      }
      // Cap setTimeout delay at 24 days to avoid 32-bit overflow
      const safeDelay = Math.min(msUntilExpiry, 2147483647);
      expiryTimerRef.current = setTimeout(() => {
        void signOut();
      }, safeDelay);
    },
    [signOut]
  );

  useEffect(() => {
    setOnUnauthorized(() => {
      clearExpiryTimer();
      setUser(null);
    });
    return () => setOnUnauthorized(null);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const token = await getStoredToken();
      if (!token) {
        setUser(null);
        return;
      }
      scheduleAutoLogout(token);
      const res = await api.getMe();
      setUser(res.user);
    } catch {
      await clearStoredToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [scheduleAutoLogout]);

  useEffect(() => {
    void bootstrap();
    return () => clearExpiryTimer();
  }, [bootstrap]);

  const signIn = async (email: string, password: string) => {
    const res = await api.login(email, password);
    await saveStoredToken(res.access_token);
    scheduleAutoLogout(res.access_token);
    setUser(res.user);
  };

  const register = async (name: string, email: string, password: string): Promise<string | null> => {
    const res = await api.register(name, email, password);
    if (res.access_token) {
      await saveStoredToken(res.access_token);
      scheduleAutoLogout(res.access_token);
      setUser(res.user);
      return null;
    }
    return res.message;
  };

  const refreshUser = async () => {
    const res = await api.getMe();
    setUser(res.user);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, register, signOut, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types';

interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAuthorizedProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const me = await api.getMe();
      if (me.user.role !== 'admin' && me.user.role !== 'manager') {
        await supabase.auth.signOut();
        setUser(null);
        throw new Error('Admin or manager access is required for the web dashboard.');
      }
      setUser(me.user);
    } catch (err) {
      setUser(null);
      console.error('Auth verification error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuthorizedProfile();
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUser(null);
        setLoading(false);
      }
    });
    return () => subscription.subscription.unsubscribe();
  }, [loadAuthorizedProfile]);

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      throw new Error(error?.message || 'Invalid credentials');
    }

    const me = await api.getMe();
    if (me.user.role !== 'admin' && me.user.role !== 'manager') {
      await supabase.auth.signOut();
      throw new Error('Access denied: only admin or manager accounts can sign in here.');
    }
    setUser(me.user);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

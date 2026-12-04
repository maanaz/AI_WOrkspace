import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, authApi, getStoredToken, setStoredToken } from '../services/api';
import type { UserProfile, Workspace } from '../types';

interface AuthContextValue {
  profile: UserProfile | null;
  workspace: Workspace | null;
  loading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<{ needsEmailConfirm: boolean }>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  updateQuotaUsed: (used: number) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setProfile(null);
      setWorkspace(null);
      setLoading(false);
      return;
    }

    try {
      const data = await authApi.me();
      setProfile(data.profile);
      setWorkspace(data.workspace);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStoredToken(null);
        setProfile(null);
        setWorkspace(null);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load session');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = async (email: string, password: string) => {
    const res = await authApi.login(email, password);
    if (!res.access_token) {
      throw new Error('Authentication did not return an access token.');
    }
    setStoredToken(res.access_token);
    await refreshSession();
  };

  const register = async (email: string, password: string, fullName: string) => {
    const res = await authApi.register(email, password, fullName);
    if (res.session_available && res.access_token) {
      setStoredToken(res.access_token);
      await refreshSession();
      return { needsEmailConfirm: false };
    }
    return { needsEmailConfirm: true };
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session regardless of server response
    } finally {
      setStoredToken(null);
      setProfile(null);
      setWorkspace(null);
    }
  };

  const updateQuotaUsed = useCallback((used: number) => {
    setProfile((prev) => (prev ? { ...prev, daily_message_count: used } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        profile,
        workspace,
        loading,
        error,
        isAuthenticated: Boolean(profile),
        login,
        register,
        logout,
        refreshSession,
        updateQuotaUsed,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

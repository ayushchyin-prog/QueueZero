import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient, getAccessToken, setAccessToken } from '../api/client';
import { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  adminLogin: (username: string, password: string) => Promise<User>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    rollNumber: string;
    department: string;
    year: number;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    try {
      if (!getAccessToken()) {
        setUser(null);
        return;
      }
      const res = await apiClient.get('/auth/me');
      setUser(res.data.data);
    } catch {
      setUser(null);
      setAccessToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUser();
  }, [loadUser]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await apiClient.post('/auth/login', { email, password });
    const { user: u, accessToken, refreshToken } = res.data.data;
    setAccessToken(accessToken);
    if (refreshToken) localStorage.setItem('sc_refresh_token', refreshToken);
    setUser(u);
    return u;
  };

  const adminLogin = async (username: string, password: string): Promise<User> => {
    const res = await apiClient.post('/auth/admin-login', { username, password });
    const { user: u, accessToken, refreshToken } = res.data.data;
    setAccessToken(accessToken);
    if (refreshToken) localStorage.setItem('sc_refresh_token', refreshToken);
    setUser(u);
    return u;
  };

  const register = async (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    rollNumber: string;
    department: string;
    year: number;
  }): Promise<void> => {
    await apiClient.post('/auth/register', payload);
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem('sc_refresh_token');
      await apiClient.post('/auth/logout', { refreshToken });
    } catch {
      // ignore
    } finally {
      setAccessToken(null);
      localStorage.removeItem('sc_refresh_token');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, adminLogin, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

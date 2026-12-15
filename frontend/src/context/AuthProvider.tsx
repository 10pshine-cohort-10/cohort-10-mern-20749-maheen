import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as authApi from '../api/auth';
import type { User } from '../types/user';
import { AuthContext, type AuthContextValue } from './authContext';

interface AuthProviderProps {
  children: ReactNode;
}

// keeps track of who is logged in, for the whole app
export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  // the login cookie is httpOnly, so javascript can't read it. ask the backend who we are instead
  useEffect(() => {
    let active = true;
    async function loadUser(): Promise<void> {
      try {
        const current = await authApi.getCurrentUser();
        if (active) setUser(current);
      } catch {
        // 401 here just means nobody is logged in
        if (active) setUser(null);
      } finally {
        if (active) setChecking(false);
      }
    }
    void loadUser();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setUser(await authApi.login(email, password));
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    setUser(await authApi.signup(name, email, password));
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      // forget the user here even if the request failed, so the screen matches what they asked for
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, checking, login, signup, logout }),
    [user, checking, login, signup, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

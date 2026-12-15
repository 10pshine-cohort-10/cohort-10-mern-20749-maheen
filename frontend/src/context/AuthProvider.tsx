import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as authApi from '../api/auth';
import { ApiError } from '../api/client';
import type { User } from '../types/user';
import { AuthContext, type AuthContextValue, type SessionStatus } from './authContext';

interface AuthProviderProps {
  children: ReactNode;
}

// keeps track of who is logged in, for the whole app
export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<SessionStatus>('checking');
  // goes up every time the logged in user changes, so a slow /me answer from before can't undo it
  const version = useRef(0);

  // the login cookie is httpOnly, so javascript can't read it. ask the backend who we are instead
  const checkSession = useCallback((): Promise<void> => {
    const mine = ++version.current;
    return authApi.getCurrentUser().then(
      (current) => {
        if (mine !== version.current) return;
        setUser(current);
        setStatus('ready');
      },
      (err: unknown) => {
        if (mine !== version.current) return;
        if (err instanceof ApiError && err.status === 401) {
          // 401 means nobody is logged in
          setUser(null);
          setStatus('ready');
        } else {
          // server down or no internet, the cookie might still be fine
          setStatus('offline');
        }
      }
    );
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const retry = useCallback(() => {
    setStatus('checking');
    void checkSession();
  }, [checkSession]);

  const signedIn = useCallback((next: User | null) => {
    version.current++;
    setUser(next);
    setStatus('ready');
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      signedIn(await authApi.login(email, password));
    },
    [signedIn]
  );

  const signup = useCallback(
    async (name: string, email: string, password: string) => {
      signedIn(await authApi.signup(name, email, password));
    },
    [signedIn]
  );

  // only forget the user once the backend has really cleared the cookie.
  // if the request fails the error goes back to the page, so it can say so
  const logout = useCallback(async () => {
    await authApi.logout();
    signedIn(null);
  }, [signedIn]);

  const forgetUser = useCallback(() => signedIn(null), [signedIn]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, retry, login, signup, logout, forgetUser }),
    [user, status, retry, login, signup, logout, forgetUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

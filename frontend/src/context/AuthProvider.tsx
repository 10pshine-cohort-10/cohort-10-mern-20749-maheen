import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as authApi from '../api/auth';
import { ApiError, setShownUser } from '../api/client';
import type { User } from '../types/user';
import { AuthContext, type AuthContextValue, type SessionStatus } from './authContext';

const LOGOUT_WAIT_MS = 15_000;

interface AuthProviderProps {
  children: ReactNode;
}

// keeps track of who is logged in, for the whole app
export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<SessionStatus>('checking');
  // goes up every time the logged in user changes, so a slow /me answer from before can't undo it
  const version = useRef(0);
  // true while a logout request is on its way, so the account check leaves the page alone
  const leaving = useRef(false);

  // the login cookie is httpOnly, so javascript can't read it. ask the backend who we are instead
  const checkSession = useCallback((): Promise<void> => {
    const mine = ++version.current;
    return authApi.getCurrentUser().then(
      (current) => {
        if (mine !== version.current) return;
        // requests have to say the new account before the pages for it start loading
        setShownUser(current.id);
        setUser(current);
        setStatus('ready');
      },
      (err: unknown) => {
        if (mine !== version.current) return;
        if (err instanceof ApiError && err.status === 401) {
          // 401 means nobody is logged in
          setShownUser(null);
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

  const signedIn = useCallback((next: User | null) => {
    version.current++;
    setShownUser(next?.id ?? null);
    setUser(next);
    setStatus('ready');
  }, []);

  // another tab can log out or log in as someone else, and the cookie is shared between tabs.
  // so when the user comes back to this tab, check that it still shows the right account
  const userId = user?.id ?? null;
  useEffect(() => {
    function checkAccount(): void {
      if (leaving.current) return;
      const mine = ++version.current;
      authApi.getCurrentUser().then(
        (current) => {
          if (mine === version.current && current.id !== userId) signedIn(current);
        },
        (err: unknown) => {
          const loggedOut = err instanceof ApiError && err.status === 401;
          if (mine === version.current && loggedOut && userId !== null) signedIn(null);
        }
      );
    }
    // a logged out tab checks too, in case the user logged in somewhere else
    if (status !== 'ready') return;
    window.addEventListener('focus', checkAccount);
    return () => window.removeEventListener('focus', checkAccount);
  }, [userId, status, signedIn]);

  const retry = useCallback(() => {
    setStatus('checking');
    void checkSession();
  }, [checkSession]);

  const login = useCallback(
    (email: string, password: string) => authApi.login(email, password).then(signedIn),
    [signedIn]
  );

  const signup = useCallback(
    (name: string, email: string, password: string) => authApi.signup(name, email, password).then(signedIn),
    [signedIn]
  );

  // only forget the user once the backend has really cleared the cookie.
  // if the request fails the error goes back to the page, so it can say so
  const logout = useCallback(() => {
    // a focus check that started before this can't put the user back while logging out
    version.current++;
    leaving.current = true;
    // if the request never comes back, stop waiting so the focus check works again
    const giveUp = window.setTimeout(() => {
      leaving.current = false;
    }, LOGOUT_WAIT_MS);
    return authApi
      .logout()
      .then(() => signedIn(null))
      .finally(() => {
        window.clearTimeout(giveUp);
        leaving.current = false;
      });
  }, [signedIn]);

  const forgetUser = useCallback(() => signedIn(null), [signedIn]);

  // if the tab moved to another account (or logged out) while this was on its way, the answer
  // belongs to the old account and must not put it back
  const forThisSession = useCallback(
    (mine: number) => (next: User) => {
      if (mine === version.current) signedIn(next);
    },
    [signedIn]
  );

  const updateName = useCallback(
    (name: string) => authApi.updateName(name).then(forThisSession(version.current)),
    [forThisSession]
  );

  const changePassword = useCallback(
    (currentPassword: string, newPassword: string) =>
      authApi.changePassword(currentPassword, newPassword).then(forThisSession(version.current)),
    [forThisSession]
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, retry, login, signup, logout, updateName, changePassword, forgetUser }),
    [user, status, retry, login, signup, logout, updateName, changePassword, forgetUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

import { createContext } from 'react';
import type { User } from '../types/user';

// checking: the first /me request hasn't answered yet
// offline: the server couldn't be reached, so we don't know yet
export type SessionStatus = 'checking' | 'ready' | 'offline';

export interface AuthContextValue {
  user: User | null;
  status: SessionStatus;
  retry: () => void;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateName: (name: string) => Promise<void>;
  // ends the login on every other device, this one stays logged in
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  // for when the backend has already ended the session itself, like after a password reset
  forgetUser: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

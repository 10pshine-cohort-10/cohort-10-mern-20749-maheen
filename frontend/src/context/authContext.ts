import { createContext } from 'react';
import type { User } from '../types/user';

export interface AuthContextValue {
  user: User | null;
  // true until we know whether the visitor is logged in (the first /me request)
  checking: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

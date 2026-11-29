import { createContext } from 'react';
import type { api, AuthUser } from '../services/api';

export interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: Parameters<typeof api.auth.register>[0]) => Promise<AuthUser>;
  demoLogin: (role: 'TUTOR' | 'STUDENT') => Promise<AuthUser>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

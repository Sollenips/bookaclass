import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';

type AuthCtx = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  ownedStoreId: string | null;
  roleLoading: boolean;
  roleError: boolean;
  isMember: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, emailRedirectTo?: string, fullName?: string, memberLegalVersion?: string) => Promise<boolean>;
  signingOut: boolean;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthCtx | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

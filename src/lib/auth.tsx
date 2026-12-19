import { useEffect, useState, type ReactNode } from 'react';
import { authStorageKey, supabase } from '@/lib/supabase';
import { AuthContext } from '@/lib/authContext';
import type { Session } from '@supabase/supabase-js';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [role, setRole] = useState<{
    userId: string;
    isAdmin: boolean;
    ownedStoreId: string | null;
    failed: boolean;
  } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
    });

    const handleSessionRemoved = (event: StorageEvent) => {
      if (event.key === authStorageKey && event.newValue === null) setSession(null);
    };
    window.addEventListener('storage', handleSessionRemoved);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener('storage', handleSessionRemoved);
    };
  }, []);

  const userId = session?.user.id ?? null;
  const currentRole = role?.userId === userId ? role : null;
  const roleLoading = Boolean(userId && !currentRole);
  const isAdmin = currentRole?.isAdmin ?? false;
  const ownedStoreId = currentRole?.ownedStoreId ?? null;
  const roleError = currentRole?.failed ?? false;
  const isMember = Boolean(userId && currentRole && !roleError && !isAdmin && !ownedStoreId);

  useEffect(() => {
    if (!userId) {
      setRole(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const [adminRes, ownerRes] = await Promise.all([
          supabase.from('app_admins').select('user_id').eq('user_id', userId).maybeSingle(),
          supabase.from('store_owners').select('store_id').eq('user_id', userId).limit(1).maybeSingle(),
        ]);
        if (cancelled) return;
        const admin = !adminRes.error && Boolean(adminRes.data);
        const storeId = ownerRes.error ? null : ownerRes.data?.store_id ?? null;
        setRole({
          userId,
          isAdmin: admin,
          ownedStoreId: storeId,
          failed: !admin && !storeId && Boolean(adminRes.error || ownerRes.error),
        });
      } catch {
        if (!cancelled) setRole({ userId, isAdmin: false, ownedStoreId: null, failed: true });
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, emailRedirectTo?: string, fullName?: string, memberLegalVersion?: string) => {
    const metadata = fullName ? { full_name: fullName } : undefined;
    const legal = memberLegalVersion ? { member_legal_version: memberLegalVersion } : undefined;
    const { data, error } = await supabase.auth.signUp({
      email, password, options: { emailRedirectTo, data: metadata || legal ? { ...metadata, ...legal } : undefined },
    });
    if (error) throw error;
    return Boolean(data.session);
  };

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      // The SDK keeps the browser session when the server request fails.
      try {
        localStorage.removeItem(authStorageKey);
        localStorage.removeItem(`${authStorageKey}-user`);
        localStorage.removeItem(`${authStorageKey}-code-verifier`);
      } catch {
        // Storage can be unavailable in private or restricted browser contexts.
      }
    } finally {
      setSession(null);
      setRole(null);
      setSigningOut(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        isAdmin,
        ownedStoreId,
        roleLoading,
        roleError,
        isMember,
        signIn,
        signUp,
        signingOut,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

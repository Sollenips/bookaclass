import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type MemberPlan = 'free' | 'premium' | 'platinum';

export const MEMBER_PLANS = {
  free: { comparison: 2, trialSchools: 2, discountSchools: 2 },
  premium: { comparison: 4, trialSchools: 5, discountSchools: 5 },
  platinum: { comparison: Infinity, trialSchools: Infinity, discountSchools: Infinity },
} as const;

export function useMemberPlan(userId?: string): MemberPlan {
  const [result, setResult] = useState<{ userId: string; plan: MemberPlan } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase.rpc('my_member_plan').then(({ data, error }) => {
      if (active) setResult({ userId, plan: !error && (data === 'premium' || data === 'platinum') ? data : 'free' });
    });
    return () => { active = false; };
  }, [userId]);
  return userId && result?.userId === userId ? result.plan : 'free';
}

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export function useSupportUnread(role: 'owner' | 'admin', storeId?: string | null) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let active = true;
    let generation = 0;
    const refresh = async () => {
      if (role === 'owner' && !storeId) { setCount(0); return; }
      const request = ++generation;
      let query = supabase.from('school_support_threads').select('id', { count: 'exact', head: true })
        .eq(role === 'admin' ? 'admin_unread' : 'owner_unread', true);
      if (storeId) query = query.eq('store_id', storeId);
      const { count: n, error } = await query;
      if (active && request === generation && !error) setCount(n ?? 0);
    };
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30000);
    const resume = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('school-support-changed', resume);
    window.addEventListener('focus', resume);
    return () => {
      active = false; window.clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('school-support-changed', resume);
      window.removeEventListener('focus', resume);
    };
  }, [role, storeId]);
  return count;
}


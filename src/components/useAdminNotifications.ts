import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

type NoticeTab = 'bookings' | 'requests' | 'reviews' | 'waitlist' | 'studios' | 'members' | 'classes' | 'teachers';
export type AdminNoticeCounts = Record<NoticeTab, number>;
const tabs: NoticeTab[] = ['bookings', 'requests', 'reviews', 'waitlist', 'studios', 'members', 'classes', 'teachers'];
const empty: AdminNoticeCounts = { bookings: 0, requests: 0, reviews: 0, waitlist: 0, studios: 0, members: 0, classes: 0, teachers: 0 };

export function useAdminNotifications(account: string | undefined) {
  const [counts, setCounts] = useState<AdminNoticeCounts>(empty);
  const generation = useRef(0);
  const key = useCallback((tab: NoticeTab) => `bookaclass-admin-notice:${account ?? 'admin'}:${tab}`, [account]);
  const refresh = useCallback(async () => {
    if (!account) return;
    const since = (tab: NoticeTab) => {
      try {
        const saved = Number(localStorage.getItem(key(tab)));
        if (saved > 0) return new Date(saved).toISOString();
      } catch { /* storage may be unavailable */ }
      return new Date(Date.now() - 86400000).toISOString();
    };
    const head = () => ({ count: 'exact' as const, head: true });
    const request = ++generation.current;
    const results = await Promise.all([
      supabase.from('bookings').select('id', head()).eq('status', 'pending').gt('created_at', since('bookings')),
      supabase.from('pre_registrations').select('id', head()).eq('role', 'store').is('approved_at', null)
        .is('rejected_at', null).gt('created_at', since('requests')),
      supabase.from('school_reviews').select('id', head()).gt('created_at', since('reviews')),
      supabase.from('waitlist_entries').select('id', head()).eq('status', 'waiting').gt('created_at', since('waitlist')),
      supabase.from('stores').select('id', head()).gt('created_at', since('studios')),
      supabase.rpc('admin_list_members'),
      supabase.from('classes').select('id', head()).is('archived_at', null).gt('created_at', since('classes')),
      supabase.from('teachers').select('id', head()).gt('created_at', since('teachers')),
    ]);
    if (request !== generation.current) return;
    setCounts(previous => Object.fromEntries(tabs.map((tab, i) => {
      const result = results[i];
      if (result.error) return [tab, previous[tab]];
      if (tab === 'members') {
        const cutoff = Date.parse(since(tab));
        return [tab, Array.isArray(result.data) ? result.data.filter((m: { created_at: string }) => Date.parse(m.created_at) > cutoff).length : previous[tab]];
      }
      return [tab, result.count ?? 0];
    })) as AdminNoticeCounts);
  }, [account, key]);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30000);
    const resume = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', resume);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', resume); };
  }, [refresh]);
  const markSeen = useCallback((tab: string) => {
    if (!tabs.includes(tab as NoticeTab)) return;
    generation.current++;
    try { localStorage.setItem(key(tab as NoticeTab), String(Date.now())); } catch { /* storage may be unavailable */ }
    setCounts(previous => ({ ...previous, [tab]: 0 }));
  }, [key]);
  return { counts, markSeen };
}

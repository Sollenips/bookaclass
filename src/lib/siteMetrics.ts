import { useEffect, useState } from 'react';
import { readConsent, type CookieConsent } from '@/lib/classRecommendations';
import { supabase } from '@/lib/supabase';

type Metric = 'page_view' | 'session' | 'analytics_accepted' | 'analytics_declined';
const sessionKey = 'bookaclass_metrics_session';
let lastPage: string | null = null;

function productionSite() {
  return ['bookaclass.gr', 'www.bookaclass.gr'].includes(window.location.hostname);
}

function record(metric: Metric) {
  if (!productionSite()) return;
  void supabase.rpc('record_site_metric', { p_metric: metric }).then(() => {}, () => {});
}

// Only aggregate the analytics choice; no account or browser identifier is sent.
export function recordAnalyticsChoice(accepted: boolean) {
  record(accepted ? 'analytics_accepted' : 'analytics_declined');
}

export function useSiteMetrics(page: string | null) {
  const [consent, setConsent] = useState<CookieConsent | null>(readConsent);
  useEffect(() => {
    const update = () => setConsent(readConsent());
    document.addEventListener('bookaclass:consent', update);
    window.addEventListener('storage', update);
    return () => {
      document.removeEventListener('bookaclass:consent', update);
      window.removeEventListener('storage', update);
    };
  }, []);
  useEffect(() => {
    if (!consent?.analytics || !page) {
      lastPage = null;
      if (!consent?.analytics) {
        try { sessionStorage.removeItem(sessionKey); } catch { /* Storage unavailable. */ }
      }
      return;
    }
    if (!productionSite() || lastPage === page) return;
    lastPage = page;
    try {
      if (!sessionStorage.getItem(sessionKey)) {
        sessionStorage.setItem(sessionKey, '1');
        record('session');
      }
    } catch { /* Count page views without a session when storage is unavailable. */ }
    record('page_view');
  }, [consent?.analytics, page]);
}

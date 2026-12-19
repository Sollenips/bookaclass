import { lazy } from 'react';
import { Loader2 } from 'lucide-react';
import { useI18n } from '@/lib/i18nContext';

export const AdminDashboard = lazy(() =>
  import('@/components/AdminDashboard').then((module) => ({ default: module.AdminDashboard }))
);

export const StudioOwnerDashboard = lazy(() =>
  import('@/components/StudioOwnerDashboard').then((module) => ({ default: module.StudioOwnerDashboard }))
);

export function PanelLoading() {
  const { t } = useI18n();
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-stone-600">
      <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
      {t('student.loading')}
    </div>
  );
}

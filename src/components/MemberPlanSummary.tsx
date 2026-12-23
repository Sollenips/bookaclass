import { LockKeyhole, Sparkles } from 'lucide-react';
import { MEMBER_PLANS, type MemberPlan } from '@/lib/memberPlans';
import { useI18n } from '@/lib/i18nContext';

export function MemberPlanSummary({ plan }: { plan: MemberPlan }) {
  const { lang } = useI18n();
  const el = lang === 'el';
  return (
    <details className="rounded-2xl border border-teal-200 bg-white p-4">
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-teal-900">
        <Sparkles className="h-5 w-5" aria-hidden="true" />
        {el ? 'Το πακέτο μου' : 'My plan'} · {plan === 'free' ? (el ? 'Δωρεάν' : 'Free') : plan === 'premium' ? 'Premium' : 'Platinum'}
      </summary>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(['free', 'premium'] as const).map(item => (
          <section key={item} className="rounded-xl border border-teal-100 bg-teal-50/50 p-4">
            <h3 className="flex items-center gap-2 font-bold">
              {item === 'free' ? (el ? 'Δωρεάν μέλος' : 'Free member') : 'Premium'}
              {item === 'premium' && plan === 'free' && <LockKeyhole className="h-4 w-4" aria-hidden="true" />}
            </h3>
            <ul className="mt-2 space-y-1 text-sm">
              <li>{el ? 'Σύγκριση σχολών' : 'School comparison'} · {MEMBER_PLANS[item].comparison}</li>
              <li>{el ? 'Δωρεάν δοκιμαστικά σε σχολές' : 'Free trials at schools'} · {MEMBER_PLANS[item].trialSchools}</li>
              <li>{el ? 'Έκπτωση πρώτου μαθήματος σε σχολές' : 'First lesson discount at schools'} · {MEMBER_PLANS[item].discountSchools}</li>
            </ul>
            {item === 'premium' && plan === 'free' && <p className="mt-2 text-xs text-stone-600">{el ? 'Σύντομα' : 'Coming soon'}</p>}
          </section>
        ))}
      </div>
    </details>
  );
}

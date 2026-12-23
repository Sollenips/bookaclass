import { BookingQr } from '@/components/BookingCheckIn';
import { packageLabel, packagePrice, packagesForAge } from '@/lib/monthlyPackages';
import { isClassFull } from '@/lib/availability';
import { localizeLessonCost, parseLessonCost } from '@/lib/listingForm';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, AlertCircle, CheckCircle2, Home, Info } from 'lucide-react';
import { supabase, type ClassItem, type ClassSlot, type RequestKind } from '@/lib/supabase';
import { useI18n } from '@/lib/i18nContext';
import { useAuth } from '@/lib/authContext';
import { PrivacyPolicyDialog } from '@/components/PrivacyPolicyDialog';

type Props = {
  cls: ClassItem;
  kind: RequestKind;
  onBack: () => void;
  onDone: () => void;
  onOpenStudentAccount?: () => void;
};

const DAYS_AHEAD = 28;

type SlotOption = { value: string; label: string };

const pad = (n: number) => String(n).padStart(2, '0');

// Builds the real, bookable date+time options from the weekly slots the admin configured
function buildOptions(slots: ClassSlot[], locale: string): SlotOption[] {
  const out: SlotOption[] = [];
  const now = new Date();
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const isoDow = d.getDay() === 0 ? 7 : d.getDay();
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const dayLabel = d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
    slots
      .filter((s) => s.weekday === isoDow)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
      .forEach((s) => {
        const time = s.start_time.slice(0, 5);
        const [h, m] = time.split(':').map(Number);
        if (i === 0 && (h < now.getHours() || (h === now.getHours() && m <= now.getMinutes()))) return;
        out.push({ value: `${date}|${time}`, label: `${dayLabel} — ${time}` });
      });
  }
  return out;
}

export function RequestForm({ cls, kind, onBack, onDone, onOpenStudentAccount }: Props) {
  const { t, lang, tArea } = useI18n();
  const isTrial = kind === 'trial';
  const demo = import.meta.env.DEV && !isTrial && new URLSearchParams(window.location.search).get('paymentDemo') === '1';
  const el = lang === 'el';
  const [checkout, setCheckout] = useState<{ amount: number; label: string; expiresAt: number } | null>(null);
  const [demoPaid, setDemoPaid] = useState(false);
  const [demoPaymentOpen, setDemoPaymentOpen] = useState(false);
  const { user, session } = useAuth();
  const [trialReceipt, setTrialReceipt] = useState<{ code: string; bookingId?: string; emailSent: boolean } | null>(null);
  const [packageChoice, setPackageChoice] = useState('');
  const [studentName, setStudentName] = useState('');
  const [age, setAge] = useState('');
  const [guardian, setGuardian] = useState('');
  const [email, setEmail] = useState(() => isTrial ? user?.email ?? '' : '');
  const [phone, setPhone] = useState('');
  const [slot, setSlot] = useState('');
  const [consent, setConsent] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [slots, setSlots] = useState<ClassSlot[] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isTrial) return;
    let cancelled = false;
    supabase
      .from('class_slots')
      .select('*')
      .eq('class_id', cls.id)
      .then(({ data }) => {
        if (!cancelled) setSlots((data as ClassSlot[]) ?? []);
      });
    return () => {
      cancelled = true;
    };
  }, [cls.id, isTrial]);

  const options = useMemo(
    () => (slots ? buildOptions(slots, lang === 'el' ? 'el-GR' : 'en-GB') : []),
    [slots, lang]
  );

  const ageNum = parseInt(age, 10);
  const isMinor = !isNaN(ageNum) && ageNum < 18;
  const price = Number(cls.price_eur);
  const packages = cls.monthly_packages ?? {};
  const packageKeys = packagesForAge(packages, ageNum);
  const hasPackages = !isTrial && Object.keys(packages).length > 0;
  const selectedPackage = packageKeys.find((key) => key === packageChoice);

  const cost = parseLessonCost(cls.schedule_display_cost || cls.schedule_cost || String(price));
  const demoBasePrice = cost.unit === 'legacy' ? Number.NaN : Number(cost.amount.replace(',', '.'));
  const [demoOffer, setDemoOffer] = useState<'class' | 'package'>(() =>
    cost.unit === 'class' && demoBasePrice > 0 ? 'class' : 'package');
  const usePackage = hasPackages && (!demo || demoOffer === 'package');
  const canChooseOffer = demo && hasPackages && cost.unit === 'class' && demoBasePrice > 0;
  const demoTotal = usePackage && selectedPackage ? packages[selectedPackage]! : demoBasePrice;

  useEffect(() => {
    if (!checkout || demoPaid) return;
    const timeout = window.setTimeout(() => {
      setCheckout(null);
      setError(el ? 'Ο χρόνος της δοκιμαστικής πληρωμής έληξε.' : 'The test payment expired.');
    }, Math.max(0, checkout.expiresAt - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [checkout, demoPaid, el]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (studentName.trim().split(/\s+/).length < 2) return setError(t('req.errName'));
    if (isNaN(ageNum) || ageNum < 0) return setError(t('booking.errorAge'));
    if (ageNum < cls.age_min) return setError(`${t('booking.errorMinAge')} ${cls.age_min}.`);
    if (cls.age_max !== null && ageNum > cls.age_max) return setError(`${t('booking.errorMaxAge')} ${cls.age_max}.`);
    if (isMinor && guardian.trim().split(/\s+/).length < 2) return setError(t('req.errName'));
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError(t('booking.errorEmail'));
    if (phone.replace(/\D/g, '').length < 6) return setError(t('req.errPhone'));
    if (isTrial && !options.some((o) => o.value === slot)) return setError(t('req.errSlot'));
    if (usePackage && !selectedPackage) return setError(t('package.choose'));
    if (!consent) return setError(t('req.errConsent'));

    if (demo) {
      if (isClassFull(cls)) return setError(t('waitlist.full'));
      if (!Number.isFinite(demoTotal) || demoTotal <= 0) {
        return setError(el ? 'Δεν υπάρχει έγκυρη τιμή για δοκιμή πληρωμής.' : 'There is no valid price to test a payment.');
      }
      setDemoPaymentOpen(false);
      setCheckout({
        amount: demoTotal,
        label: usePackage && selectedPackage ? packageLabel(selectedPackage, t)
          : cost.unit === 'month' ? (el ? 'Ένας μήνας' : 'One month') : (el ? 'Ένα μάθημα' : 'One class'),
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      return;
    }

    const [date, time] = isTrial ? slot.split('|') : [null, null];
    if (isTrial && session?.access_token && user?.email_confirmed_at) {
      if (email.trim().toLowerCase() !== user.email?.toLowerCase()) {
        setError(el ? 'Χρησιμοποίησε το επιβεβαιωμένο email του λογαριασμού σου.' : 'Use your verified account email.');
        return;
      }
      setSubmitting(true);
      try {
        const { data, error: invokeError } = await supabase.functions.invoke('book-free-trial', {
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: { class_id: cls.id, name: studentName.trim(), age: ageNum, guardian: isMinor ? guardian.trim() : null,
            email: email.trim(), phone: phone.trim(), date, time, consent, lang },
        });
        if (typeof data?.code === 'string') {
          const receipt = { code: data.code, emailSent: data.emailSent === true };
          const bookingId = typeof data.bookingId === 'string' ? data.bookingId : undefined;
          setTrialReceipt({ ...receipt, bookingId });
        } else {
          const failure = await invokeError?.context?.json?.().catch(() => null);
          setError(t(failure?.error === 'trial_school_limit' ? 'plans.trialLimit' : failure?.error === 'trial_rate_limit' ? 'req.errRateLimit'
            : failure?.error === 'duplicate' ? 'req.errDuplicate'
            : failure?.error === 'slot_unavailable' ? 'req.errSlotGone' : 'req.errGeneric'));
        }
      } catch {
        setError(t('req.errGeneric'));
      } finally {
        setSubmitting(false);
      }
      return;
    }
    setSubmitting(true);
    const { error: err } = await supabase.from('bookings').insert({
      class_id: cls.id,
      kind,
      participant_name: studentName.trim(),
      participant_age: ageNum,
      guardian_name: isMinor ? guardian.trim() : null,
      booker_name: isMinor ? guardian.trim() : studentName.trim(),
      booker_email: email.trim(),
      booker_phone: phone.trim(),
      preferred_date: date,
      preferred_time: time,
      privacy_accepted_at: new Date().toISOString(),
      notes: null,
      ...(hasPackages ? { monthly_package: selectedPackage } : {}),
    });
    setSubmitting(false);

    if (err) {
      if (err.message?.includes('booking_rate_limit')) setError(t('req.errRateLimit'));
      else if (err.code === '23505') setError(t('req.errDuplicate'));
      else if (err.message?.includes('monthly_package_')) setError(t('package.changed'));
      else if (err.message?.includes('slot_')) setError(t('req.errSlotGone'));
      else setError(t('req.errGeneric'));
      return;
    }
    onDone();
  };

  if (trialReceipt) {
    return (
      <section className="mx-auto my-6 max-w-lg rounded-2xl border border-teal-100 bg-white p-6 text-center shadow-sm">
        <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-teal-700" aria-hidden="true" />
        <h1 className="text-xl font-bold">{el ? 'Το δωρεάν δοκιμαστικό επιβεβαιώθηκε' : 'Your free trial is confirmed'}</h1>
        <p className="mt-2 text-sm text-stone-600">{cls.title} · {cls.store?.name}</p>
        <p className="text-sm text-stone-600">{options.find((option) => option.value === slot)?.label ?? slot.replace('|', ' · ')}</p>
        {trialReceipt.bookingId ? (
          <div className="my-4 flex flex-col items-center gap-2 rounded-xl bg-teal-50 p-4 text-teal-900">
            <BookingQr bookingId={trialReceipt.bookingId} el={el} />
            <p className="text-sm">{el ? 'Δείξε το QR στη σχολή.' : 'Show this QR code when you arrive.'}</p>
          </div>
        ) : (
          <>
            <div className="my-4 rounded-xl bg-teal-50 p-4 text-teal-900">
              <p className="text-sm">{el ? 'Κωδικός κράτησης' : 'Booking code'}</p>
              <strong className="block break-words text-xl tracking-wider">{trialReceipt.code}</strong>
            </div>
            <p className="text-sm text-stone-600">{el
              ? 'Δείξε τον κωδικό όταν φτάσεις στη σχολή.'
              : 'Show this code when you arrive at the school.'}</p>
          </>
        )}
        <p className="mt-2 text-sm text-stone-600">{trialReceipt.emailSent
          ? (el ? 'Ο κωδικός στάλθηκε και στο email σου.' : 'We also sent the code to your email.')
          : trialReceipt.bookingId
            ? (el ? 'Θα βρεις το QR στις Κρατήσεις σου.' : 'You can find this QR code in your bookings.')
            : (el ? 'Το email δεν στάλθηκε. Κράτησε τον κωδικό που βλέπεις εδώ.' : 'The email was not sent. Save the code shown here.')}</p>
        <button type="button" className="mt-5 rounded-xl bg-teal-700 px-4 py-2 text-white" onClick={onBack}>{t('booking.back')}</button>
      </section>
    );
  }

  if (checkout) {
    return (
      <section className="mx-auto my-6 max-w-lg rounded-2xl border border-teal-100 bg-white p-6 shadow-sm">
        <p className="text-sm font-semibold text-teal-800">{el ? 'Δοκιμαστική πληρωμή' : 'Test payment'}</p>
        <h1 className="mt-1 text-xl font-bold">{demoPaid ? (el ? 'Η δοκιμαστική κράτηση επιβεβαιώθηκε' : 'Test booking confirmed') : cls.title}</h1>
        <p className="mt-2 text-sm text-stone-600">{checkout.label} · {packagePrice(checkout.amount, lang)}</p>
        <p className="mt-2 text-sm text-stone-600">
          {demoPaid ? (el ? 'Η προσομοίωση ολοκληρώθηκε. Καμία πραγματική χρέωση ή κράτηση.' : 'Simulation completed. No real charge or booking.')
            : (el ? 'Προσομοίωση δέσμευσης θέσης για 5 λεπτά.' : 'Simulated seat hold for 5 minutes.')}
        </p>
        {demoPaymentOpen && !demoPaid && (
          <div className="mt-4 space-y-3 rounded-xl border border-stone-200 p-4">
            <h2 className="font-semibold">{el ? 'Στοιχεία δοκιμαστικής κάρτας' : 'Test card details'}</h2>
            <p className="text-sm text-stone-600">{el
              ? 'Η κάρτα είναι προσυμπληρωμένη για τη δοκιμή. Δεν χρειάζονται πραγματικά στοιχεία.'
              : 'The card is prefilled for this demo. No real card details are needed.'}</p>
            <ReadOnly label={el ? 'Αριθμός κάρτας' : 'Card number'} value="4242 4242 4242 4242" />
            <div className="grid grid-cols-2 gap-3">
              <ReadOnly label={el ? 'Λήξη' : 'Expiry'} value="12/30" />
              <ReadOnly label="CVC" value="123" />
            </div>
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          {demoPaid ? (
            <button type="button" className="rounded-xl bg-teal-700 px-4 py-2 text-white" onClick={onBack}>{t('booking.back')}</button>
          ) : !demoPaymentOpen ? (
            <>
              <button type="button" className="rounded-xl bg-teal-700 px-4 py-2 text-white" onClick={() => setDemoPaymentOpen(true)}>
                {el ? 'Πληρωμή' : 'Payment'}
              </button>
              <button type="button" className="rounded-xl border px-4 py-2" onClick={() => setCheckout(null)}>{t('form.cancel')}</button>
            </>
          ) : (
            <>
              <button type="button" className="rounded-xl bg-teal-700 px-4 py-2 text-white" onClick={() => {
                if (Date.now() < checkout.expiresAt) setDemoPaid(true);
                else {
                  setCheckout(null);
                  setError(el ? 'Ο χρόνος της δοκιμαστικής πληρωμής έληξε.' : 'The test payment expired.');
                }
              }}>{el ? 'Δοκιμαστική πληρωμή' : 'Test payment'} · {packagePrice(checkout.amount, lang)}</button>
              <button type="button" className="rounded-xl border px-4 py-2" onClick={() => {
                setCheckout(null);
                setError(el ? 'Η δοκιμαστική πληρωμή απέτυχε. Μπορείς να δοκιμάσεις ξανά.' : 'The test payment failed. You can try again.');
              }}>{el ? 'Προσομοίωση αποτυχίας' : 'Simulate failure'}</button>
              <button type="button" className="rounded-xl border px-4 py-2" onClick={() => setCheckout(null)}>{t('form.cancel')}</button>
            </>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 hover:text-teal-600 transition-colors mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> {t('booking.back')}
      </button>

      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="bg-teal-50 border-b border-teal-100 px-6 py-5">
          <h1 className="text-xl font-bold text-stone-900 mb-1">
            {isTrial ? t('req.trialTitle') : t('req.enrollTitle')}
          </h1>
          <p className="text-sm text-stone-600">
            {cls.store?.name} &middot; {cls.title} &middot; {tArea(cls.store?.area ?? '')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Selected school + class (read-only) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ReadOnly label={t('req.school')} value={cls.store?.name ?? ''} />
            <ReadOnly label={t('req.class')} value={cls.title} />
          </div>

          {canChooseOffer && (
            <Field label={el ? 'Τύπος κράτησης' : 'Booking type'}>
              <select aria-label={el ? 'Τύπος κράτησης' : 'Booking type'} value={demoOffer} className={inputClass}
                onChange={(event) => setDemoOffer(event.target.value === 'class' ? 'class' : 'package')}>
                <option value="class">{el ? 'Ένα μάθημα' : 'One class'}</option>
                <option value="package">{el ? 'Μηνιαίο πακέτο' : 'Monthly package'}</option>
              </select>
            </Field>
          )}

          {usePackage && (
            <Field label={t('package.select')} required>
              <select required disabled={!packageKeys.length} value={selectedPackage ?? ''} onChange={(event) => setPackageChoice(event.target.value)} className={inputClass}>
                <option value="">{t(Number.isNaN(ageNum) ? 'package.enterAge' : packageKeys.length ? 'package.choose' : 'package.noAgeOptions')}</option>
                {packageKeys.map((key) => (
                  <option key={key} value={key}>
                    {packageLabel(key, t)} · {packagePrice(packages[key]!, lang)} {t('sched.cost.month')}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-teal-50 border border-teal-100 text-teal-800 text-sm">
            <Info className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {isTrial ? t('req.trialPrice') : usePackage ? (selectedPackage ? `${packagePrice(packages[selectedPackage]!, lang)} ${t('sched.cost.month')}` : t('package.choose')) : (cls.schedule_display_cost || cls.schedule_cost) ? localizeLessonCost(cls.schedule_display_cost || cls.schedule_cost || '', t) : `${t('req.firstMonth')}: €${price.toFixed(price % 1 === 0 ? 0 : 2)}`}
              </p>
              <p className="mt-0.5">{isTrial ? t('req.trialNote') : demo ? (el ? 'Δοκιμαστική ροή πληρωμής χωρίς χρέωση.' : 'Test checkout with no charge.') : t('req.enrollNote')}</p>
              {!isTrial && onOpenStudentAccount && (
                <button type="button" onClick={onOpenStudentAccount} className="mt-2 text-left font-semibold underline underline-offset-2 hover:text-teal-950">
                  {t('req.firstClassDiscount')}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t('req.studentName')} required>
              <input
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                required
                maxLength={120}
                className={inputClass}
              />
            </Field>
            <Field label={t('req.studentAge')} required>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                required
                min={0}
                max={120}
                className={inputClass}
              />
            </Field>
          </div>

          {isMinor && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <p className="text-sm text-amber-800 mb-3">{t('req.guardianNote')}</p>
              <Field label={t('req.guardianName')} required>
                <input
                  value={guardian}
                  onChange={(e) => setGuardian(e.target.value)}
                  required
                  maxLength={120}
                  className={inputClass}
                />
              </Field>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label={t('req.email')} required>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={200}
                className={inputClass}
              />
            </Field>
            <Field label={t('req.phone')} required>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                maxLength={30}
                className={inputClass}
              />
            </Field>
          </div>

          {isTrial && (
            <Field label={t('req.slot')} required>
              {slots === null ? (
                <div className="flex items-center gap-2 text-sm text-stone-400">
                  <Loader2 className="w-4 h-4 animate-spin" /> {t('browse.loading')}
                </div>
              ) : options.length === 0 ? (
                <p className="text-sm text-stone-500 bg-stone-50 border border-stone-200 rounded-xl p-3.5">
                  {t('req.noSlots')}
                </p>
              ) : (
                <select value={slot} onChange={(e) => setSlot(e.target.value)} required className={inputClass}>
                  <option value="">{t('req.slotPick')}</option>
                  {options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}

          <label className="flex items-start gap-2.5 text-xs text-stone-600 leading-relaxed cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              required
              className="mt-0.5 w-4 h-4 rounded text-teal-600 focus:ring-teal-400"
            />
            <span>
              {t('req.consent')}{' '}
              <button type="button" onClick={() => setPrivacyOpen(true)} className="text-teal-700 underline font-medium">
                {t('req.consentLink')}
              </button>
              .
            </span>
          </label>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (isTrial && options.length === 0)}
            className="w-full py-3.5 rounded-xl bg-teal-600 text-white font-semibold text-base hover:bg-teal-700 active:scale-[0.98] transition-all shadow-sm disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" /> {t('booking.submitting')}
              </>
            ) : (
              <>
                {isTrial ? t('req.submitTrial') : demo ? (el ? 'Συνέχεια στη δοκιμαστική πληρωμή' : 'Continue to test payment') : t('req.submitEnroll')} <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </form>
      </div>
      <PrivacyPolicyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}

export function RequestSuccess({ kind, className, onBack }: { kind: RequestKind; className: string; onBack: () => void }) {
  const { t } = useI18n();
  const isTrial = kind === 'trial';
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden text-center">
        <div className="bg-teal-50 px-6 pt-12 pb-8">
          <div className="w-20 h-20 rounded-full bg-teal-100 flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-12 h-12 text-teal-600" />
          </div>
          <h1 className="text-2xl font-bold text-stone-900 mb-2">
            {isTrial ? t('req.doneTrialTitle') : t('req.doneEnrollTitle')}
          </h1>
          <p className="text-stone-600 max-w-md mx-auto">
            {t(isTrial ? 'req.doneTrialDesc' : 'req.doneEnrollDesc', { class: className })}
          </p>
        </div>
        <div className="p-6">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-600 text-white font-semibold hover:bg-teal-700 transition-colors"
          >
            <Home className="w-4 h-4" /> {t('success.back')}
          </button>
        </div>
      </div>
    </div>
  );
}

const inputClass =
  'w-full px-4 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-stone-800 placeholder:text-stone-400 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100 transition-all text-sm';

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="block text-sm font-medium text-stone-700 mb-1.5">{label}</p>
      <p className="px-4 py-2.5 rounded-xl bg-stone-100 border border-stone-200 text-stone-700 text-sm">{value}</p>
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-stone-700 mb-1.5">
        {label}
        {required && <span className="text-rose-500 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

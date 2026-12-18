import { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';

export type SchoolReview = {
  id: string;
  store_id: string;
  class_id: string | null;
  author_name: string;
  rating: number;
  comment: string | null;
  hidden: boolean;
  created_at: string;
  class: { title: string } | null;
};

type JoinedSchoolReview = Omit<SchoolReview, 'class'> & {
  class: SchoolReview['class'] | { title: string }[];
};

export function normalizeSchoolReviews(data: unknown): SchoolReview[] {
  return ((data ?? []) as JoinedSchoolReview[]).map((review) => ({
    ...review,
    class: Array.isArray(review.class) ? review.class[0] ?? null : review.class,
  }));
}

export function useSchoolReviews(admin: boolean) {
  const [reviews, setReviews] = useState<SchoolReview[]>([]);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    void supabase.from('school_reviews').select('id,store_id,class_id,author_name,rating,comment,hidden,created_at,class:classes!school_reviews_class_id_fkey(title)')
      .order('created_at', { ascending: false }).then(({ data, error }) => {
        if (!current) return;
        setFailed(Boolean(error));
        setLoaded(true);
        setReviews(normalizeSchoolReviews(data));
      });
    return () => { current = false; };
  }, [admin, refresh]);
  return { reviews, setReviews, failed, loaded, refreshReviews: () => setRefresh((value) => value + 1) };
}

export function ClassReviewSummary({ title, reviews }: { title: string; reviews: SchoolReview[] }) {
  const { t, lang } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);

  if (!reviews.length) return <p className="my-1 text-xs text-stone-500">{t('reviews.cardEmpty')}</p>;

  const average = reviews.reduce((total, review) => total + review.rating, 0) / reviews.length;
  return (
    <div className="my-1 flex flex-wrap items-center gap-1.5 text-xs">
      <Star className="h-4 w-4 fill-amber-400 text-amber-700" aria-hidden="true" />
      <strong>{average.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</strong>
      <span aria-hidden="true">·</span>
      <button type="button" aria-haspopup="dialog"
        className="font-semibold text-teal-800 underline underline-offset-2"
        onClick={(event) => {
          event.stopPropagation();
          dialog.current?.showModal();
        }}>
        {reviews.length} {t(reviews.length === 1 ? 'reviews.cardOne' : 'reviews.cardMany')}
      </button>
      <dialog ref={dialog} aria-label={`${t('reviews.title')} · ${title}`}
        className="w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-4 text-left shadow-xl backdrop:bg-stone-950/50"
        onClick={(event) => event.stopPropagation()}>
        <form method="dialog" className="flex justify-end">
          <button type="submit" className="rounded-lg border border-stone-200 px-3 py-1 text-sm text-teal-800">
            {t('listing.close')}
          </button>
        </form>
        <SchoolReviews reviews={reviews} failed={false} admin={false} heading={title} />
      </dialog>
    </div>
  );
}

export function SchoolReviewRating({ ratings, showEmpty = false }: { ratings: number[]; showEmpty?: boolean }) {
  const { t, lang } = useI18n();
  if (!ratings.length) return showEmpty ? <span className="text-xs text-stone-500">{t('reviews.cardEmpty')}</span> : null;
  const average = ratings.reduce((sum, item) => sum + item, 0) / ratings.length;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-stone-700">
      <Star className="h-4 w-4 fill-amber-400 text-amber-500" aria-hidden="true" />
      <span>{average.toLocaleString(lang, { maximumFractionDigits: 1 })} / 5 · {ratings.length} {t(ratings.length === 1 ? 'reviews.one' : 'reviews.title')}</span>
    </span>
  );
}

export function SchoolReviews({ reviews, failed, admin, onModerate, heading }: {
  reviews: SchoolReview[];
  failed: boolean;
  admin: boolean;
  onModerate?: (id: string, hidden: boolean) => Promise<boolean>;
  heading?: string;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(false);
  const visible = reviews.filter((review) => !review.hidden);

  return (
    <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{heading ?? t('reviews.title')}</h2>
        <SchoolReviewRating ratings={visible.map(({ rating }) => rating)} />
      </div>
      {failed || error ? <p role="alert" className="mt-2 text-sm text-rose-700">{t('reviews.error')}</p> : null}
      {!failed && reviews.length === 0 && <p className="mt-2 text-sm text-stone-500">{t('reviews.empty')}</p>}
      <ul className="divide-y divide-stone-200">
        {reviews.map((review) => (
          <li key={review.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <strong>{review.author_name}</strong>
              <span className="text-amber-800">★ {review.rating} / 5</span>
              <span className="text-xs text-teal-700">{t('reviews.verified')}</span>
              {review.hidden && <span className="text-xs text-stone-500">{t('reviews.hidden')}</span>}
            </div>
            {review.class?.title && (
              <p className="mt-1 text-xs text-stone-500">
                <span>{t('reviews.classLabel')}: {review.class.title}</span>
              </p>
            )}
            {review.comment && <p className="mt-1 whitespace-pre-wrap break-words text-stone-700">{review.comment}</p>}
            {admin && onModerate && (
              <button type="button" disabled={!!busy} className="mt-2 text-sm font-medium text-teal-800 underline"
                onClick={async () => {
                  setBusy(review.id);
                  setError(!(await onModerate(review.id, !review.hidden)));
                  setBusy('');
                }}>
                {t(review.hidden ? 'reviews.restore' : 'reviews.hide')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SchoolReviewForm({ code, classTitle, onBack, onSaved }: { code: string; classTitle?: string; onBack: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const [rating, setRating] = useState('');
  const [comment, setComment] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  useEffect(() => {
    if (classTitle) document.getElementById('booking-school-review')?.scrollIntoView({ block: 'center' });
  }, [classTitle]);
  return (
    <div id="booking-school-review" className="mx-auto my-12 max-w-lg px-4">
      <form className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!rating || status === 'saving') return;
          setStatus('saving');
          const { error } = await supabase.rpc('submit_school_review', {
            invite: code, stars: Number(rating), review_comment: comment,
          });
          setStatus(error ? 'error' : 'saved');
          if (!error) onSaved();
        }}>
        <h1 className="text-xl font-bold">{t('reviews.write')}</h1>
        {classTitle && <p className="text-sm text-stone-700">{classTitle}</p>}
        {status === 'saved' ? <p role="status">{t('reviews.thanks')}</p> : (
          <>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">{t('reviews.rating')}</legend>
              <div className="flex flex-wrap gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <label key={value} className="cursor-pointer">
                    <input type="radio" name="review-rating" required value={value}
                      checked={Number(rating) === value} onChange={(event) => setRating(event.target.value)}
                      aria-label={`${value} / 5`} className="peer sr-only" />
                    <span className="grid h-10 w-10 place-items-center rounded-lg peer-focus-visible:ring-2 peer-focus-visible:ring-teal-700">
                      <Star aria-hidden="true" className={`h-6 w-6 ${value <= Number(rating) ? 'fill-amber-400 text-amber-600' : 'text-stone-500'}`} />
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="grid gap-1 text-sm font-medium">
              {t('reviews.comment')}
              <textarea rows={4} maxLength={600} value={comment} onChange={(event) => setComment(event.target.value)}
                className="rounded-lg border border-stone-300 p-2" />
            </label>
            <p className="text-xs text-stone-600">{t('reviews.publicNotice')}</p>
            {status === 'error' && <p role="alert" className="text-sm text-rose-700">{t('reviews.linkError')}</p>}
            <button type="submit" disabled={status === 'saving'} className="rounded-xl bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
              {t('reviews.submit')}
            </button>
          </>
        )}
        <button type="button" className="block text-sm text-teal-800 underline" onClick={onBack}>{t('reviews.back')}</button>
      </form>
    </div>
  );
}

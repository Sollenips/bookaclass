import { useState } from 'react';
import { AlertCircle, ImagePlus, Loader2, X } from 'lucide-react';
import { ImageUploadField } from '@/components/ImageUploadField';
import { supabase, type Store } from '@/lib/supabase';
import { useI18n } from '@/lib/i18nContext';

type PhotoFields = Pick<Store, 'image_url' | 'photo_url_1' | 'photo_url_2' | 'photo_url_3' | 'photo_url_4'>;

type Props = {
  store: Store;
  onClose: () => void;
  onSaved: () => void;
};

export function OwnerSchoolPhotosModal({ store, onClose, onSaved }: Props) {
  const { t, lang } = useI18n();
  const el = lang === 'el';
  const [photos, setPhotos] = useState<PhotoFields>(() => ({
    image_url: store.image_url,
    photo_url_1: store.photo_url_1,
    photo_url_2: store.photo_url_2,
    photo_url_3: store.photo_url_3,
    photo_url_4: store.photo_url_4,
  }));
  const [uploading, setUploading] = useState<Set<keyof PhotoFields>>(() => new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fields: { key: keyof PhotoFields; label: string }[] = [
    { key: 'image_url', label: t('lf.cover') },
    { key: 'photo_url_1', label: t('lf.photo1') },
    { key: 'photo_url_2', label: t('lf.photo2') },
    { key: 'photo_url_3', label: t('lf.photo3') },
    { key: 'photo_url_4', label: t('lf.photo4') },
  ];
  const photoCount = Object.values(photos).filter(Boolean).length;

  const save = async () => {
    if (saving || uploading.size > 0) return;
    setSaving(true);
    setError(null);
    const { data, error: saveError } = await supabase.from('stores')
      .update(photos)
      .eq('id', store.id)
      .select('id');
    if (saveError || !data?.length) {
      setError(saveError ? `${t('admin.errorSave')} (${saveError.message})` : t('admin.errorSave'));
      setSaving(false);
      return;
    }
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="owner-school-photos-title" onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-stone-200 bg-white px-5 py-4 sm:px-6">
          <div>
            <h2 id="owner-school-photos-title" className="flex items-center gap-2 text-lg font-bold text-stone-900">
              <ImagePlus className="h-5 w-5 text-teal-700" aria-hidden="true" />
              {el ? '\u03a6\u03c9\u03c4\u03bf\u03b3\u03c1\u03b1\u03c6\u03af\u03b5\u03c2 \u03c3\u03c7\u03bf\u03bb\u03ae\u03c2' : 'School photos'}
            </h2>
            <p className="mt-1 text-sm text-stone-500">{store.name} · {photoCount}/5</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label={t('form.cancel')}
            className="grid h-10 w-10 place-items-center rounded-full text-stone-500 hover:bg-stone-100 disabled:opacity-50">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          {fields.map(({ key, label }) => (
            <label key={key} className="block min-w-0">
              <span className="mb-1.5 block text-sm font-medium text-stone-700">{label}</span>
              <ImageUploadField value={photos[key] ?? ''}
                onUploadingChange={(active) => setUploading((current) => {
                  const next = new Set(current);
                  if (active) next.add(key);
                  else next.delete(key);
                  return next;
                })}
                onChange={(url) => setPhotos((current) => ({ ...current, [key]: url || null }))} />
            </label>
          ))}
        </div>

        {error && <div role="alert" className="mx-5 mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 sm:mx-6">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}
        </div>}

        <div className="sticky bottom-0 flex gap-3 border-t border-stone-200 bg-white p-5 sm:px-6">
          <button type="button" onClick={() => void save()} disabled={saving || uploading.size > 0}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60">
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t('form.save')}
          </button>
          <button type="button" onClick={onClose} disabled={saving}
            className="rounded-xl border border-stone-200 px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50">
            {t('form.cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}

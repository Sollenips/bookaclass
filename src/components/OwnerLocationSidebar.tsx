import { geocodeAddress } from '@/lib/geocode';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Headset, Mail, MapPin } from 'lucide-react';
import { supabase, type Store } from '@/lib/supabase';
import { useI18n } from '@/lib/i18nContext';
import type { LocationPoint } from '@/components/OwnerLocationMap';

const OwnerLocationMap = lazy(() => import('@/components/OwnerLocationMap'));

export function OwnerLocationSidebar({ store, el, onSaved, onOpenSupport }: {
  store: Store;
  el: boolean;
  onSaved: (point: LocationPoint & { geocoded_at: string }) => void;
  onOpenSupport?: () => void;
}) {
  const { tArea } = useI18n();
  const savedPoint = store.latitude != null && store.longitude != null
    ? { latitude: store.latitude, longitude: store.longitude } : null;
  const lookup = useRef(0);
  const [locating, setLocating] = useState(false);
  useEffect(() => () => { lookup.current++; }, []);
  const [draft, setDraft] = useState<LocationPoint | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const point = editing ? draft : savedPoint;
  const changed = Boolean(draft && (!savedPoint ||
    Math.abs(draft.latitude - savedPoint.latitude) > 0.000001 ||
    Math.abs(draft.longitude - savedPoint.longitude) > 0.000001));

  const startEditing = () => {
    setDraft(savedPoint);
    setMessage('');
    setFailed(false);
    setEditing(true);
    if (!savedPoint && store.address) {
      const request = ++lookup.current;
      setLocating(true);
      void geocodeAddress(store.address, store.area).then(found => {
        if (request !== lookup.current) return;
        setLocating(false);
        if (found) setDraft(found);
        setMessage(found
          ? (el ? 'Βρέθηκε προτεινόμενη θέση από τη διεύθυνση. Έλεγξε την πινέζα και πάτησε «Αποθήκευση».' : 'A suggested location was found from the address. Check the pin and press “Save location”.')
          : (el ? 'Δεν βρέθηκε ακριβής θέση από τη διεύθυνση. Σύρε την πινέζα ή πάτησε στο σωστό σημείο του χάρτη.' : 'The exact address could not be located. Drag the pin or tap the correct point on the map.'));
      });
    }
  };
  const save = async () => {
    if (!draft || !changed || saving) return;
    setSaving(true);
    setMessage('');
    setFailed(false);
    try {
      const { data, error } = await supabase.from('stores').update({
        latitude: draft.latitude,
        longitude: draft.longitude,
        geocoded_at: new Date().toISOString(),
      }).eq('id', store.id).select('id,latitude,longitude,geocoded_at').maybeSingle();
      if (error || !data || data.latitude == null || data.longitude == null) throw error ?? new Error('No update');
      onSaved({ latitude: data.latitude, longitude: data.longitude, geocoded_at: data.geocoded_at });
      setEditing(false);
      setMessage(el ? 'Η τοποθεσία ενημερώθηκε σε όλο το Book@Class.' : 'The location has been updated across Book@Class.');
    } catch {
      setFailed(true);
      setMessage(el ? 'Η τοποθεσία δεν αποθηκεύτηκε. Δοκιμάστε ξανά.' : 'Location could not be saved. Please try again.');
    } finally { setSaving(false); }
  };

  return <aside className="min-w-0 space-y-4">
    <section className="rounded-2xl border border-teal-100 bg-white p-4 shadow-sm" aria-labelledby="owner-location-title">
      <h2 id="owner-location-title" className="mb-3 text-lg font-bold text-teal-950">
        {el ? 'Τοποθεσία σχολής' : 'School location'}
      </h2>
      <Suspense fallback={<div className="h-48 animate-pulse rounded-xl bg-teal-50" role="status" />}>
        <OwnerLocationMap point={point} editing={editing} onChange={next => {
          lookup.current++;
          setLocating(false);
          setMessage('');
          setDraft(next);
        }} />
      </Suspense>
      <p className="mt-3 flex items-start gap-2 text-sm text-stone-700">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
        <span className="break-words">{[store.address, tArea(store.area)].filter(Boolean).join(', ')}</span>
      </p>
      {!savedPoint && !editing && <p className="mt-2 text-xs text-stone-600">{el
        ? 'Δεν έχει οριστεί πινέζα. Πατήστε «Αλλαγή πινέζας» για να την τοποθετήσετε.'
        : 'No pin has been set. Select “Move pin” to place it.'}</p>}
      {editing ? <>
        {locating && <p role="status" className="mt-2 text-xs text-teal-800">{el ? 'Αναζήτηση της διεύθυνσης στον χάρτη…' : 'Looking up the address on the map…'}</p>}
        <p className="mt-2 text-xs text-stone-600">{el
          ? 'Σύρετε την πινέζα ή πατήστε στο σωστό σημείο του χάρτη.'
          : 'Drag the pin or tap the correct point on the map.'}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={!changed || saving || locating} onClick={() => void save()}
            className="flex-1 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
            {saving ? (el ? 'Αποθήκευση…' : 'Saving…') : (el ? 'Αποθήκευση' : 'Save location')}
          </button>
          <button type="button" disabled={saving} onClick={() => { lookup.current++; setLocating(false); setMessage(''); setEditing(false); setDraft(null); }}
            className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800">
            {el ? 'Ακύρωση' : 'Cancel'}
          </button>
        </div>
      </> : <button type="button" onClick={startEditing}
        className="mt-3 w-full rounded-lg bg-teal-700 px-3 py-2.5 text-sm font-semibold text-white hover:bg-teal-800">
        {el ? 'Αλλαγή πινέζας' : 'Move pin'}
      </button>}
      {message && <p role={failed ? 'alert' : 'status'} className={`mt-2 text-sm ${failed ? 'text-rose-700' : 'text-teal-800'}`}>{message}</p>}
    </section>
    <section className="rounded-2xl border border-teal-100 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2 text-teal-950">
        <Headset className="h-6 w-6 shrink-0 text-teal-700" aria-hidden="true" />
        <h2 className="font-bold">{el ? 'Θέλετε κάποια βοήθεια;' : 'Need some help?'}</h2>
      </div>
      {onOpenSupport && <>
        <p className="mt-2 text-sm text-stone-600">{el
          ? 'Στείλτε μας μήνυμα από την καρτέλα Βοήθεια για να δείτε και την απάντησή μας.'
          : 'Send us a message from the Support tab and view our reply there.'}</p>
        <button type="button" onClick={onOpenSupport}
          className="mt-3 w-full rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800">
          {el ? 'Άνοιγμα βοήθειας' : 'Open support'}
        </button>
      </>}
      <p className="mt-3 text-sm text-stone-600">{el ? 'Ή επικοινωνήστε μαζί μας με email' : 'Or contact us by email'}</p>
      <a href="mailto:info@bookaclass.gr" className="mt-1 inline-flex items-center gap-1 break-all text-sm font-semibold text-teal-800 underline">
        <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />info@bookaclass.gr
      </a>
    </section>
  </aside>;
}

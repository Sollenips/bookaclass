import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, MapPin, X } from 'lucide-react';
import { supabase, type Store } from '@/lib/supabase';
import { LISTING_AREAS } from '@/lib/listingForm';
import { useI18n } from '@/lib/i18nContext';
import { geocodeAddress } from '@/lib/geocode';

type Props = {
  store: Store;
  el: boolean;
  onClose: () => void;
  onSubmitted: () => void;
};

export function OwnerBranchRequestModal({ store, el, onClose, onSubmitted }: Props) {
  const { tArea } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !area.trim() || !address.trim()) return;
    setSaving(true);
    setError('');
    try {
      const point = await geocodeAddress(address.trim(), area.trim());
      const result = await supabase.rpc('owner_request_school_branch', {
        p_parent: store.id,
        p_area: area.trim(),
        p_address: address.trim(),
        p_latitude: point?.latitude ?? null,
        p_longitude: point?.longitude ?? null,
      });
      if (result.error) {
        if (result.error.message.includes('branch_already_exists')) {
          setError(el ? 'Υπάρχει ήδη παράρτημα ή αίτημα σε αυτή τη διεύθυνση.' : 'A branch or request already exists at this address.');
        } else {
          setError(el ? 'Δεν στάλθηκε το αίτημα. Δοκιμάστε ξανά ή επικοινωνήστε με τη βοήθεια.' : 'The request could not be sent. Please retry or contact support.');
        }
        return;
      }
      onSubmitted();
    } catch {
      setError(el ? 'Δεν στάλθηκε το αίτημα. Δοκιμάστε ξανά.' : 'The request could not be sent. Please retry.');
    } finally {
      setSaving(false);
    }
  }

  const input = 'mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-stone-900 focus:border-teal-600 focus:outline-none';
  return (
    <dialog ref={dialog} onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
      aria-labelledby="branch-request-title"
      className="m-auto w-[min(92vw,30rem)] rounded-2xl bg-white p-5 text-stone-900 shadow-xl backdrop:bg-black/40 sm:p-6">
      <form onSubmit={submit}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="branch-request-title" className="flex items-center gap-2 text-xl font-bold text-teal-900">
            <MapPin className="h-5 w-5" aria-hidden="true" />{el ? 'Προσθήκη παραρτήματος' : 'Add branch'}
          </h2>
          <button type="button" disabled={saving} onClick={onClose} aria-label={el ? 'Κλείσιμο' : 'Close'}
            className="rounded-lg p-2 text-stone-600 hover:bg-stone-100"><X className="h-5 w-5" /></button>
        </div>
        <p className="mb-4 text-sm text-stone-600">{el
          ? 'Το νέο παράρτημα θα δημοσιευτεί μετά την έγκριση του διαχειριστή.'
          : 'The new branch will be published after administrator approval.'}</p>
        <p className="mb-4 font-semibold text-teal-900">{store.name}</p>
        <label className="mb-4 block text-sm font-medium">{el ? 'Περιοχή' : 'Area'}
          <input required maxLength={100} list="branch-area-options" value={area}
            onChange={(event) => setArea(event.target.value)} className={input} />
        </label>
        <datalist id="branch-area-options">
          {LISTING_AREAS.map((option) => <option key={option.value} value={option.value}>{tArea(option.value)}</option>)}
        </datalist>
        <label className="mb-4 block text-sm font-medium">{el ? 'Διεύθυνση παραρτήματος' : 'Branch address'}
          <input required maxLength={250} value={address} onChange={(event) => setAddress(event.target.value)}
            autoComplete="street-address" className={input} />
        </label>
        {error && <p role="alert" className="mb-3 text-sm text-rose-700">{error}</p>}
        <button type="submit" disabled={saving || !area.trim() || !address.trim()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-3 font-semibold text-white hover:bg-teal-800 disabled:opacity-60">
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {saving ? (el ? 'Αποστολή…' : 'Sending…') : (el ? 'Αποστολή για έγκριση' : 'Submit for approval')}
        </button>
      </form>
    </dialog>
  );
}

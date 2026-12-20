import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { AdminPhotoPreview } from '@/components/AdminPhotoPreview';
import { ImageUploadField } from '@/components/ImageUploadField';
import { supabase } from '@/lib/supabase';
import type { PhotoField } from '@/lib/schoolPhotoFields';

export function AdminActivityPhotoEditor({ storeId, field, label, el }: {
  storeId: string; field: PhotoField; label: string; el: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(false);

  async function open() {
    if (editing) { setEditing(false); return; }
    setBusy(true); setMessage('');
    try {
      const { data, error } = await supabase.from('stores').select(field).eq('id', storeId).single();
      if (error || !data) throw error ?? new Error('School not found');
      const value = (data as Record<string, string | null>)[field] ?? '';
      setCurrent(value); setDraft(value); setEditing(true);
    } catch { setMessage(el ? 'Αδυναμία φόρτωσης φωτογραφίας.' : 'Could not load photo.'); }
    finally { setBusy(false); }
  }

  async function save() {
    if (busy || uploading) return;
    setBusy(true); setMessage('');
    try {
      // Avoid overwriting a photo changed by someone else while the editor was open.
      let query = supabase.from('stores').update({ [field]: draft || null }).eq('id', storeId);
      query = current ? query.eq(field, current) : query.is(field, null);
      const { data, error } = await query.select('id');
      if (error || !data?.length) throw error ?? new Error('Photo changed');
      setCurrent(draft); setSaved(true); setEditing(false);
      setMessage(el ? 'Η φωτογραφία ενημερώθηκε.' : 'Photo updated.');
    } catch { setMessage(el ? 'Δεν αποθηκεύτηκε. Ίσως η φωτογραφία άλλαξε στο μεταξύ. Κλείστε και ανοίξτε ξανά.' : 'Save failed. The photo may have changed. Reopen the editor.'); }
    finally { setBusy(false); }
  }

  return <div className="mt-2 space-y-2">
    <button type="button" disabled={busy || uploading} onClick={() => void open()}
      className="inline-flex items-center gap-2 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50">
      <Pencil className="h-3.5 w-3.5" />{editing ? (el ? 'Κλείσιμο' : 'Close') : (el ? 'Αλλαγή φωτογραφίας' : 'Change photo')}
    </button>
    {saved && !editing && <div>
      <p className="mb-1 text-xs font-semibold">{el ? 'Τρέχουσα φωτογραφία' : 'Current photo'}</p>
      {current ? <AdminPhotoPreview value={current} label={label} /> : <span>—</span>}
    </div>}
    {editing && <div className="max-w-sm space-y-3 rounded-xl border border-teal-200 bg-white p-3">
      <p className="text-sm font-semibold text-teal-900">{el ? 'Τρέχουσα φωτογραφία' : 'Current photo'}</p>
      {current ? <AdminPhotoPreview value={current} label={label} /> : <p>—</p>}
      <p className="text-sm font-semibold">{el ? 'Νέα φωτογραφία' : 'New photo'}</p>
      <ImageUploadField value={draft} onChange={setDraft} onUploadingChange={setUploading} />
      <button type="button" disabled={busy || uploading || draft === current} onClick={() => void save()}
        className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {el ? 'Αποθήκευση φωτογραφίας' : 'Save photo'}
      </button>
    </div>}
    {message && <p role="status" className="text-xs text-stone-700">{message}</p>}
  </div>;
}

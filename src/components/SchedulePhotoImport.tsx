import { useRef, useState } from 'react';
import { FileImage, Loader2, X } from 'lucide-react';
import { LESSON_CATEGORIES } from '@/lib/constants';
import { WEEKDAYS, type ScheduleRow } from '@/lib/listingForm';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18nContext';

const columns = ['lesson', 'category', 'day', 'start', 'end', 'ages', 'cost', 'availability', 'note'] as const;
type Field = typeof columns[number];
type Row = Record<Field, string> & { id: string; selected: boolean; uncertain: boolean; skip: boolean };

const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const valid = (row: Row) => row.lesson.trim() && WEEKDAYS.some((day) => day === row.day)
  && validTime.test(row.start) && (!row.end || (validTime.test(row.end) && row.end > row.start));

const inputClass = 'w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-sm';

export function SchedulePhotoImport({ onImport }: { onImport: (rows: ScheduleRow[]) => void }) {
  const { t, lang, tCat } = useI18n();
  const el = lang === 'el';
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const requestId = useRef(0);
  const [file, setFile] = useState<File>();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const labels = {
    lesson: t('sched.lesson'), category: t('sched.category'), day: t('sched.day'),
    start: t('sched.startTime'), end: t('sched.endTime'), ages: t('sched.ages'),
    cost: t('sched.cost'), availability: t('sched.availability'), note: el ? 'Σημείωση' : 'Note',
  };
  const selected = rows?.filter((row) => row.selected) ?? [];
  const needsCorrection = selected.some((row) => !valid(row));
  const selectAll = rows?.filter((row) => !row.skip) ?? [];

  async function readPhoto() {
    if (!file || busy) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
      setError(el ? 'Επίλεξε JPG, PNG, WebP ή PDF έως 5 MB.' : 'Choose a JPG, PNG, WebP, or PDF file up to 5 MB.');
      return;
    }
    const currentRequest = ++requestId.current;
    setBusy(true);
    setRows(null);
    setError('');
    try {
      const body = new FormData();
      body.append('photo', file);
      body.append('categories', LESSON_CATEGORIES.join('\n'));
      const { data, error: failure } = await supabase.functions.invoke('read-school-schedule', { body });
      if (failure) {
        const response = failure.context;
        const details = response instanceof Response ? await response.json().catch(() => null) : null;
        throw new Error(typeof details?.error === 'string' ? details.error : 'read_failed');
      }
      if (!Array.isArray(data?.rows)) throw new Error('read_failed');
      if (currentRequest !== requestId.current) return;
      setRows(data.rows.flatMap((raw: Record<string, unknown> | null) => {
        if (!raw || typeof raw.lesson !== 'string' || !raw.lesson.trim()) return [];
        const values = Object.fromEntries(columns.map((field) =>
          [field, typeof raw[field] === 'string' ? raw[field].trim().slice(0, 300) : ''])) as Record<Field, string>;
        if (!LESSON_CATEGORIES.some((category) => category === values.category)) values.category = '';
        const row = { ...values, id: crypto.randomUUID(), selected: !raw.skip, uncertain: Boolean(raw.uncertain), skip: Boolean(raw.skip) };
        return [{ ...row, uncertain: row.uncertain || !row.category || !valid(row) }];
      }));
    } catch (failure) {
      if (currentRequest !== requestId.current) return;
      const code = failure instanceof Error ? failure.message : '';
      const errors: Record<string, string> = {
        not_configured: el ? 'Η ανάγνωση προγράμματος δεν έχει ρυθμιστεί ακόμη.' : 'Timetable recognition has not been configured yet.',
        api_billing: el ? 'Το OpenAI API δεν έχει διαθέσιμο υπόλοιπο ή έχει φτάσει το όριο χρέωσης.' : 'The OpenAI API has no available balance or has reached a billing limit.',
        api_access: el ? 'Το κλειδί OpenAI δεν έχει πρόσβαση στην υπηρεσία ανάγνωσης.' : 'The OpenAI key does not have access to timetable recognition.',
        api_busy: el ? 'Η υπηρεσία ανάγνωσης δέχεται πολλές αιτήσεις. Δοκίμασε ξανά σε λίγο.' : 'The recognition service is busy. Try again shortly.',
      };
      setError(errors[code] ?? (el ? 'Δεν ολοκληρώθηκε η ανάγνωση του αρχείου.' : 'The file could not be read.'));
    } finally {
      if (currentRequest === requestId.current) setBusy(false);
    }
  }

  function update(id: string, field: Field | 'selected', value: string | boolean) {
    setRows((current) => current?.map((row) => row.id === id ? { ...row, [field]: value } : row) ?? null);
  }

  function apply() {
    if (!selected.length || needsCorrection) return;
    onImport(selected.map(({ id, lesson, category, day, start, end, ages, cost, availability, note }) => ({
      id, lesson: lesson.trim(), category, day, time: end ? `${start}-${end}` : start,
      ages: ages.trim(), cost: cost.trim(), availability: availability.trim(), note: note.trim(), imported: true,
    })));
    dialog.current?.close();
    setRows(null);
    setFile(undefined);
    if (input.current) input.current.value = '';
  }

  const title = el ? 'Εισαγωγή προγράμματος από φωτογραφία ή PDF' : 'Import timetable from photo or PDF';
  return <>
    <button type="button" aria-haspopup="dialog" className="mb-3 inline-flex items-center gap-2 rounded-xl border border-teal-300 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50"
      onClick={() => dialog.current?.showModal()}>
      <FileImage className="h-4 w-4" aria-hidden="true" />{title}
    </button>
    <dialog ref={dialog} aria-label={title} className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-6xl overflow-y-auto rounded-2xl bg-white text-stone-900 shadow-xl backdrop:bg-stone-950/60"
      onClose={() => { requestId.current++; setBusy(false); }}>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-white px-4 py-3">
        <h2 className="font-bold">{title}</h2>
        <button type="button" aria-label={t('listing.close')} onClick={() => dialog.current?.close()} className="rounded-lg p-2 text-teal-800 hover:bg-teal-50"><X className="h-5 w-5" /></button>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-sm text-stone-600">{el
          ? 'Το αρχείο αποστέλλεται στην OpenAI για ανάγνωση. Ανέβασε μόνο το πρόγραμμα, χωρίς ονόματα ή στοιχεία μαθητών.'
          : 'The file is sent to OpenAI for reading. Upload only the timetable, without student names or details.'}</p>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" disabled={busy} className="max-w-full text-sm"
            aria-label={el ? 'Αρχείο προγράμματος' : 'Timetable file'}
            onChange={(event) => { setFile(event.target.files?.[0]); setRows(null); setError(''); }} />
          <button type="button" onClick={() => void readPhoto()} disabled={!file || busy}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {busy ? (el ? 'Διαβάζω το αρχείο…' : 'Reading file…') : (el ? 'Ανάγνωση αρχείου' : 'Read file')}
          </button>
        </div>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {rows?.length === 0 && <p role="status" className="text-sm text-stone-600">{el ? 'Δεν βρέθηκαν μαθήματα.' : 'No lessons found.'}</p>}
        {!!rows?.length && <>
          <p className="text-sm text-stone-600">{el ? 'Έλεγξε τις γραμμές πριν τις προσθέσεις. Οι γραμμές που χρειάζονται έλεγχο έχουν σχετική ένδειξη.' : 'Review the rows before importing. Rows that need verification are marked.'}</p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={selectAll.length > 0 && selectAll.every((row) => row.selected)}
              disabled={!selectAll.length} onChange={(event) => {
                const checked = event.target.checked;
                setRows((current) => current?.map((row) => row.skip ? row : { ...row, selected: checked }) ?? null);
              }} />
            {el ? 'Επιλογή όλων των μαθημάτων' : 'Select all lessons'}
          </label>
          <div className="max-h-[47dvh] overflow-auto rounded-xl border border-teal-100" role="region" aria-label={title} tabIndex={0}>
            <table className="w-full min-w-[1060px] border-separate border-spacing-0 text-left text-xs">
              <thead className="sticky top-0 bg-teal-50 text-teal-950"><tr>
                <th scope="col" className="p-2">{el ? 'Εισαγωγή' : 'Import'}</th>
                {columns.map((field) => <th key={field} scope="col" className="p-2">{labels[field]}</th>)}
              </tr></thead>
              <tbody>{rows.map((row) => <tr key={row.id} className={row.selected ? 'align-top' : 'bg-stone-50 align-top text-stone-500'}>
                <td className="border-t p-2"><input type="checkbox" checked={row.selected} onChange={(event) => update(row.id, 'selected', event.target.checked)}
                  aria-label={`${el ? 'Εισαγωγή' : 'Import'}: ${row.lesson}`} /></td>
                {columns.map((field) => <td key={field} className={`border-t p-1.5 ${field === 'lesson' || field === 'category' ? 'min-w-36' : 'min-w-[75px]'}`}>
                  {field === 'category' || field === 'day' ? (
                    <select className={inputClass} aria-label={`${labels[field]}: ${row.lesson}`} value={row[field]} onChange={(event) => update(row.id, field, event.target.value)}>
                      <option value="">—</option>
                      {(field === 'day' ? WEEKDAYS : LESSON_CATEGORIES).map((value) => <option key={value} value={value}>{field === 'day' ? t(`lf.${value}`) : tCat(value)}</option>)}
                    </select>
                  ) : <input className={inputClass} aria-label={`${labels[field]}: ${row.lesson}`} maxLength={300} value={row[field]}
                    placeholder={field === 'start' || field === 'end' ? 'HH:MM' : '—'} onChange={(event) => update(row.id, field, event.target.value)} />}
                  {field === 'lesson' && (row.skip || row.uncertain || !valid(row)) &&
                    <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-amber-950">
                      {row.skip ? (el ? 'Προς παράλειψη' : 'Suggested skip') : (el ? 'Έλεγχος' : 'Review')}
                    </span>}
                </td>)}
              </tr>)}</tbody>
            </table>
          </div>
          {needsCorrection && <p role="status" className="text-sm text-amber-900">{el ? 'Συμπλήρωσε τίτλο, ημέρα και έγκυρες ώρες στις επιλεγμένες γραμμές.' : 'Complete the title, weekday, and valid times on the selected rows.'}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-stone-600" aria-live="polite">{selected.length} / {rows.length} {el ? 'επιλεγμένες' : 'selected'}</span>
            <button type="button" onClick={apply} disabled={!selected.length || needsCorrection}
              className="rounded-xl bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {el ? 'Προσθήκη στη φόρμα' : 'Add to form'}
            </button>
          </div>
        </>}
      </div>
    </dialog>
  </>;
}

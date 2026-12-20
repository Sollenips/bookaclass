import { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';

const cacheName = 'bookaclass-admin-thumbnails-v1';
const inFlight = new Map<string, Promise<Blob | null>>();

function safePhoto(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
}

// Generate a small, sharp preview locally. Original files remain untouched.
function thumbnail(url: string): Promise<Blob | null> {
  const existing = inFlight.get(url);
  if (existing) return existing;
  const pending = makeThumbnail(url).finally(() => inFlight.delete(url));
  inFlight.set(url, pending);
  return pending;
}

async function makeThumbnail(url: string): Promise<Blob | null> {
  const key = new URL('/__bookaclass_admin_thumbnail_v1', window.location.origin);
  key.searchParams.set('source', url);
  let cache: Cache | undefined;
  try {
    cache = await caches.open(cacheName);
    const saved = await cache.match(key.href);
    if (saved) return await saved.blob();
  } catch { /* Browser storage may be unavailable. */ }
  const response = await fetch(url, { referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error('Image unavailable');
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const scale = Math.min(1, 480 / bitmap.width, 320 / bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.88));
    if (blob && cache) {
      try {
        await cache.put(key.href, new Response(blob, { headers: { 'Content-Type': blob.type } }));
        const keys = await cache.keys();
        if (keys.length > 100) await Promise.all(keys.slice(0, keys.length - 100).map(k => cache!.delete(k)));
      } catch { /* Preview still works without caching. */ }
    }
    return blob;
  } finally { bitmap.close(); }
}

export function AdminPhotoPreview({ value, label, compact = false, tile = false }: { value: string; label: string; compact?: boolean; tile?: boolean }) {
  return <PhotoPreview key={value} value={value} label={label} compact={compact} tile={tile} />;
}

function PhotoPreview({ value, label, compact, tile }: { value: string; label: string; compact: boolean; tile: boolean }) {
  const url = safePhoto(value);
  const container = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (!url || !container.current) return;
    let active = true;
    let objectUrl: string | undefined;
    const load = () => {
      void thumbnail(url).then(blob => {
        if (!active) return;
        if (blob) { objectUrl = URL.createObjectURL(blob); setSrc(objectUrl); }
        else setSrc(url);
      }).catch(() => { if (active) setSrc(url); });
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); load(); }
    }, { rootMargin: '150px' });
    if (observer) observer.observe(container.current); else load();
    return () => { active = false; observer?.disconnect(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url]);

  if (!url) return <span className="text-sm text-stone-500">—</span>;
  return <div ref={container}>
    <button type="button" aria-label={label} onClick={() => { setOpened(true); dialog.current?.showModal(); }}
      className={`flex max-w-full items-center justify-center overflow-hidden rounded-lg border border-stone-200 bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700 ${tile ? 'h-24 w-full sm:h-28' : compact ? 'h-24 w-24' : 'h-40 w-60'}`}>
      {failed ? <ImageOff className="h-6 w-6 text-stone-400" /> : src
        ? <img src={src} alt={label} loading="lazy" decoding="async" referrerPolicy="no-referrer"
          onError={() => setFailed(true)} className="h-full w-full object-contain" />
        : <span className="h-full w-full animate-pulse bg-stone-200" />}
    </button>
    <dialog ref={dialog} onClose={() => setOpened(false)}
      className="m-auto max-h-[90vh] max-w-[92vw] rounded-xl bg-white p-3 shadow-xl backdrop:bg-black/60">
      <button type="button" onClick={() => dialog.current?.close()}
        className="mb-2 rounded-lg border border-stone-200 px-3 py-1 text-sm text-teal-800">{label} ×</button>
      {opened && <img src={url} alt={label} referrerPolicy="no-referrer" className="max-h-[78vh] max-w-[85vw] object-contain" />}
    </dialog>
  </div>;
}

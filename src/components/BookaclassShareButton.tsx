import { useState } from 'react';
import { useI18n } from '@/lib/i18nContext';
import './BookaclassShareButton.css';

export function BookaclassShareButton({ label }: { label?: string }) {
  const { t } = useI18n();
  const [shareStatus, setShareStatus] = useState<'copied' | 'manual' | null>(null);
  const shareUrl = 'https://bookaclass.gr/';

  async function shareBookaclass() {
    setShareStatus(null);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Book@Class', url: shareUrl });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareStatus('copied');
    } catch {
      setShareStatus('manual');
    }
  }

  return (
    <div>
      <button type="button" className="bk-suggest" onClick={shareBookaclass}>
        <svg viewBox="0 0 72 64" fill="none" aria-hidden="true">
          <rect x="5" y="25" width="9" height="14" rx="2.5" fill="#ffffff"/>
          <path d="M14 25 L38 12 V52 L14 39 Z" fill="#ffffff"/>
          <rect x="37" y="9" width="6" height="46" rx="3" fill="#a7f3e4"/>
          <path d="M19 40 L24 55 H32 L28 43 Z" fill="#a7f3e4"/>
          <path className="bk-wave" d="M49 22 A14 14 0 0 1 49 42" stroke="#ffffff" strokeWidth="4" strokeLinecap="round"/>
          <path className="bk-wave" d="M55 14 A26 26 0 0 1 55 50" stroke="#ffffff" strokeWidth="4" strokeLinecap="round"/>
          <path className="bk-wave" d="M61 7 A36 36 0 0 1 61 57" stroke="#ffffff" strokeWidth="4" strokeLinecap="round"/>
        </svg>
        {label ?? t('how.share')}
      </button>
      <div aria-live="polite">
        {shareStatus === 'copied' && <p className="mt-2 text-sm">{t('how.shareCopied')}</p>}
        {shareStatus === 'manual' && (
          <input aria-label={t('how.shareUrl')} value={shareUrl} readOnly onFocus={(event) => event.currentTarget.select()}
            className="mt-3 w-full max-w-xs rounded-lg border border-teal-200 bg-white px-3 py-2 text-center text-sm text-stone-900" />
        )}
      </div>
    </div>
  );
}

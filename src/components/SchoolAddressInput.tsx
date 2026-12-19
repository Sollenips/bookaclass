import { useEffect, useId, useState } from 'react';
import { useI18n } from '@/lib/i18nContext';
import { studioInputCls, studioLabelCls } from '@/lib/studioForm';

type Props = {
  value: string;
  area: string;
  onChange: (value: string) => void;
};

type PhotonProperties = {
  street?: string;
  name?: string;
  type?: string;
  housenumber?: string;
  district?: string;
  city?: string;
  postcode?: string;
};

export function SchoolAddressInput({ value, area, onChange }: Props) {
  const { t } = useI18n();
  const inputId = useId();
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<{ query: string; addresses: string[] } | null>(null);
  const query = [value.trim(), area === 'Other' ? '' : area.trim()].filter(Boolean).join(', ');
  const searching = editing && value.trim().length >= 3;
  const addresses = searching && result?.query === query ? result.addresses : [];

  useEffect(() => {
    if (!searching) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({
        q: query,
        bbox: '23.35,37.70,24.10,38.25',
        limit: '8',
        layer: 'house',
      });
      // Repeated layer parameters allow both named streets and numbered addresses.
      params.append('layer', 'street');
      try {
        const response = await fetch(`https://photon.komoot.io/api/?${params}`, { signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json() as { features?: Array<{ properties?: PhotonProperties }> };
        const labels = (data.features ?? []).flatMap(({ properties }) => {
          if (!properties) return [];
          const street = properties.street || (properties.type === 'street' ? properties.name : '');
          if (!street) return [];
          const line = [street, properties.housenumber].filter(Boolean).join(' ');
          const locality = [...new Set([properties.district, properties.city].filter(Boolean))].join(', ');
          return [[line, [locality, properties.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ')];
        });
        if (!controller.signal.aborted) setResult({ query, addresses: [...new Set(labels)].slice(0, 5) });
      } catch {
        // The address stays editable if suggestions are unavailable.
      }
    }, 650);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, searching]);

  return (
    <div onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setEditing(false);
    }}>
      <label htmlFor={inputId} className={studioLabelCls}>{t('lf.address')}</label>
      <input id={inputId} value={value} required autoComplete="off" className={studioInputCls}
        placeholder={t('lf.addressPlaceholder')}
        onChange={(event) => {
          setEditing(true);
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && addresses.length) {
            event.stopPropagation();
            setEditing(false);
          }
        }} />
      {addresses.length > 0 && (
        <div className="mt-2 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
          <ul aria-label={t('lf.addressSuggestions')} className="divide-y divide-stone-100">
            {addresses.map((address) => (
              <li key={address}>
                <button type="button" className="w-full px-3 py-2.5 text-left text-sm hover:bg-teal-50 focus-visible:bg-teal-50"
                  onClick={() => {
                    setEditing(false);
                    onChange(address);
                  }}>
                  {address}
                </button>
              </li>
            ))}
          </ul>
          <p className="px-3 py-1.5 text-xs text-stone-600">
            © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap</a>
          </p>
        </div>
      )}
    </div>
  );
}

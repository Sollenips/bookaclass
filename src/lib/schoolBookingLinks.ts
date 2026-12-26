export type SchoolLinkSource = 'instagram' | 'facebook' | 'tiktok' | 'website';

export function schoolBookingLink(storeId: string, source: SchoolLinkSource) {
  const url = new URL('https://bookaclass.gr/');
  url.searchParams.set('school', storeId);
  url.searchParams.set('via', source);
  return url.toString();
}

export function schoolIdFromSearch(search: string) {
  const id = new URLSearchParams(search).get('school');
  return id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? id.toLowerCase() : null;
}

export function schoolBookingButtonHtml(storeId: string, label: string) {
  const href = schoolBookingLink(storeId, 'website').replace(/&/g, '&amp;');
  const safeLabel = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<a href="${href}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#0f766e;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font:600 16px Arial,sans-serif;">${safeLabel}</a>`;
}

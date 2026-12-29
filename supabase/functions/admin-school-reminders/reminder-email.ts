export const schoolAccountUrl = 'https://schools.bookaclass.gr/';

export function reminderEmail(school: string, subject: string, body: string) {
  if (!subject.trim() || subject.length > 180 || /[\r\n]/.test(subject) || !body.trim() || body.length > 10000) throw new Error('Invalid message');
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const greeting = `Καλημέρα στην ομάδα της σχολής ${school}!`;
  return {
    subject,
    plain: `${greeting}\r\n\r\n${body}\r\n\r\nΆνοιγμα καρτέλας σχολής\r\n${schoolAccountUrl}`,
    html: `<!doctype html><html lang="el"><meta charset="utf-8"><body style="font:16px/1.6 Arial,sans-serif;color:#153f3b"><main style="max-width:620px;margin:auto;padding:24px"><h2 style="color:#0f766e">Book@Class</h2><p>${escape(greeting)}</p><div style="white-space:pre-wrap">${escape(body)}</div><p><a href="${schoolAccountUrl}" style="display:inline-block;background:#0f766e;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">Άνοιγμα καρτέλας σχολής</a></p></main></body></html>`,
  };
}

import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.4.0/mod.ts';
import { reminderEmail } from './reminder-email.ts';

const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' };
const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers });
function part(type: string, value: string) {
  let binary = '';
  for (const byte of new TextEncoder().encode(value)) binary += String.fromCharCode(byte);
  return { mimeType: `${type}; charset="utf-8"`, transferEncoding: 'base64', content: btoa(binary).match(/.{1,76}/g)!.join('\r\n') };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return reply(200, {});
  if (req.method !== 'POST') return reply(405, { message: 'Method not allowed' });
  const url = Deno.env.get('SUPABASE_URL')!;
  const authorization = req.headers.get('authorization') ?? '';
  const token = authorization.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply(401, { message: 'Unauthorized' });
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: user, error: authError } = await caller.auth.getUser(token);
  if (authError || !user.user) return reply(401, { message: 'Unauthorized' });
  const { data: admin, error: adminError } = await caller.rpc('is_admin');
  if (adminError || !admin) return reply(403, { message: 'Forbidden' });
  let input;
  try { input = await req.json(); } catch { return reply(400, { message: 'Invalid request' }); }
  const host = Deno.env.get('SMTP_HOST');
  const username = Deno.env.get('SMTP_USER');
  const password = Deno.env.get('SMTP_PASS');
  if (!host || !username || !password) return reply(503, { message: 'Email service is not configured' });
  if (input.action === 'prepare') {
    const { data, error } = await caller.rpc('admin_prepare_school_reminders', {
      p_id: input.batch_id, p_template: input.template_key, p_subject: input.subject,
      p_body: input.body, p_targets: input.targets,
    });
    return error ? reply(400, { message: 'Could not prepare reminder. Check the recipients and message.' }) : reply(200, { deliveries: data });
  }
  if (input.action !== 'deliver' || typeof input.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.id)) return reply(400, { message: 'Invalid action' });
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: job, error } = await db.from('school_owner_reminder_deliveries').select('*').eq('id', input.id).maybeSingle();
  if (error || !job) return reply(404, { message: 'Reminder not found' });
  if (job.status !== 'pending') return reply(200, { id: job.id, status: job.status });
  const { data: batch } = await db.from('school_owner_reminder_batches').select('*').eq('id', job.batch_id).single();
  if (!batch) return reply(404, { message: 'Reminder not found' });
  // Check that the selected address still belongs to this school before sending.
  const { data: owners, error: ownersError } = await caller.rpc('admin_list_school_owner_access');
  if (ownersError || !owners?.some((owner: { store_id: string; email: string }) => owner.store_id === job.store_id && owner.email?.trim().toLowerCase() === job.email)) {
    return reply(409, { message: 'Recipient details changed. Review the school account.' });
  }
  const message = reminderEmail(job.school_name, batch.subject, batch.body);
  const { data: claim, error: claimError } = await db.from('school_owner_reminder_deliveries')
    .update({ status: 'sending' }).eq('id', job.id).eq('status', 'pending').select('id');
  if (claimError) return reply(503, { message: 'Could not start delivery' });
  if (!claim?.length) return reply(200, { id: job.id, status: 'sending' });
  const smtp = new SMTPClient({ connection: { hostname: host, port: Number(Deno.env.get('SMTP_PORT') ?? 465),
    tls: Number(Deno.env.get('SMTP_PORT') ?? 465) === 465, auth: { username, password } } });
  try {
    await smtp.send({ from: `Book@Class <${Deno.env.get('MAIL_FROM') ?? username}>`, to: job.email,
      subject: message.subject, mimeContent: [part('text/plain', message.plain), part('text/html', message.html)] });
    const { error: completionError } = await db.from('school_owner_reminder_deliveries').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', job.id).eq('status', 'sending');
    return reply(200, { id: job.id, status: completionError ? 'unknown' : 'sent' });
  } catch {
    // SMTP may have accepted the email even if the connection failed afterwards.
    // Preserve uncertainty instead of automatically sending a duplicate.
    await db.from('school_owner_reminder_deliveries').update({ status: 'unknown' }).eq('id', job.id).eq('status', 'sending');
    return reply(200, { id: job.id, status: 'unknown' });
  } finally { await smtp.close().catch(() => undefined); }
});

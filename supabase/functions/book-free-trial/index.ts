import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.4.0/mod.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

/** Makes a header value safe for any characters (e.g. Greek) using RFC 2047 encoded words. */
function encodeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, " ").trim();
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  const enc = new TextEncoder();
  const words: string[] = [];
  let chunk = "";
  const flush = () => {
    if (chunk) {
      words.push(`=?UTF-8?B?${toBase64(enc.encode(chunk))}?=`);
      chunk = "";
    }
  };
  for (const ch of clean) {
    if (enc.encode(chunk + ch).length > 30) flush();
    chunk += ch;
  }
  flush();
  return words.join(" ");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return json({ error: "sign_in_required" }, 401);
  const { data: { user }, error: authError } = await admin.auth.getUser(token);
  if (authError || !user?.email || !user.email_confirmed_at) return json({ error: "sign_in_required" }, 401);

  const body = await req.json().catch(() => null);
  if (!body || typeof body.email !== "string" || body.email.trim().toLowerCase() !== user.email.toLowerCase()) {
    return json({ error: "account_email_required" }, 400);
  }
  const { data, error } = await admin.rpc("confirm_free_trial", {
    p_class_id: body.class_id, p_name: body.name, p_age: body.age, p_guardian: body.guardian,
    p_email: user.email, p_phone: body.phone, p_date: body.date, p_time: body.time,
    p_consent: body.consent, p_member_id: user.id,
  }).single();
  if (error || !data) {
    const message = error?.message ?? "";
    return json({ error: error?.code === "23505" ? "duplicate" : message.includes("slot_")
      ? "slot_unavailable" : message.includes("trial_rate_limit") ? "trial_rate_limit" : "booking_failed" }, 400);
  }
  const booking = data as { code: string; class_title: string; school_name: string };
  let emailSent = false;
  const host = Deno.env.get("SMTP_HOST");
  const username = Deno.env.get("SMTP_USER");
  const password = Deno.env.get("SMTP_PASS");
  if (host && username && password) {
    const port = Number(Deno.env.get("SMTP_PORT") ?? "465");
    const client = new SMTPClient({ connection: { hostname: host, port, tls: port === 465, auth: { username, password } } });
    try {
      const el = body.lang === "el";
      const date = new Intl.DateTimeFormat(el ? "el-GR" : "en-GB", { dateStyle: "long", timeZone: "Europe/Athens" })
        .format(new Date(body.date + "T12:00:00Z"));
      await client.send({
        from: `Book@Class <${Deno.env.get("MAIL_FROM") ?? username}>`,
        to: user.email,
        subject: encodeHeader(el ? "Book@Class · Το δοκιμαστικό σου επιβεβαιώθηκε" : "Book@Class · Your trial is confirmed"),
        mimeContent: [{
          mimeType: 'text/plain; charset="utf-8"',
          transferEncoding: "base64",
          content: toBase64(new TextEncoder().encode([
            `${booking.class_title} · ${booking.school_name}`, `${date} · ${body.time}`, "",
            `${el ? "Κωδικός κράτησης" : "Booking code"}: ${booking.code}`, "",
            el ? "Δείξε τον κωδικό όταν φτάσεις στη σχολή." : "Show this code when you arrive at the school.",
            "", el ? "Σε περιμένουμε!" : "See you there!",
          ].join("\r\n"))).match(/.{1,76}/g)!.join("\r\n"),
        }],
      });
      emailSent = true;
    } catch {
      console.error("Could not send booking confirmation email");
    } finally {
      await client.close().catch(() => undefined);
    }
  }
  return json({ code: booking.code, emailSent });
});

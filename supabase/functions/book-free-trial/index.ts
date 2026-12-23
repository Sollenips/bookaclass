import QRCode from "npm:qrcode@1.5.4";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.4.0/mod.ts";
import { memberAccountUrl, memberAccountLinkLabel, memberAccountLinkHtml } from "../_shared/member-account-link.ts";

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

function emailPart(mimeType: "text/plain" | "text/html", value: string) {
  return {
    mimeType: `${mimeType}; charset="utf-8"`,
    transferEncoding: "base64",
    content: toBase64(new TextEncoder().encode(value)).match(/.{1,76}/g)!.join("\r\n"),
  };
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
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
    return json({ error: error?.code === "23505" ? "duplicate" : message.includes("trial_school_limit") ? "trial_school_limit" : message.includes("slot_")
      ? "slot_unavailable" : message.includes("trial_rate_limit") ? "trial_rate_limit" : "booking_failed" }, 400);
  }
  const booking = data as { code: string; class_title: string; school_name: string };
  const { data: bookedRow } = await admin.from("bookings")
    .select("id").eq("booking_code", booking.code).eq("member_id", user.id).maybeSingle();
  const bookingId = bookedRow?.id ?? null;
  let emailSent = false;
  const host = Deno.env.get("SMTP_HOST");
  const username = Deno.env.get("SMTP_USER");
  const password = Deno.env.get("SMTP_PASS");
  if (bookingId && host && username && password) {
    const port = Number(Deno.env.get("SMTP_PORT") ?? "465");
    const client = new SMTPClient({ connection: { hostname: host, port, tls: port === 465, auth: { username, password } } });
    try {
      const checkInUrl = new URL("https://schools.bookaclass.gr/");
      checkInUrl.searchParams.set("check-in", bookingId);
      const qr = await QRCode.toBuffer(checkInUrl.href, { width: 256, margin: 4 });
      const el = body.lang === "el";
      const date = new Intl.DateTimeFormat(el ? "el-GR" : "en-GB", { dateStyle: "long", timeZone: "Europe/Athens" })
        .format(new Date(body.date + "T12:00:00Z"));
      const heading = el ? "Το δοκιμαστικό σου επιβεβαιώθηκε" : "Your free trial is confirmed";
      const lesson = `${booking.class_title} · ${booking.school_name}`;
      const schedule = `${date} · ${body.time}`;
      const codeLabel = el ? "Κωδικός κράτησης" : "Booking code";
      const instructions = el ? "Άνοιξε τη συνημμένη εικόνα και δείξε το QR όταν φτάσεις στη σχολή." : "Open the attached image and show its QR code when you arrive at the school.";
      const farewell = el ? "Σε περιμένουμε!" : "See you there!";
      const plain = [heading, "", lesson, schedule, "", `${codeLabel}: ${booking.code}`, "", instructions, farewell, "", memberAccountLinkLabel(el), memberAccountUrl].join("\r\n");
      const html = `<!doctype html><html lang="${el ? "el" : "en"}"><head><meta charset="utf-8"></head>
        <body><h2>${heading}</h2><p>${escapeHtml(lesson)}<br>${escapeHtml(schedule)}</p>
        <p>${codeLabel}: <strong>${escapeHtml(booking.code)}</strong></p><p>${instructions}<br>${farewell}</p>${memberAccountLinkHtml(el)}</body></html>`;
      await client.send({
        from: `Book@Class <${Deno.env.get("MAIL_FROM") ?? username}>`,
        to: user.email,
        subject: "Book@Class - Booking confirmed",
        attachments: [{
          filename: "bookaclass-check-in.png",
          contentType: "image/png",
          encoding: "base64",
          content: toBase64(qr).match(/.{1,76}/g)!.join("\r\n"),
        }],
        mimeContent: [emailPart("text/plain", plain), emailPart("text/html", html)],
      });
      emailSent = true;
    } catch {
      console.error("Could not send booking confirmation email");
    } finally {
      await client.close().catch(() => undefined);
    }
  }
  return json({ code: booking.code, bookingId, emailSent });
});

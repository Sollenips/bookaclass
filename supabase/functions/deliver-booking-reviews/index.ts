import QRCode from "npm:qrcode@1.5.4";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.4.0/mod.ts";
import { memberAccountUrl, memberAccountLinkLabel, memberAccountLinkHtml } from "../_shared/member-account-link.ts";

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
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = req.headers.get("x-review-worker-secret");
  if (!secret) return new Response(null, { status: 401 });
  const host = Deno.env.get("SMTP_HOST");
  const username = Deno.env.get("SMTP_USER");
  const password = Deno.env.get("SMTP_PASS");
  if (!host || !username || !password) return new Response(null, { status: 503 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const reviewOrigin = Deno.env.get("TRIAL_REVIEW_SITE_URL") ?? "https://book2class.netlify.app/";
  const port = Number(Deno.env.get("SMTP_PORT") ?? "465");
  const { data: job, error } = await db.rpc("claim_booking_review_delivery", { p_secret: secret }).maybeSingle();
  if (error) return new Response(null, { status: error.message === "forbidden" ? 403 : 500 });
  if (!job) {
    const { data: enrollment, error: enrollmentError } = await db
      .rpc("claim_enrollment_confirmation", { p_secret: secret }).maybeSingle();
    if (enrollmentError) return new Response(null, { status: 500 });
    if (!enrollment) return new Response(null, { status: 204 });
    const row = enrollment as { id: string; email: string; title: string; school: string; attempt: number };
    const smtp = new SMTPClient({ connection: { hostname: host, port, tls: port === 465, auth: { username, password } } });
    try {
      const url = new URL("https://schools.bookaclass.gr/");
      url.searchParams.set("check-in", row.id);
      const qr = await QRCode.toBuffer(url.href, { width: 256, margin: 4 });
      const heading = "Η εγγραφή σου επιβεβαιώθηκε";
      const instructions = "Άνοιξε τη συνημμένη εικόνα και δείξε το QR όταν φτάσεις στη σχολή.";
      const lesson = `${row.title} · ${row.school}`;
      const plain = [heading, lesson, instructions, "", memberAccountLinkLabel(true), memberAccountUrl].join("\r\n");
      const html = `<!doctype html><html lang="el"><meta charset="utf-8">
        <h2>${heading}</h2><p>${escapeHtml(lesson)}</p><p>${instructions}</p>${memberAccountLinkHtml(true)}</html>`;
      await smtp.send({
        from: `Book@Class <${Deno.env.get("MAIL_FROM") ?? username}>`,
        to: row.email,
        subject: "Book@Class - Enrollment confirmed",
        mimeContent: [emailPart("text/plain", plain), emailPart("text/html", html)],
        attachments: [{
          filename: "bookaclass-check-in.png", contentType: "image/png",
          encoding: "base64", content: toBase64(qr).match(/.{1,76}/g)!.join("\r\n"),
        }],
      });
      const { error: completionError } = await db.rpc("complete_enrollment_confirmation", {
        p_booking_id: row.id, p_attempt: row.attempt,
      });
      if (completionError) throw completionError;
      return new Response(null, { status: 204 });
    } catch {
      console.error("Could not complete enrollment confirmation delivery");
      return new Response(null, { status: 502 });
    } finally {
      await smtp.close().catch(() => undefined);
    }
  }
  const review = job as { id: string; code: string; email: string; title: string; school: string; attempt: number };
  const url = new URL(reviewOrigin);
  url.hash = new URLSearchParams({ "school-review": review.code }).toString();
  const context = `${review.title} · ${review.school}`;
  const heading = "Πώς σου φάνηκε το μάθημά σου;";
  const action = "Αξιολόγησε το μάθημα";
  const plain = [heading, context, "", action, url.href, "", "Book@Class"].join("\r\n");
  const html = `<!doctype html><html lang="el"><head><meta charset="utf-8"></head>
    <body><h2>${heading}</h2><p>${escapeHtml(context)}</p>
    <p><a href="${escapeHtml(url.href)}">${action}</a></p><p>Book@Class</p></body></html>`;
  const smtp = new SMTPClient({ connection: { hostname: host, port, tls: port === 465, auth: { username, password } } });
  try {
    await smtp.send({
      from: `Book@Class <${Deno.env.get("MAIL_FROM") ?? username}>`,
      to: review.email,
      subject: "Book@Class - Review your class",
      mimeContent: [emailPart("text/plain", plain), emailPart("text/html", html)],
    });
    const { error: completionError } = await db.rpc("complete_booking_review_delivery", {
      p_booking_id: review.id, p_attempt: review.attempt,
    });
    if (completionError) throw completionError;
    return new Response(null, { status: 204 });
  } catch {
    console.error("Could not complete booking review delivery");
    return new Response(null, { status: 502 });
  } finally {
    await smtp.close().catch(() => undefined);
  }
});

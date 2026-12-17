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
  const authorization = req.headers.get("authorization");
  if (!authorization) return json({ error: "sign_in_required" }, 401);

  const body = await req.json().catch(() => null);
  if (!body || typeof body.booking_id !== "string") return json({ error: "invalid_booking" }, 400);

  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: booking, error: bookingError } = await client.from("bookings")
    .select("booker_name,booker_email,classes(title),stores(name)")
    .eq("id", body.booking_id).eq("kind", "trial").maybeSingle();
  if (bookingError || !booking) return json({ error: "booking_unavailable" }, 404);

  // The existing RPC verifies administrator access and booking eligibility.
  const { data: code, error: inviteError } = await client.rpc("issue_school_review_invite", {
    target_booking: body.booking_id,
  });
  if (inviteError || typeof code !== "string") return json({ error: "review_invite_unavailable" }, 403);

  const url = new URL(Deno.env.get("TRIAL_REVIEW_SITE_URL") ?? "https://book2class.netlify.app/");
  url.hash = new URLSearchParams({ "school-review": code }).toString();
  const host = Deno.env.get("SMTP_HOST");
  const username = Deno.env.get("SMTP_USER");
  const password = Deno.env.get("SMTP_PASS");
  if (!host || !username || !password) return json({ url: url.href, emailSent: false });

  const el = body.lang === "el";
  const firstName = booking.booker_name.trim().split(/\s+/)[0];
  const lesson = Array.isArray(booking.classes) ? booking.classes[0]?.title : booking.classes?.title;
  const school = Array.isArray(booking.stores) ? booking.stores[0]?.name : booking.stores?.name;
  const context = [lesson, school].filter(Boolean).join(" \u00b7 ");
  const greeting = el ? `\u0393\u03b5\u03b9\u03b1 \u03c3\u03bf\u03c5, ${firstName}!` : `Hi, ${firstName}!`;
  const heading = el ? "\u03a0\u03ce\u03c2 \u03c3\u03bf\u03c5 \u03c6\u03ac\u03bd\u03b7\u03ba\u03b5 \u03c4\u03bf \u03b4\u03bf\u03ba\u03b9\u03bc\u03b1\u03c3\u03c4\u03b9\u03ba\u03cc \u03c3\u03bf\u03c5;" : "How was your free trial?";
  const action = el ? "\u0391\u03be\u03b9\u03bf\u03bb\u03cc\u03b3\u03b7\u03c3\u03b5 \u03c4\u03bf \u03bc\u03ac\u03b8\u03b7\u03bc\u03b1" : "Review the class";
  const plain = [greeting, heading, context, "", action, url.href, "", "Book@Class"].join("\r\n");
  const html = `<!doctype html><html lang="${el ? "el" : "en"}"><head><meta charset="utf-8"></head>
    <body><p>${escapeHtml(greeting)}</p><h2>${heading}</h2><p>${escapeHtml(context)}</p>
    <p><a href="${url.href}">${action}</a></p><p>Book@Class</p></body></html>`;
  const port = Number(Deno.env.get("SMTP_PORT") ?? "465");
  const smtp = new SMTPClient({ connection: { hostname: host, port, tls: port === 465, auth: { username, password } } });
  try {
    await smtp.send({
      from: `Book@Class <${Deno.env.get("MAIL_FROM") ?? username}>`,
      to: booking.booker_email,
      subject: "Book@Class - Review your free trial",
      mimeContent: [emailPart("text/plain", plain), emailPart("text/html", html)],
    });
    return json({ url: url.href, emailSent: true });
  } catch {
    console.error("Could not send trial review email");
    return json({ url: url.href, emailSent: false });
  } finally {
    await smtp.close().catch(() => undefined);
  }
});

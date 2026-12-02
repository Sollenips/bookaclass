import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { SMTPClient } from "https://deno.land/x/denomailer@1.4.0/mod.ts";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const emailAddress = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function digest(token: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sendMail(to: string, subject: string, content: string) {
  const hostname = Deno.env.get("SMTP_HOST");
  const username = Deno.env.get("SMTP_USER");
  const password = Deno.env.get("SMTP_PASS");
  const from = Deno.env.get("MAIL_FROM") ?? username;
  const port = Number(Deno.env.get("SMTP_PORT") ?? "465");
  if (!hostname || !username || !password || !from || !emailAddress.test(from) || !emailAddress.test(to) || port !== 465) {
    throw new Error("Missing encrypted SMTP configuration");
  }
  const client = new SMTPClient({ connection: { hostname, port, tls: true, auth: { username, password } } });
  let timer: number | undefined;
  try {
    await Promise.race([
      client.send({ from, to, subject, content }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("SMTP timeout")), 20_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    try {
      await client.close();
    } catch {
      // The send result takes precedence over a connection-close error.
    }
  }
}

async function sendReceipt(id: string) {
  const { data: acceptance, error } = await db.from("school_agreement_acceptances").select("*")
    .eq("application_id", id).maybeSingle();
  if (error || !acceptance) return false;
  const claim = await db.rpc("claim_school_agreement_receipt", { p_application: id });
  if (claim.error) return false;
  if (!claim.data) {
    const receipt = await db.from("school_agreement_receipts").select("delivery").eq("application_id", id).maybeSingle();
    return receipt.data?.delivery === "sent";
  }
  let delivery = "sent";
  try {
    await sendMail(acceptance.email, "Book a Class - Agreement copy", [
      `Έκδοση ${acceptance.version}`, acceptance.school_name, acceptance.address, acceptance.email,
      `Εκπρόσωπος: ${acceptance.representative} (${acceptance.representative_role})`,
      `Χρόνος αποδοχής (UTC): ${acceptance.accepted_at}`,
      "Καταγράφηκαν η αποδοχή των όρων, η ενημέρωση απορρήτου και η δήλωση εξουσιοδότησης.",
      "", acceptance.agreement_text, "", acceptance.privacy_text,
    ].join("\n"));
  } catch {
    delivery = "failed";
  }
  const saved = await db.from("school_agreement_receipts").update({ delivery }).eq("application_id", id);
  return !saved.error && delivery === "sent";
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  let site: URL;
  try {
    site = new URL(Deno.env.get("SCHOOL_AGREEMENT_SITE_URL") ?? "");
    if (site.protocol !== "https:" && site.hostname !== "localhost") throw new Error("Invalid origin");
  } catch {
    return new Response(null, { status: 503 });
  }
  const headers = {
    "Access-Control-Allow-Origin": site.origin,
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "Content-Type": "application/json",
    "Vary": "Origin",
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (origin && origin !== site.origin) return json({ error: "forbidden" }, 403);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  try {
    const raw = await req.text();
    if (raw.length > 4096) return json({ error: "invalid" }, 400);
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object") return json({ error: "invalid" }, 400);
    if (body.action === "invite" || body.action === "retry_copy") {
      const bearer = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
      if (!bearer) return json({ error: "forbidden" }, 403);
      const { data: { user }, error: authError } = await db.auth.getUser(bearer);
      if (authError || !user) return json({ error: "forbidden" }, 403);
      const asCaller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: `Bearer ${bearer}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      if (typeof body.applicationId !== "string" || !uuid.test(body.applicationId)) return json({ error: "invalid" }, 400);
      const allowed = await asCaller.rpc("admin_school_agreement", { p_application: body.applicationId });
      if (allowed.error || !allowed.data) return json({ error: "forbidden" }, 403);
      if (body.action === "retry_copy") return json({ copy_sent: await sendReceipt(body.applicationId) });
      if (typeof body.email !== "string" || body.verified !== true) return json({ error: "unverified" }, 400);
      const email = body.email.trim().toLowerCase();
      if (email.length > 254 || !emailAddress.test(email)) return json({ error: "invalid" }, 400);

      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const issued = await db.rpc("issue_school_agreement", {
        p_application: body.applicationId, p_admin: user.id, p_email: email, p_hash: await digest(token),
      });
      if (issued.error) return json({ error: "server" }, 500);
      if (issued.data.error) return json({ error: issued.data.error });
      const link = new URL(site.origin);
      link.searchParams.set("school-partner-agreement", "1");
      link.hash = token;
      let delivery = "sent";
      try {
        await sendMail(email, "Book a Class - School partnership", [
          "Διαβάστε και αποδεχθείτε το ιδιωτικό συμφωνητικό συνεργασίας της σχολής σας.",
          "Ο σύνδεσμος ισχύει για 72 ώρες και επιτρέπει μία αποδοχή.",
          link.href,
        ].join("\n\n"));
      } catch {
        delivery = "failed";
      }
      const saved = await db.from("school_agreement_invitations").update({ delivery }).eq("id", issued.data.id);
      if (saved.error) return json({ error: "server" }, 500);
      return json({ delivery });
    }

    if (!["view", "accept"].includes(body.action) || typeof body.token !== "string" || !/^[a-f0-9]{64}$/.test(body.token)) {
      return json({ error: "invalid" }, 400);
    }
    if (body.action === "accept" && (!body.acceptance || typeof body.acceptance.name !== "string" ||
      typeof body.acceptance.role !== "string")) return json({ error: "invalid" }, 400);
    const result = await db.rpc("redeem_school_agreement", {
      p_hash: await digest(body.token),
      p_accept: body.action === "accept" ? body.acceptance : null,
      p_agent: (req.headers.get("user-agent") ?? "").slice(0, 500),
    });
    if (result.error) return json({ error: "server" }, 500);
    if (!result.data) return json({ error: "unavailable" });
    if (result.data.error || body.action === "view") return json(result.data);
    const copySent = await sendReceipt(result.data.application_id).catch(() => false);
    return json({ accepted_at: result.data.accepted_at, copy_sent: copySent });
  } catch {
    return json({ error: "invalid" }, 400);
  }
});

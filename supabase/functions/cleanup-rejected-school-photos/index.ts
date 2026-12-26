import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, message: string) => new Response(JSON.stringify({ message }), { status, headers });
const columns = ["image_url", "photo_url_1", "photo_url_2", "photo_url_3", "photo_url_4"] as const;
const pathPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(?:image_url|photo_url_[1-4])\.(?:jpg|jpeg|png|webp)$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return reply(200, "OK");
  if (req.method !== "POST") return reply(405, "Method not allowed");
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !key) return reply(503, "Unavailable");
  const authorization = req.headers.get("authorization") || "";
  const token = authorization.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply(401, "Unauthorized");
  const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const { data: user, error: authError } = await caller.auth.getUser(token);
  if (authError || !user.user) return reply(401, "Unauthorized");
  const { data: admin, error: adminError } = await caller.rpc("is_admin");
  if (adminError || !admin) return reply(403, "Forbidden");
  let id: string;
  try {
    id = (await req.json()).id;
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return reply(400, "Invalid id");
  } catch { return reply(400, "Invalid request"); }
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data: application, error } = await db.from("pre_registrations")
    .select("id,approved_at,rejected_at,image_url,photo_url_1,photo_url_2,photo_url_3,photo_url_4")
    .eq("id", id).maybeSingle();
  if (error || !application || !application.rejected_at || application.approved_at) return reply(409, "Application is not rejected");
  let failed = false;
  for (const column of columns) {
    const original = application[column];
    if (typeof original !== "string") continue;
    let path = original;
    if (original.startsWith(url + "/storage/v1/object/public/school-photos/")) {
      path = original.slice((url + "/storage/v1/object/public/school-photos/").length);
    }
    if (!pathPattern.test(path)) continue;
    const { data: safe, error: checkError } = await db.rpc("can_delete_rejected_school_photo", { p_id: id, p_path: path });
    if (checkError) { failed = true; continue; }
    if (!safe) continue;
    const { error: removeError } = await db.storage.from("school-photos").remove([path]);
    if (removeError) { failed = true; continue; }
    const { error: updateError } = await db.from("pre_registrations").update({ [column]: null })
      .eq("id", id).eq(column, original).not("rejected_at", "is", null).is("approved_at", null);
    if (updateError) failed = true;
  }
  return reply(failed ? 503 : 200, failed ? "Cleanup incomplete; retry" : "Cleanup complete");
});

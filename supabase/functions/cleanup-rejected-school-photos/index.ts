import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, message: string, counts = {}) =>
  new Response(JSON.stringify({ message, ...counts }), { status, headers });
const columns = ["image_url", "photo_url_1", "photo_url_2", "photo_url_3", "photo_url_4"] as const;
const schoolPath = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(?:image_url|photo_url_[1-4])\.(?:jpg|jpeg|png|webp)$/i;
const studioPath = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|jpeg|png|webp)$/i;
type Db = ReturnType<typeof createClient>;

// Old applications used the shared studio-images bucket. Check all image
// references before removing an object from that bucket.
async function referencedElsewhere(db: Db, id: string, path: string) {
  const tables = [
    ["pre_registrations", "id,image_url,photo_url_1,photo_url_2,photo_url_3,photo_url_4,branch_details,schedule_rows"],
    ["stores", "id,image_url,photo_url_1,photo_url_2,photo_url_3,photo_url_4"],
    ["classes", "id,image_url,monthly_packages"],
    ["teachers", "id,photo_url"],
  ] as const;
  for (const [table, fields] of tables) {
    for (let offset = 0; ; offset += 500) {
      let query = db.from(table).select(fields).order("id").range(offset, offset + 499);
      if (table === "pre_registrations") query = query.neq("id", id);
      const { data, error } = await query;
      if (error || !data) throw new Error("Reference check failed");
      if (data.some(row => JSON.stringify(row).toLowerCase().includes(path.toLowerCase()))) return true;
      if (data.length < 500) break;
    }
  }
  return false;
}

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
    .select("id,role,store_id,approved_at,rejected_at,image_url,photo_url_1,photo_url_2,photo_url_3,photo_url_4")
    .eq("id", id).maybeSingle();
  if (error || !application || application.role !== "store" || application.store_id ||
      !application.rejected_at || application.approved_at) return reply(409, "Application is not eligible");
  let failed = false;
  let removed = 0;
  let retained = 0;
  let unlinked = 0;
  for (const column of columns) {
    const original = application[column];
    if (typeof original !== "string" || !original.trim()) continue;
    let bucket = "school-photos";
    let path = original;
    const schoolPrefix = url + "/storage/v1/object/public/school-photos/";
    const studioPrefix = url + "/storage/v1/object/public/studio-images/";
    if (original.startsWith(studioPrefix)) {
      bucket = "studio-images";
      path = original.slice(studioPrefix.length);
      if (!studioPath.test(path)) { retained++; continue; }
    } else {
      if (original.startsWith(schoolPrefix)) path = original.slice(schoolPrefix.length);
      if (!schoolPath.test(path)) { retained++; continue; }
    }
    try {
      if (bucket === "studio-images") {
        if (await referencedElsewhere(db, id, path)) { retained++; continue; }
      } else {
        const { data: safe, error: checkError } = await db.rpc("can_delete_rejected_school_photo", { p_id: id, p_path: path });
        if (checkError) throw checkError;
        if (!safe) { retained++; continue; }
      }
      const { data: deleted, error: removeError } = await db.storage.from(bucket).remove([path]);
      if (removeError) throw removeError;
      const { data: updated, error: updateError } = await db.from("pre_registrations").update({ [column]: null })
        .eq("id", id).eq(column, original).not("rejected_at", "is", null).is("approved_at", null).select("id");
      if (updateError || !updated?.length) throw updateError ?? new Error("Application changed");
      removed += deleted?.length ?? 0;
      unlinked++;
    } catch { failed = true; }
  }
  return reply(failed ? 503 : 200, failed ? "Cleanup incomplete; retry" : "Cleanup complete", { removed, retained, unlinked });
});

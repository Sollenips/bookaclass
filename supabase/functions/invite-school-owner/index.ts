import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const redirectTo = "https://schools.bookaclass.gr/?setup=owner";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, message?: string) {
  return Response.json(message ? { message } : { sent: true }, { status, headers: cors });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return reply(405, "Method not allowed");

  const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401, "Sign in again");
  const { data: { user }, error: authError } = await service.auth.getUser(token);
  if (authError || !user) return reply(401, "Sign in again");
  const admin = await service.from("app_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (admin.error) return reply(500, "Could not verify administrator access");
  if (!admin.data) return reply(403, "Administrator access required");

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const storeId = typeof body?.storeId === "string" ? body.storeId : "";
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(storeId)) {
    return reply(400, "Invalid school");
  }

  const school = await service.from("stores").select("id").eq("id", storeId).maybeSingle();
  if (school.error) return reply(500, "Could not verify the school");
  if (!school.data) return reply(404, "School not found");

  if (body?.action === "status") {
    const { data: owners, error: ownersError } = await service.from("store_owners")
      .select("user_id").eq("store_id", storeId);
    if (ownersError) return reply(500, "Could not load school owners");

    const accounts = await Promise.all(owners.map(({ user_id }) => service.auth.admin.getUserById(user_id)));
    if (accounts.some(({ error }) => error)) return reply(500, "Could not load invitation status");
    return Response.json({
      owners: accounts.flatMap(({ data: { user } }) => user?.email ? [{
        email: user.email,
        confirmed: Boolean(user.email_confirmed_at),
      }] : []),
    }, { headers: cors });
  }

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return reply(400, "Invalid email");
  }

  // Reserve the email for this school without moving an existing invitation.
  const reservation = await service.from("studio_owner_invites")
    .upsert({ email, store_id: storeId }, { onConflict: "email", ignoreDuplicates: true });
  if (reservation.error) return reply(500, "Could not reserve the owner invitation");
  const pending = await service.from("studio_owner_invites").select("store_id").eq("email", email).maybeSingle();
  if (pending.error) return reply(500, "Could not verify the owner invitation");
  if (pending.data?.store_id !== storeId) return reply(409, "This email already has another school invitation");

  const { data, error } = await service.auth.admin.inviteUserByEmail(email, { redirectTo });
  if (error || !data.user) return reply(error?.status === 429 ? 429 : 409, error?.message ?? "Could not send invitation");

  // Some databases already attach the owner during auth user creation.
  const owner = await service.from("store_owners")
    .upsert({ user_id: data.user.id, store_id: storeId }, { onConflict: "user_id,store_id", ignoreDuplicates: true });
  if (owner.error) {
    console.error("Could not link invited owner", owner.error.code);
    return reply(500, "Email sent, but the school could not be linked. Contact the administrator.");
  }
  await service.from("studio_owner_invites").delete().eq("email", email).eq("store_id", storeId);
  return reply(200);
});

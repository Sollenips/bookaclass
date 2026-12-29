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

  const school = await service.from("stores").select("id, published_at").eq("id", storeId).maybeSingle();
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

  // Only an authenticated administrator can attach an existing account.
  // Reuse it without creating a second user or changing its password.
  const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false },
  });
  if (school.data.published_at) {
    const existing = await caller.rpc("admin_link_existing_school_owner", { p_store_id: storeId, p_email: email });
    if (existing.error) return reply(500, "Could not link the existing owner account");
    if (existing.data === true) return Response.json({ linked: true, created: false, sent: false }, { headers: cors });
  }
  if (body?.action === "link-existing") return reply(404, "No existing account for this email");

  const creatingAccess = body?.action === "create-access";
  const password = typeof body?.password === "string" ? body.password : "";
  if (creatingAccess && !school.data.published_at) return reply(409, "School is not published");
  const validPassword = [...password].length >= 8
    && /\d/.test(password) && /[\p{P}\p{S}]/u.test(password)
    && new TextEncoder().encode(password).length <= 72;
  if (creatingAccess && !validPassword) {
    return reply(400, "Invalid password");
  }

  // Reserve the email for this school without moving an existing invitation.
  const reservation = await service.from("studio_owner_invites")
    .upsert({ email, store_id: storeId }, { onConflict: "email", ignoreDuplicates: true }).select("email");
  if (reservation.error) return reply(500, "Could not reserve the owner invitation");
  const pending = await service.from("studio_owner_invites").select("store_id").eq("email", email).maybeSingle();
  if (pending.error) return reply(500, "Could not verify the owner invitation");
  if (pending.data?.store_id !== storeId) return reply(409, "This email already has another school invitation");

  const { data, error } = creatingAccess
    ? await service.auth.admin.createUser({ email, password, email_confirm: true })
    : await service.auth.admin.inviteUserByEmail(email, { redirectTo });
  if (error || !data.user) {
    if (!creatingAccess) return reply(error?.status === 429 ? 429 : 409, error?.message ?? "Could not send invitation");
    if (reservation.data?.length) {
      await service.from("studio_owner_invites").delete().eq("email", email).eq("store_id", storeId);
    }
    const duplicate = error?.code === "email_exists" || error?.code === "user_already_exists";
    return reply(duplicate ? 409 : 400, duplicate ? "Email already registered" : "Could not create owner account");
  }

  // Some databases already attach the owner during auth user creation.
  const owner = await service.from("store_owners")
    .upsert({ user_id: data.user.id, store_id: storeId }, { onConflict: "user_id,store_id", ignoreDuplicates: true });
  if (owner.error) {
    console.error("Could not link invited owner", owner.error.code);
    if (creatingAccess) {
      const rollback = await service.auth.admin.deleteUser(data.user.id);
      if (rollback.error) console.error("Could not roll back new owner account", rollback.error.code);
      if (reservation.data?.length) {
        await service.from("studio_owner_invites").delete().eq("email", email).eq("store_id", storeId);
      }
      return reply(500, "Could not link owner account");
    }
    return reply(500, "Email sent, but the school could not be linked. Contact the administrator.");
  }
  await service.from("studio_owner_invites").delete().eq("email", email).eq("store_id", storeId);
  return creatingAccess ? Response.json({ created: true }, { headers: cors }) : reply(200);
});

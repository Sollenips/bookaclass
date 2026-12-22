import { returnUrl, serviceClient, stripeRequest, testKey } from "../_shared/stripe-test.ts";
import { testPricing } from "../_shared/stripe-test-pricing.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" });
  const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(401, { error: "sign_in_required" });
  const db = serviceClient();
  const { data: { user }, error: authError } = await db.auth.getUser(token);
  if (authError || !user) return reply(401, { error: "sign_in_required" });
  const admin = await db.from("app_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (admin.error || !admin.data) return reply(403, { error: "admin_required" });
  const body = await req.json().catch(() => null);
  try {
    testKey();
    const account = await db.from("stripe_test_accounts").select("account_id").eq("admin_id", user.id).maybeSingle();
    if (account.error) throw new Error("database_error");
    let accountId: string | null = account.data?.account_id ?? null;
    if (body?.action === "status") {
      await stripeRequest("balance");
      const payments = await db.from("stripe_test_payments").select("id,amount_cents,fee_cents,status,created_at,connected_account")
        .eq("admin_id", user.id).order("created_at", { ascending: false }).limit(10);
      if (payments.error) throw new Error("database_error");
      const connected = accountId ? await stripeRequest("accounts/" + accountId) : null;
      return reply(200, { configured: true, connected: connected?.charges_enabled === true && connected?.capabilities?.transfers === "active", account: !!accountId, payments: payments.data });
    }
    if (body?.action === "onboard") {
      const url = returnUrl();
      if (!accountId) {
        const created = await stripeRequest("accounts", new URLSearchParams({
          type: "express", country: "GR", "capabilities[transfers][requested]": "true",
          "capabilities[card_payments][requested]": "true",
        }), "bookaclass-test-account-" + user.id);
        accountId = created.id;
        const saved = await db.from("stripe_test_accounts").upsert({ admin_id: user.id, account_id: accountId }, { onConflict: "admin_id", ignoreDuplicates: true });
        if (saved.error) throw new Error("database_error");
        const canonical = await db.from("stripe_test_accounts").select("account_id").eq("admin_id", user.id).single();
        if (canonical.error) throw new Error("database_error");
        accountId = canonical.data.account_id;
      }
      const link = await stripeRequest("account_links", new URLSearchParams({
        account: accountId!, type: "account_onboarding", refresh_url: url, return_url: url,
      }));
      return reply(200, { url: link.url });
    }
    if (body?.action === "checkout") {
      const url = returnUrl();
      if (!Deno.env.get("STRIPE_TEST_WEBHOOK_SECRET")?.startsWith("whsec_")) throw new Error("webhook_missing");
      let destination: string | null = null;
      if (body.connected === true) {
        if (!accountId) return reply(409, { error: "connect_not_ready" });
        const connected = await stripeRequest("accounts/" + accountId);
        if (!connected.charges_enabled || !connected.capabilities?.transfers || connected.capabilities.transfers !== "active") {
          return reply(409, { error: "connect_not_ready" });
        }
        destination = accountId;
      }
      // The administrator selects a simulated scenario. Prices are server-controlled.
      const { amount, fee } = testPricing(body.firstEnrollment !== false);
      const id = crypto.randomUUID();
      const saved = await db.from("stripe_test_payments").insert({
        id, admin_id: user.id, amount_cents: amount, fee_cents: fee, connected_account: destination,
      });
      if (saved.error) throw new Error("database_error");
      const params = new URLSearchParams({
        mode: "payment", success_url: url, cancel_url: url,
        "line_items[0][price_data][currency]": "eur",
        "line_items[0][price_data][unit_amount]": String(amount),
        "line_items[0][price_data][product_data][name]": "Book@Class — test enrollment",
        "line_items[0][quantity]": "1", "metadata[test_payment_id]": id,
      });
      if (destination) {
        params.set("payment_intent_data[application_fee_amount]", String(fee));
        params.set("payment_intent_data[transfer_data][destination]", destination);
      }
      const checkout = await stripeRequest("checkout/sessions", params, "bookaclass-test-checkout-" + id);
      const updated = await db.from("stripe_test_payments").update({ session_id: checkout.id, status: "open" }).eq("id", id).eq("status", "created");
      if (updated.error) throw new Error("database_error");
      return reply(200, { url: checkout.url });
    }
    return reply(400, { error: "unknown_action" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "configuration_error";
    return reply(503, { error: ["test_key_missing","return_url_missing","invalid_return_url","webhook_missing"].includes(message) ? message : "stripe_test_unavailable" });
  }
});

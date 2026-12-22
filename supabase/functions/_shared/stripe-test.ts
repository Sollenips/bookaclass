import { createClient } from "npm:@supabase/supabase-js@2.57.4";

export function testKey() {
  const key = Deno.env.get("STRIPE_TEST_SECRET_KEY");
  if (!key?.startsWith("sk_test_")) throw new Error("test_key_missing");
  return key;
}

export function serviceClient() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function stripeRequest(path: string, params?: URLSearchParams, idempotencyKey?: string) {
  const response = await fetch("https://api.stripe.com/v1/" + path, {
    method: params ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + testKey(),
      ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    ...(params ? { body: params } : {}),
  });
  if (!response.ok) throw new Error("stripe_request_failed");
  const data = await response.json();
  if (data.livemode === true) throw new Error("live_mode_forbidden");
  return data;
}

export function returnUrl() {
  const raw = Deno.env.get("STRIPE_TEST_RETURN_URL");
  if (!raw) throw new Error("return_url_missing");
  const url = new URL(raw);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "localhost")) {
    throw new Error("invalid_return_url");
  }
  return url.toString();
}

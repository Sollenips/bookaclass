import Stripe from "npm:stripe@17.7.0";
import { serviceClient, testKey } from "../_shared/stripe-test.ts";

// Deploy with JWT verification disabled. Stripe authenticates with its signature.
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("STRIPE_TEST_WEBHOOK_SECRET");
  if (!secret) return new Response("Not configured", { status: 503 });
  let event: Stripe.Event;
  try {
    const stripe = new Stripe(testKey(), { httpClient: Stripe.createFetchHttpClient() });
    const signature = req.headers.get("stripe-signature");
    if (!signature) return new Response("Missing signature", { status: 400 });
    event = await stripe.webhooks.constructEventAsync(
      await req.text(), signature, secret, undefined, Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return new Response("Invalid signature or configuration", { status: 400 });
  }
  if (event.livemode) return new Response("Test events only", { status: 400 });
  const statuses: Record<string, string> = {
    "checkout.session.completed": "paid",
    "checkout.session.async_payment_succeeded": "paid",
    "checkout.session.async_payment_failed": "failed",
    "checkout.session.expired": "expired",
  };
  const status = statuses[event.type];
  if (!status) return new Response("Ignored");
  const session = event.data.object as Stripe.Checkout.Session;
  const id = session.metadata?.test_payment_id;
  if (!id || !/^[\da-f-]{36}$/i.test(id)) return new Response("Ignored");
  if (status === "paid" && session.payment_status !== "paid") return new Response("Awaiting payment");
  const db = serviceClient();
  const record = await db.from("stripe_test_payments").select("id,amount_cents,session_id,status").eq("id", id).maybeSingle();
  if (record.error) return new Response("Database unavailable", { status: 500 });
  if (!record.data || (record.data.session_id && record.data.session_id !== session.id)
    || session.currency !== "eur" || session.amount_total !== record.data.amount_cents) {
    return new Response("Unknown payment", { status: 400 });
  }
  // Repeated or out-of-order events cannot downgrade a paid payment.
  const result = await db.from("stripe_test_payments").update({
    session_id: session.id, status, updated_at: new Date().toISOString(),
  }).eq("id", id).neq("status", "paid");
  if (result.error) return new Response("Database unavailable", { status: 500 });
  return new Response("OK");
});

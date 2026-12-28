import { admin, configured, env, iso, planId, razorpay } from "../_shared/membership.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("MEMBERSHIP_RAZORPAY_WEBHOOK_SECRET");
  if (!configured() || !secret) return new Response(null, { status: 503 });
  const signature = req.headers.get("x-razorpay-signature") || "";
  if (!/^[0-9a-fA-F]{64}$/.test(signature)) return new Response(null, { status: 401 });
  const raw = await req.arrayBuffer();
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const bytes = Uint8Array.from(signature.match(/../g)!, (value) => parseInt(value, 16));
  if (!await crypto.subtle.verify("HMAC", key, bytes, raw)) return new Response(null, { status: 401 });
  try {
    const payload = JSON.parse(new TextDecoder().decode(raw));
    const kinds = ["subscription.authenticated", "subscription.charged", "subscription.cancelled",
      "subscription.completed", "subscription.expired"];
    if (!kinds.includes(payload.event)) return new Response("ignored");
    const subscription = payload.payload?.subscription?.entity;
    if (!subscription?.id || subscription.plan_id !== planId()) return new Response("ignored");
    let payment = payload.payload?.payment?.entity;
    // Authentication events may contain only the subscription. Verify the
    // signup invoice and captured payment directly with Razorpay in that case.
    if (payload.event === "subscription.authenticated" && !payment) {
      const invoices = await razorpay("invoices?subscription_id=" + encodeURIComponent(subscription.id));
      const invoice = invoices.items?.find((item: any) =>
        item.subscription_id === subscription.id && item.status === "paid" &&
        item.amount_paid === 100 && item.currency === "INR" && /^pay_[a-zA-Z0-9]+$/.test(item.payment_id));
      if (!invoice) return new Response("Signup invoice not verified", { status: 503 });
      payment = await razorpay("payments/" + invoice.payment_id);
      if (payment.invoice_id !== invoice.id) return new Response("Signup linkage not verified", { status: 422 });
    }
    const charged = payload.event === "subscription.charged";
    if (payload.event === "subscription.authenticated" &&
        (!["authorized", "captured"].includes(payment?.status) ||
         payment.amount !== 100 || payment.currency !== "INR")) {
      return new Response("Signup payment not verified", { status: 422 });
    }
    if (charged && (payment?.status !== "captured" || payment.amount !== 49900 ||
        payment.currency !== "INR" || !Number.isInteger(subscription.current_end))) {
      return new Response("Unexpected renewal details", { status: 422 });
    }
    const { data, error } = await admin().rpc("cyvanta_record_membership_event", {
      event_id: req.headers.get("x-razorpay-event-id") || payload.event + ":" + subscription.id + ":" + payload.created_at,
      subscription_id: subscription.id, event_kind: payload.event,
      occurred_at: iso(payload.created_at),
      access_until: charged ? iso(subscription.current_end) : null,
    });
    if (error || !data) return new Response("Membership event not persisted", { status: 503 });
    return new Response("ok");
  } catch {
    return new Response("Invalid membership event", { status: 400 });
  }
});

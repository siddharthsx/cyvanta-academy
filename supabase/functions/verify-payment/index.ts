import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const authorization = req.headers.get("Authorization") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Payment verification is not configured." }, 503);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return json({ error: "Authentication required." }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON request." }, 400);
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
  if (
    typeof razorpay_order_id !== "string" || razorpay_order_id.length < 6 || razorpay_order_id.length > 100 ||
    typeof razorpay_payment_id !== "string" || razorpay_payment_id.length < 6 || razorpay_payment_id.length > 100 ||
    typeof razorpay_signature !== "string" || !/^[a-f0-9]{64}$/i.test(razorpay_signature)
  ) {
    return json({ error: "Payment details are incomplete or invalid." }, 400);
  }

  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
  if (!keyId || !keySecret) return json({ error: "Payment verification is not configured." }, 503);

  // Validate the checkout signature on every attempt, including retries.
  const expectedSignature = await hmacHex(keySecret, `${razorpay_order_id}|${razorpay_payment_id}`);
  if (!constantTimeEqual(expectedSignature, razorpay_signature.toLowerCase())) {
    return json({ error: "Payment signature invalid." }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: order, error: orderError } = await admin
    .from("cyvanta_orders")
    .select("id,user_id,amount_paise,currency,status,razorpay_payment_id")
    .eq("razorpay_order_id", razorpay_order_id)
    .maybeSingle();

  if (
    orderError || !order || order.user_id !== user.id ||
    !Number.isInteger(order.amount_paise) || order.amount_paise < 100 || order.currency !== "INR"
  ) {
    return json({ error: "Order could not be verified." }, 400);
  }
  if (order.status === "failed") return json({ error: "This order is marked as failed. Please contact support." }, 409);
  if (order.razorpay_payment_id && order.razorpay_payment_id !== razorpay_payment_id) {
    return json({ error: "This order is already associated with a different payment." }, 409);
  }

  // Always re-check Razorpay, even if the local order is already marked paid.
  // This lets a retry repair an entitlement if an earlier activation attempt failed.
  let paymentResponse: Response;
  try {
    paymentResponse = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`,
      { headers: { "Authorization": "Basic " + btoa(`${keyId}:${keySecret}`) } },
    );
  } catch {
    return json({ error: "Could not reach Razorpay. Please retry verification shortly." }, 502);
  }

  let payment: Record<string, unknown>;
  try {
    payment = await paymentResponse.json();
  } catch {
    return json({ error: "Razorpay returned an unreadable payment response." }, 502);
  }
  if (
    !paymentResponse.ok || payment.order_id !== razorpay_order_id ||
    payment.amount !== order.amount_paise || payment.currency !== "INR" || payment.status !== "captured"
  ) {
    return json({ error: "Razorpay has not confirmed a captured payment for this exact order amount." }, 402);
  }

  // The database RPC performs the paid-state update and entitlement grant in one
  // transaction. It is idempotent, so the learner can safely retry after failures.
  const { data: result, error: finalizeError } = await admin.rpc("cyvanta_finalize_payment", {
    p_order_id: order.id,
    p_user_id: user.id,
    p_razorpay_payment_id: razorpay_payment_id,
  });

  if (finalizeError || !result?.success) {
    console.error("Payment finalization failed", finalizeError?.message || result);
    return json({
      verified: true,
      access_activated: false,
      retryable: true,
      message: "Payment is confirmed by Razorpay, but course access could not yet be activated. Please retry verification; do not pay again.",
    }, 503);
  }

  const { error: referralError } = await admin.rpc("cyvanta_record_referral_conversion", { p_order_id: order.id });
  if (referralError) console.error("Referral conversion will be reconciled by the payment webhook:", referralError.message);

  // Browser attribution is opt-in, off by default, and never exposed for test payments.
  // The UUID is an opaque, stable per-order event ID; no Razorpay or customer ID is shared.
  const pixelId = Deno.env.get("META_DATASET_ID") || "";
  const marketingEnabled = Deno.env.get("META_PURCHASE_TRACKING_ENABLED") === "true";
  const marketingPurchase = marketingEnabled && keyId.startsWith("rzp_live_") && /^[0-9]{10,25}$/.test(pixelId)
    ? { pixel_id: pixelId, event_id: `cyvanta-purchase-${order.id}`, amount_paise: order.amount_paise, currency: "INR" }
    : undefined;

  return json({
    verified: true,
    access_activated: true,
    marketing_purchase: marketingPurchase,
    already_processed: Boolean(result.already_processed),
    access: "ACADEMY_ALL_ACCESS",
  });
});

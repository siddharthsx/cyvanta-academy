import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

async function hmacHex(secret: string, message: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, message);
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b) || a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

async function razorpayGet(
  keyId: string,
  keySecret: string,
  resource: string,
): Promise<{ ok: boolean; data: Record<string, unknown> | null }> {
  let response: Response;
  try {
    response = await fetch(`https://api.razorpay.com/v1/${resource}`, {
      headers: { "Authorization": "Basic " + btoa(`${keyId}:${keySecret}`) },
    });
  } catch {
    return { ok: false, data: null };
  }
  try {
    const data = asRecord(await response.json());
    return { ok: response.ok, data };
  } catch {
    return { ok: false, data: null };
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
    console.error("Razorpay webhook configuration is incomplete.");
    return json({ error: "Webhook is not configured." }, 503);
  }

  // Verify the exact raw request bytes before parsing JSON.
  const rawBody = new Uint8Array(await req.arrayBuffer());
  if (rawBody.length === 0 || rawBody.length > 1024 * 1024) {
    return json({ error: "Invalid webhook payload size." }, 400);
  }
  const suppliedSignature = req.headers.get("x-razorpay-signature") || "";
  const expectedSignature = await hmacHex(webhookSecret, rawBody);
  if (!constantTimeEqual(expectedSignature, suppliedSignature)) {
    return json({ error: "Invalid webhook signature." }, 401);
  }

  const eventId = req.headers.get("x-razorpay-event-id") || "";
  if (!eventId || eventId.length > 255) {
    return json({ error: "Missing or invalid Razorpay event ID." }, 400);
  }

  let payload: Record<string, unknown>;
  try {
    const record = asRecord(JSON.parse(new TextDecoder().decode(rawBody)));
    if (!record) return json({ error: "Invalid webhook payload." }, 400);
    payload = record;
  } catch {
    return json({ error: "Invalid webhook JSON." }, 400);
  }

  const eventType = typeof payload.event === "string" ? payload.event : "";
  const payloadRecord = asRecord(payload.payload);
  const paymentContainer = payloadRecord ? asRecord(payloadRecord.payment) : null;
  const paymentEntity = paymentContainer ? asRecord(paymentContainer.entity) : null;
  const refundContainer = payloadRecord ? asRecord(payloadRecord.refund) : null;
  const refundEntity = refundContainer ? asRecord(refundContainer.entity) : null;

  const paymentIdFromPayment = typeof paymentEntity?.id === "string" ? paymentEntity.id : null;
  const paymentIdFromRefund = typeof refundEntity?.payment_id === "string" ? refundEntity.payment_id : null;
  const paymentId = paymentIdFromPayment || paymentIdFromRefund;
  const orderIdFromPayment = typeof paymentEntity?.order_id === "string" ? paymentEntity.order_id : null;

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Persist the event ID before processing. Failed attempts remain retryable.
  const { error: insertError } = await supabase.from("cyvanta_razorpay_webhook_events").insert({
    event_id: eventId,
    event_type: eventType || "unknown",
    payment_id: paymentId,
    razorpay_order_id: orderIdFromPayment,
    status: "received",
  }).select("event_id").maybeSingle();

  if (insertError && insertError.code !== "23505") {
    console.error("Could not persist Razorpay webhook event:", insertError.message);
    return json({ error: "Could not record webhook event." }, 500);
  }

  const { data: existingEvent, error: eventReadError } = await supabase
    .from("cyvanta_razorpay_webhook_events")
    .select("status,attempt_count")
    .eq("event_id", eventId)
    .maybeSingle();

  if (eventReadError || !existingEvent) {
    console.error("Could not read Razorpay webhook event:", eventReadError?.message);
    return json({ error: "Could not read webhook event." }, 500);
  }
  if (existingEvent.status === "processed" || existingEvent.status === "ignored") {
    return json({ received: true, duplicate: true });
  }

  await supabase.from("cyvanta_razorpay_webhook_events")
    .update({ attempt_count: (existingEvent.attempt_count || 0) + 1, last_error: null })
    .eq("event_id", eventId);

  const finishEvent = async (status: "processed" | "ignored", errorMessage: string | null = null) => {
    const { error } = await supabase.from("cyvanta_razorpay_webhook_events")
      .update({ status, last_error: errorMessage, processed_at: new Date().toISOString() })
      .eq("event_id", eventId);
    return error;
  };

  const failEvent = async (message: string, status = 500) => {
    await supabase.from("cyvanta_razorpay_webhook_events")
      .update({ last_error: message })
      .eq("event_id", eventId);
    console.error("Razorpay webhook processing failed:", message);
    return json({ error: "Webhook processing will be retried." }, status);
  };

  const keyId = Deno.env.get("RAZORPAY_KEY_ID");
  const keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");

  if (eventType === "payment.failed") {
    // One Razorpay order can have multiple attempts; do not fail the whole order.
    const eventUpdateError = await finishEvent("processed");
    if (eventUpdateError) return failEvent("Could not mark failed-payment event processed.");
    return json({ received: true, payment_failed: true });
  }

  if (eventType === "refund.processed") {
    const refundId = typeof refundEntity?.id === "string" ? refundEntity.id : null;
    const refundPaymentId = typeof refundEntity?.payment_id === "string" ? refundEntity.payment_id : null;
    const refundAmount = typeof refundEntity?.amount === "number" ? refundEntity.amount : null;

    if (!refundId || !refundPaymentId || !refundAmount || refundAmount <= 0) {
      return failEvent("Processed-refund event is missing valid refund identifiers or amount.", 400);
    }
    if (!keyId || !keySecret) {
      return failEvent("Razorpay API credentials are not configured.", 503);
    }

    // Confirm the refund directly with Razorpay; never trust webhook JSON alone.
    const refundResult = await razorpayGet(keyId, keySecret, `refunds/${encodeURIComponent(refundId)}`);
    const refund = refundResult.data;
    if (
      !refundResult.ok || !refund ||
      refund.id !== refundId ||
      refund.payment_id !== refundPaymentId ||
      refund.amount !== refundAmount ||
      refund.status !== "processed"
    ) {
      return failEvent("Razorpay API did not confirm this processed refund.", 502);
    }

    // Fetch the parent payment to obtain Razorpay's authoritative cumulative amount_refunded.
    const paymentResult = await razorpayGet(keyId, keySecret, `payments/${encodeURIComponent(refundPaymentId)}`);
    const payment = paymentResult.data;
    if (
      !paymentResult.ok || !payment ||
      payment.id !== refundPaymentId ||
      typeof payment.order_id !== "string" ||
      typeof payment.amount !== "number" ||
      payment.currency !== "INR" ||
      typeof payment.amount_refunded !== "number" ||
      payment.amount_refunded < refundAmount ||
      payment.amount_refunded > payment.amount
    ) {
      return failEvent("Razorpay payment API did not return valid cumulative refund details.", 502);
    }

    const { data: order, error: orderError } = await supabase
      .from("cyvanta_orders")
      .select("id,user_id,razorpay_order_id,razorpay_payment_id,amount_paise,currency,status")
      .eq("razorpay_payment_id", refundPaymentId)
      .maybeSingle();

    if (orderError || !order) return failEvent("Matching Cyvanta order for this refund was not found.");
    if (
      order.status !== "paid" ||
      order.razorpay_payment_id !== refundPaymentId ||
      order.razorpay_order_id !== payment.order_id ||
      order.amount_paise !== payment.amount ||
      order.currency !== payment.currency
    ) {
      return failEvent("Refund payment does not match the original paid Cyvanta order.", 409);
    }

    await supabase.from("cyvanta_razorpay_webhook_events")
      .update({ payment_id: refundPaymentId, razorpay_order_id: payment.order_id })
      .eq("event_id", eventId);

    const { data: finalized, error: finalizeError } = await supabase.rpc("cyvanta_finalize_refund", {
      p_order_id: order.id,
      p_user_id: order.user_id,
      p_refund_id: refundId,
      p_payment_id: refundPaymentId,
      p_refund_amount_paise: refundAmount,
      p_total_refunded_paise: payment.amount_refunded,
    });

    if (finalizeError || !finalized?.success) {
      return failEvent(finalizeError?.message || "Refund finalization did not succeed.");
    }

    const eventUpdateError = await finishEvent("processed");
    if (eventUpdateError) {
      return failEvent("Refund was recorded, but the webhook event could not be marked processed.");
    }

    return json({
      received: true,
      refund_processed: true,
      full_refund: Boolean(finalized.full_refund),
      access_revoked: Boolean(finalized.access_revoked),
      duplicate_refund: Boolean(finalized.duplicate_refund),
    });
  }

  if (eventType !== "payment.captured") {
    const eventUpdateError = await finishEvent("ignored");
    if (eventUpdateError) return failEvent("Could not mark unsupported event ignored.");
    return json({ received: true, ignored: true });
  }

  if (!paymentId || !orderIdFromPayment) {
    return failEvent("Captured-payment event is missing payment or order identifiers.", 400);
  }
  if (!keyId || !keySecret) {
    return failEvent("Razorpay API credentials are not configured.", 503);
  }

  const paymentResult = await razorpayGet(keyId, keySecret, `payments/${encodeURIComponent(paymentId)}`);
  const payment = paymentResult.data;
  if (
    !paymentResult.ok || !payment ||
    payment.id !== paymentId ||
    payment.order_id !== orderIdFromPayment ||
    payment.status !== "captured"
  ) {
    return failEvent("Razorpay API did not confirm this captured payment.", 502);
  }

  const { data: order, error: orderError } = await supabase
    .from("cyvanta_orders")
    .select("id,user_id,amount_paise,currency,status,razorpay_payment_id")
    .eq("razorpay_order_id", orderIdFromPayment)
    .maybeSingle();

  if (orderError || !order) return failEvent("Matching Cyvanta order was not found.");
  if (payment.amount !== order.amount_paise || payment.currency !== order.currency || order.currency !== "INR") {
    return failEvent("Captured payment amount or currency does not match the stored order.", 400);
  }
  if (order.razorpay_payment_id && order.razorpay_payment_id !== paymentId) {
    return failEvent("Cyvanta order is already linked to a different payment.", 409);
  }

  const { data: finalized, error: finalizeError } = await supabase.rpc("cyvanta_finalize_payment", {
    p_order_id: order.id,
    p_user_id: order.user_id,
    p_razorpay_payment_id: paymentId,
  });

  if (finalizeError || !finalized?.success) {
    return failEvent(finalizeError?.message || "Payment finalization did not succeed.");
  }

  const { error: referralError } = await supabase.rpc("cyvanta_record_referral_conversion", { p_order_id: order.id });
  if (referralError) return failEvent("Payment was activated, but referral commission finalization failed: " + referralError.message);

  const eventUpdateError = await finishEvent("processed");
  if (eventUpdateError) return failEvent("Payment was finalized, but the webhook event could not be marked processed.");
  return json({ received: true, payment_captured: true, access_activated: true });
});

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization") || "";
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return json({ error: "Sign in before purchasing." }, 401);
  const keyId = Deno.env.get("RAZORPAY_KEY_ID"), keySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
  if (!keyId || !keySecret) return json({ error: "Payment setup is not complete yet." }, 503);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: entitlement } = await admin.from("cyvanta_entitlements").select("active").eq("user_id", user.id).maybeSingle();
  if (entitlement?.active) return json({ already_unlocked: true });
  const { data: pricing, error: pricingError } = await admin.from("cyvanta_pricing").select("current_price_paise").eq("id", 1).single();
  if (pricingError || !pricing || !Number.isInteger(pricing.current_price_paise) || pricing.current_price_paise < 100) return json({ error: "Course pricing is temporarily unavailable." }, 503);
  const amountPaise = pricing.current_price_paise;
  const body = await req.json().catch(() => ({}));
  const suppliedCode = typeof body?.referral_code === "string" ? body.referral_code.trim().toUpperCase() : null;
  let validReferralCode: string | null = null;
  if (suppliedCode && /^[A-Z0-9]{5,20}$/.test(suppliedCode)) {
    const { data: referral } = await admin.from("cyvanta_referrals").select("referral_code,user_id,is_active").eq("referral_code", suppliedCode).eq("is_active", true).maybeSingle();
    if (referral && referral.user_id !== user.id) validReferralCode = referral.referral_code;
  }
  const receipt = `cyv_${user.id.replaceAll("-", "").slice(0, 18)}_${Date.now()}`;
  const r = await fetch("https://api.razorpay.com/v1/orders", { method: "POST", headers: { "Authorization": "Basic " + btoa(`${keyId}:${keySecret}`), "Content-Type": "application/json" }, body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes: { user_id: user.id, product: "Cyvanta Academy All Access" } }) });
  const order = await r.json();
  if (!r.ok) return json({ error: "Could not create a payment order.", detail: order.error?.description || "Razorpay order request failed" }, 502);
  const { error: insertError } = await admin.from("cyvanta_orders").insert({ user_id: user.id, razorpay_order_id: order.id, amount_paise: amountPaise, currency: "INR", status: "created", referral_code: validReferralCode });
  if (insertError) return json({ error: "Could not save the payment order." }, 500);
  return json({ key_id: keyId, order_id: order.id, amount: order.amount, currency: order.currency, name: "Cyvanta Academy", description: "Cyvanta Academy premium learning path and SOC Simulation Lab access", prefill: { name: user.user_metadata?.full_name || "", email: user.email || "" } });
});

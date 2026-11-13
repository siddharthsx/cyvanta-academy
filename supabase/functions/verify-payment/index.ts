import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
async function hmacHex(secret: string, message: string) { const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)); return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join(""); }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization") || "";
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) return json({ error: "Authentication required." }, 401);
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();
  if (![razorpay_order_id, razorpay_payment_id, razorpay_signature].every((v) => typeof v === "string" && v.length > 5)) return json({ error: "Payment details are incomplete." }, 400);
  const secret = Deno.env.get("RAZORPAY_KEY_SECRET"); if (!secret) return json({ error: "Payment verification is not configured." }, 503);
  const expected = await hmacHex(secret, `${razorpay_order_id}|${razorpay_payment_id}`);
  if (expected.length !== razorpay_signature.length || !crypto.subtle) return json({ error: "Payment signature invalid." }, 400);
  let diff = 0; for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ razorpay_signature.charCodeAt(i);
  if (diff !== 0) return json({ error: "Payment signature invalid." }, 400);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: order, error: orderError } = await admin.from("cyvanta_orders").select("id,user_id,amount_paise,currency,status").eq("razorpay_order_id", razorpay_order_id).single();
  if (orderError || !order || order.user_id !== user.id || !Number.isInteger(order.amount_paise) || order.amount_paise < 100 || order.currency !== "INR") return json({ error: "Order could not be verified." }, 400);
  if (order.status === "paid") return json({ verified: true, already_processed: true });
  // Confirm the payment with Razorpay's API as well as validating the checkout signature.
  const keyId = Deno.env.get("RAZORPAY_KEY_ID")!;
  const paymentResponse = await fetch(`https://api.razorpay.com/v1/payments/${razorpay_payment_id}`, { headers: { "Authorization": "Basic " + btoa(`${keyId}:${secret}`) } });
  const payment = await paymentResponse.json();
  if (!paymentResponse.ok || payment.order_id !== razorpay_order_id || payment.amount !== order.amount_paise || payment.currency !== "INR" || payment.status !== "captured") return json({ error: "Razorpay has not confirmed a captured payment for the recorded order amount." }, 402);
  const { error: updateError } = await admin.from("cyvanta_orders").update({ status: "paid", razorpay_payment_id, paid_at: new Date().toISOString() }).eq("id", order.id);
  if (updateError) return json({ error: "Could not record payment." }, 500);
  const { error: grantError } = await admin.from("cyvanta_entitlements").upsert({ user_id: user.id, product_code: "ACADEMY_ALL_ACCESS", active: true, source_order_id: order.id, granted_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (grantError) return json({ error: "Payment verified, but access activation needs support review." }, 500);
  return json({ verified: true, access: "ACADEMY_ALL_ACCESS" });
});

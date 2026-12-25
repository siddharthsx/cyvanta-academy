import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization") || "";
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return json({ error: "Sign in to check your lab access." }, 401);
  // The designated owner is verified from the authenticated Supabase user, server-side.
  if ((user.email || "").toLowerCase() === "siddharths0459@gmail.com") return json({ allowed: true, paid: true, unlimited: true, owner: true });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ent, error: entitlementError } = await admin.from("cyvanta_entitlements").select("active").eq("user_id", user.id).maybeSingle();
  if (entitlementError) return json({ error: "Could not verify lab access." }, 500);
  if (ent?.active) return json({ allowed: true, paid: true, unlimited: true });
  const { data: reviewUntil, error: reviewError } = await client.rpc("cyvanta_review_access_until");
  if (reviewError) return json({ error: "Could not verify review access." }, 500);
  if (reviewUntil) return json({ allowed: true, paid: false, review: true, expires_at: reviewUntil });
  return json({ allowed: false, paid: false });
});

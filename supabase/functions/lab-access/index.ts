import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization") || "";
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return json({ error: "Sign in to start your free five-minute lab trial." }, 401);
  // The designated owner is verified from the authenticated Supabase user, server-side.
  if ((user.email || "").toLowerCase() === "siddharths0459@gmail.com") return json({ allowed: true, paid: true, unlimited: true, owner: true });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: ent } = await admin.from("cyvanta_entitlements").select("active").eq("user_id", user.id).maybeSingle();
  if (ent?.active) return json({ allowed: true, paid: true, unlimited: true });
  const { data: trial } = await admin.from("cyvanta_lab_trials").select("started_at,expires_at").eq("user_id", user.id).maybeSingle();
  if (!trial) {
    const started = new Date(), expires = new Date(started.getTime() + 5 * 60 * 1000);
    const { error: insertError } = await admin.from("cyvanta_lab_trials").insert({ user_id: user.id, started_at: started.toISOString(), expires_at: expires.toISOString() });
    if (insertError) return json({ error: "Could not start your trial." }, 500);
    return json({ allowed: true, paid: false, expires_at: expires.toISOString(), trial_started: true });
  }
  const remaining = Math.max(0, Math.floor((new Date(trial.expires_at).getTime() - Date.now()) / 1000));
  return json({ allowed: remaining > 0, paid: false, expires_at: trial.expires_at, remaining_seconds: remaining, trial_started: false });
});

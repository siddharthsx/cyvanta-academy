import { admin, client, configured, env, iso, planId, razorpay, testKey, verifiedSignup } from "../_shared/membership.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Sign in first." }, 401);
  const { data: { user }, error } = await client(env("SUPABASE_ANON_KEY"), auth).auth.getUser();
  if (error || !user) return json({ error: "Sign in first." }, 401);
  const db = admin();
  try {
    const { action } = await req.json();
    const { data: existing, error: lookup } = await db.from("cyvanta_memberships")
      .select("*").eq("user_id", user.id).maybeSingle();
    if (lookup) throw lookup;
    if (action === "status") return json({ enabled: configured(), membership: existing });
    if (!configured()) return json({ error: "Membership test mode is unavailable." }, 503);
    if (action === "reconcile") {
      if (!existing?.provider_id || existing.cancelled) return json({ verified: false });
      if (existing.trial_until || existing.paid_until) return json({ verified: true });
      const provider = await razorpay("subscriptions/" + existing.provider_id);
      if (provider.plan_id !== planId() || !["authenticated", "active"].includes(provider.status)) {
        return json({ verified: false });
      }
      const signup = await verifiedSignup(existing.provider_id);
      if (!signup) return json({ verified: false });
      const { data, error: recordError } = await db.rpc("cyvanta_record_membership_event", {
        event_id: "signup:" + existing.provider_id, subscription_id: existing.provider_id,
        event_kind: "subscription.authenticated", occurred_at: iso(signup.paid_at), access_until: null,
      });
      if (recordError || !data) throw recordError || new Error("Signup not persisted");
      return json({ verified: true });
    }
    if (action === "access") {
      const until = Math.max(...[existing?.trial_until, existing?.paid_until]
        .map((date) => Date.parse(date || "")).filter(Number.isFinite));
      const active = until > Date.now();
      return json({ allowed: active, paid: active, unlimited: active,
        expires_at: active && Number.isFinite(until) ? new Date(until).toISOString() : null });
    }
    if (action === "cancel") {
      if (!existing?.provider_id) return json({ error: "Membership not found." }, 404);
      let provider = await razorpay("subscriptions/" + existing.provider_id);
      if (!["cancelled", "completed", "expired"].includes(provider.status)) {
        provider = await razorpay("subscriptions/" + existing.provider_id + "/cancel", { cancel_at_cycle_end: 0 });
      }
      if (!["cancelled", "completed", "expired"].includes(provider.status)) {
        return json({ error: "Cancellation is not confirmed. Please retry." }, 502);
      }
      const { error: update } = await db.from("cyvanta_memberships").update({ cancelled: true }).eq("user_id", user.id);
      if (update) throw update;
      return json({ cancelled: true });
    }
    if (action !== "start") return json({ error: "Unknown action." }, 400);
    const { data: lifetime, error: accessError } = await db.from("cyvanta_entitlements")
      .select("active").eq("user_id", user.id).maybeSingle();
    if (accessError) throw accessError;
    if (lifetime?.active) return json({ error: "Your existing access is already active." }, 409);
    if (existing) {
      if (!existing.provider_id || existing.cancelled || existing.trial_until ||
          Date.parse(existing.checkout_expires_at) <= Date.now()) {
        return json({ error: "An existing signup already uses this offer. Contact support if checkout was interrupted." }, 409);
      }
      return json({ key: testKey(), subscription_id: existing.provider_id, first_charge_at: existing.first_charge_at });
    }
    const plan = await razorpay("plans/" + planId());
    if (plan.period !== "monthly" || plan.interval !== 1 || plan.item?.amount !== 49900 || plan.item?.currency !== "INR") {
      throw new Error("Unexpected test plan terms.");
    }
    const expires = Math.floor(Date.now() / 1000) + 300;
    // The short checkout window bounds the difference between authorization and scheduled billing.
    const starts = expires + 24 * 3600;
    const { error: reserve } = await db.from("cyvanta_memberships").insert({
      user_id: user.id, checkout_expires_at: iso(expires), first_charge_at: iso(starts),
    });
    if (reserve) return json({ error: "Checkout already started. Refresh your membership." }, 409);
    const subscription = await razorpay("subscriptions", {
      plan_id: planId(), total_count: 1200, quantity: 1, start_at: starts, expire_by: expires,
      customer_notify: 1,
      addons: [{ item: { name: "Cyvanta signup", amount: 100, currency: "INR" } }],
      notes: { cyvanta_user_id: user.id },
    });
    if (!/^sub_[a-zA-Z0-9]+$/.test(subscription.id)) throw new Error("Missing subscription ID.");
    const { error: save } = await db.from("cyvanta_memberships").update({ provider_id: subscription.id }).eq("user_id", user.id);
    if (save) throw save;
    return json({ key: testKey(), subscription_id: subscription.id, first_charge_at: iso(starts) });
  } catch (failure) {
    console.error("Membership operation failed", failure);
    return json({ error: "Membership request failed. Check your status before retrying." }, 502);
  }
});

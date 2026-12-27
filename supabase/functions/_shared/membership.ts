import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const env = (name: string) => Deno.env.get(name) || "";
export const client = (key: string, auth?: string) =>
  createClient(env("SUPABASE_URL"), key, auth ? { global: { headers: { Authorization: auth } } } : {});
export const admin = () => client(env("SUPABASE_SERVICE_ROLE_KEY"));
export const testKey = () => env("MEMBERSHIP_RAZORPAY_KEY_ID");
export const planId = () => env("MEMBERSHIP_RAZORPAY_PLAN_ID");
export const configured = () => testKey().startsWith("rzp_test_") &&
  !!env("MEMBERSHIP_RAZORPAY_KEY_SECRET") && /^plan_[a-zA-Z0-9]+$/.test(planId());

export async function razorpay(path: string, body?: object) {
  if (!configured()) throw new Error("Membership test mode is unavailable.");
  const response = await fetch("https://api.razorpay.com/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Basic " + btoa(testKey() + ":" + env("MEMBERSHIP_RAZORPAY_KEY_SECRET")),
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Razorpay could not complete the request.");
  return response.json();
}

export const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

export async function verifiedSignup(subscriptionId: string) {
  const invoices = await razorpay("invoices?subscription_id=" + encodeURIComponent(subscriptionId));
  const invoice = invoices.items?.find((item: any) =>
    item.subscription_id === subscriptionId && item.status === "paid" &&
    item.amount_paid === 100 && item.currency === "INR" &&
    Number.isInteger(item.paid_at) && /^pay_[a-zA-Z0-9]+$/.test(item.payment_id));
  if (!invoice) return null;
  const payment = await razorpay("payments/" + invoice.payment_id);
  if (payment.invoice_id !== invoice.id || payment.status !== "captured" ||
      payment.amount !== 100 || payment.currency !== "INR") return null;
  return { payment, paid_at: invoice.paid_at };
}

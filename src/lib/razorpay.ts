import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Minimal Razorpay REST client (no SDK needed). Keys come from RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET;
 * use test keys (rzp_test_…) until the account is activated. RAZORPAY_API_BASE is only for local tests.
 */
const BASE = process.env.RAZORPAY_API_BASE || "https://api.razorpay.com/v1";

export const razorpayEnabled = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
export const razorpayKeyId = () => process.env.RAZORPAY_KEY_ID ?? "";

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await r.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!r.ok) throw new Error(data?.error?.description || `Razorpay error ${r.status}`);
  return data;
}

export type RzpOrder = { id: string; amount: number; currency: string; status: string; receipt?: string };
export type RzpPayment = { id: string; order_id: string; status: string; amount: number; amount_refunded?: number; method?: string };

export const createOrder = (amountPaise: number, receipt: string, notes: Record<string, string>) =>
  call<RzpOrder>("POST", "/orders", { amount: amountPaise, currency: "INR", receipt, notes });
export const fetchOrderPayments = (orderId: string) => call<{ items: RzpPayment[] }>("GET", `/orders/${orderId}/payments`);
export const refundPayment = (paymentId: string, amountPaise: number, notes: Record<string, string>) =>
  call<{ id: string; amount: number; status: string }>("POST", `/payments/${paymentId}/refund`, { amount: amountPaise, notes });
export const createPlan = (name: string, amountPaise: number, periodDays: number) =>
  call<{ id: string }>("POST", "/plans", {
    period: periodDays % 365 === 0 ? "yearly" : periodDays % 30 === 0 ? "monthly" : "daily",
    interval: periodDays % 365 === 0 ? periodDays / 365 : periodDays % 30 === 0 ? periodDays / 30 : periodDays,
    item: { name, amount: amountPaise, currency: "INR" },
  });
export const createSubscription = (planId: string, notes: Record<string, string>) =>
  call<{ id: string; status: string; short_url?: string }>("POST", "/subscriptions", { plan_id: planId, total_count: 120, customer_notify: 1, notes });
export const cancelSubscription = (subId: string) => call<{ id: string; status: string }>("POST", `/subscriptions/${subId}/cancel`, { cancel_at_cycle_end: 1 });

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
/** Checkout signature: HMAC-SHA256(order_id|payment_id) with the key secret. */
export function checkoutSignatureOk(orderId: string, paymentId: string, signature: string) {
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET ?? "").update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqual(expected, signature);
}
/** Subscription checkout signature: HMAC-SHA256(payment_id|subscription_id). */
export function subscriptionSignatureOk(subscriptionId: string, paymentId: string, signature: string) {
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET ?? "").update(`${paymentId}|${subscriptionId}`).digest("hex");
  return safeEqual(expected, signature);
}
/** Webhook signature: HMAC-SHA256(raw body) with RAZORPAY_WEBHOOK_SECRET. */
export function webhookSignatureOk(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}

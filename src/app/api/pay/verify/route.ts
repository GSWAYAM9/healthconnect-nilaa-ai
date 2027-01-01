import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { markPaid } from "@/lib/payments";
import { checkoutSignatureOk, subscriptionSignatureOk } from "@/lib/razorpay";

/** Called by the browser after Razorpay Checkout succeeds. The signature proves the payment is genuine. */
export async function POST(req: Request) {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, string>;
  const paymentId = String(b.razorpay_payment_id ?? "");
  const sig = String(b.razorpay_signature ?? "");
  let row: { id: number } | null = null;
  if (b.razorpay_subscription_id) {
    if (!subscriptionSignatureOk(b.razorpay_subscription_id, paymentId, sig)) return NextResponse.json({ error: "Payment couldn't be verified." }, { status: 400 });
    row = await queryOne<{ id: number }>(`SELECT id FROM payments WHERE razorpay_subscription_id=$1 AND user_id=$2 ORDER BY id LIMIT 1`, [b.razorpay_subscription_id, s.user.id]);
  } else {
    if (!checkoutSignatureOk(String(b.razorpay_order_id ?? ""), paymentId, sig)) return NextResponse.json({ error: "Payment couldn't be verified." }, { status: 400 });
    row = await queryOne<{ id: number }>(`SELECT id FROM payments WHERE razorpay_order_id=$1 AND user_id=$2`, [b.razorpay_order_id, s.user.id]);
  }
  if (!row) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
  await markPaid(row.id, paymentId);
  return NextResponse.json({ ok: true, paymentId: row.id });
}

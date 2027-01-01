import { NextResponse } from "next/server";
import { query, queryOne } from "@/lib/db";
import { markPaid } from "@/lib/payments";
import { webhookSignatureOk } from "@/lib/razorpay";
import { notify } from "@/lib/notify";

/**
 * Razorpay webhook (Dashboard → Settings → Webhooks → https://healthconnect.nilaaai.com/api/pay/webhook) with events:
 * payment.captured, order.paid, payment.failed, refund.processed, subscription.charged, subscription.cancelled, subscription.halted.
 * Payments are fulfilled here too, so a member who closes the browser mid-payment still gets what they paid for.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!webhookSignatureOk(raw, req.headers.get("x-razorpay-signature") ?? "")) return NextResponse.json({ error: "bad signature" }, { status: 400 });
  const evt = JSON.parse(raw) as { event: string; payload: Record<string, { entity: Record<string, unknown> }> };
  const eventId = req.headers.get("x-razorpay-event-id") ?? `${evt.event}:${JSON.stringify(evt.payload).length}:${Date.now()}`;
  const fresh = await query(`INSERT INTO webhook_events (id, event, payload) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1`, [eventId, evt.event, raw]);
  if (!fresh.length) return NextResponse.json({ ok: true, duplicate: true });

  const pay = evt.payload.payment?.entity as { id?: string; order_id?: string; subscription_id?: string; amount?: number } | undefined;
  try {
    switch (evt.event) {
      case "payment.captured":
      case "order.paid": {
        if (pay?.order_id) {
          const row = await queryOne<{ id: number }>(`SELECT id FROM payments WHERE razorpay_order_id=$1`, [pay.order_id]);
          if (row) await markPaid(row.id, pay.id ?? null);
        }
        break;
      }
      case "payment.failed": {
        if (pay?.order_id) await query(`UPDATE payments SET status='failed' WHERE razorpay_order_id=$1 AND status='created'`, [pay.order_id]);
        break;
      }
      case "refund.processed": {
        const rf = evt.payload.refund?.entity as { payment_id?: string; amount?: number } | undefined;
        // Refunds started in our admin are already recorded; this catches refunds made from the Razorpay dashboard.
        if (rf?.payment_id) {
          const p = await queryOne<{ id: number; amount_paise: number; refunded_paise: number }>(`SELECT id, amount_paise, refunded_paise FROM payments WHERE razorpay_payment_id=$1`, [rf.payment_id]);
          const total = (evt.payload.payment?.entity as { amount_refunded?: number } | undefined)?.amount_refunded;
          if (p && typeof total === "number" && total > p.refunded_paise) {
            await query(`UPDATE payments SET refunded_paise=$2, status=$3 WHERE id=$1`, [p.id, total, total >= p.amount_paise ? "refunded" : "partially_refunded"]);
          }
        }
        break;
      }
      case "subscription.charged": {
        const sub = evt.payload.subscription?.entity as { id?: string } | undefined;
        if (sub?.id && pay?.id) {
          const first = await queryOne<{ id: number; status: string; user_id: string; ref_id: string; description: string; base_paise: number; gst_paise: number; amount_paise: number; referrer_id: string | null; referral_paise: number; buyer_gstin: string | null }>(
            `SELECT * FROM payments WHERE razorpay_subscription_id=$1 ORDER BY id LIMIT 1`, [sub.id]);
          if (!first) break;
          const already = await queryOne(`SELECT 1 FROM payments WHERE razorpay_payment_id=$1`, [pay.id]);
          if (already) break;
          if (first.status === "created") { await markPaid(first.id, pay.id); break; }
          // A renewal: record it as a new paid payment (its own invoice) and extend the membership.
          const r = await queryOne<{ id: number }>(
            `INSERT INTO payments (user_id, purpose, ref_id, description, base_paise, gst_paise, amount_paise, commission_paise, razorpay_subscription_id, referrer_id, referral_paise, buyer_gstin)
             VALUES ($1,'plan',$2,$3,$4,$5,$6,$4,$7,$8,$9,$10) RETURNING id`,
            [first.user_id, first.ref_id, first.description.replace(/ · auto-renews$/, " · renewal"), first.base_paise, first.gst_paise, first.amount_paise, sub.id, first.referrer_id, first.referral_paise, first.buyer_gstin]);
          if (r) await markPaid(r.id, pay.id);
        }
        break;
      }
      case "subscription.cancelled":
      case "subscription.halted": {
        const sub = evt.payload.subscription?.entity as { id?: string } | undefined;
        if (sub?.id) {
          const m = await queryOne<{ user_id: string }>(`UPDATE memberships SET status='cancelled' WHERE razorpay_subscription_id=$1 AND status='active' RETURNING user_id`, [sub.id]);
          if (m) await notify(m.user_id, "payment", evt.event === "subscription.halted" ? "Your plan's auto-renewal failed" : "Your plan won't renew", "It stays active until the end of the current period.", "/dashboard/billing");
        }
        break;
      }
    }
  } catch (e) {
    console.error("webhook handling failed", evt.event, (e as Error).message);
    await query(`DELETE FROM webhook_events WHERE id=$1`, [eventId]); // let Razorpay retry
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

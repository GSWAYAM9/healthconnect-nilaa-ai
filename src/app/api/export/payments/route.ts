import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin";
import { query } from "@/lib/db";

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const inr = (p: number | null) => ((p ?? 0) / 100).toFixed(2);

/** Admin CSV of all payments (for accounts, GST filing and reconciliation with the Razorpay settlement report). */
export async function GET() {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s || !isAdminEmail(s.user.email)) return new Response("Not found", { status: 404 });
  const rows = await query<Record<string, string | number | null>>(
    `SELECT p.id, p.created_at, p.paid_at, p.invoice_no, p.purpose, p.description, u.email, p.buyer_gstin, p.base_paise, p.discount_paise, p.coupon_code, p.gst_paise, p.amount_paise,
            p.refunded_paise, p.commission_paise, p.referral_paise, pe.email AS payee, p.settlement_id, p.status, p.razorpay_order_id, p.razorpay_payment_id
     FROM payments p LEFT JOIN "user" u ON u.id=p.user_id LEFT JOIN "user" pe ON pe.id=p.payee_id ORDER BY p.id`);
  const head = ["ID", "Created", "Paid", "Invoice", "Purpose", "Description", "Member", "Buyer GSTIN", "Base", "Discount", "Coupon", "GST", "Total", "Refunded", "Platform revenue", "Referral", "Payee", "Settlement", "Status", "Razorpay order", "Razorpay payment"];
  const lines = [head.map(csv).join(",")];
  for (const r of rows) lines.push([r.id, r.created_at, r.paid_at, r.invoice_no, r.purpose, r.description, r.email, r.buyer_gstin, inr(r.base_paise as number), inr(r.discount_paise as number), r.coupon_code,
    inr(r.gst_paise as number), inr(r.amount_paise as number), inr(r.refunded_paise as number), inr(r.commission_paise as number), inr(r.referral_paise as number), r.payee, r.settlement_id, r.status, r.razorpay_order_id, r.razorpay_payment_id].map(csv).join(","));
  return new Response(lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="healthconnect-payments-${new Date().toISOString().slice(0, 10)}.csv"` } });
}

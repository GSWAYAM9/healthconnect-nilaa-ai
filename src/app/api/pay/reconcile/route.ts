import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin";
import { query, queryOne } from "@/lib/db";
import { markPaid } from "@/lib/payments";
import { fetchOrderPayments } from "@/lib/razorpay";
import { audit } from "@/lib/audit";

/** Admin: asks Razorpay what happened to an unconfirmed order and updates our record. ?id=<payment id> */
export async function GET(req: Request) {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s || !isAdminEmail(s.user.email)) return new Response("Not found", { status: 404 });
  const id = Number(new URL(req.url).searchParams.get("id")) || 0;
  const back = (msg: string, kind = "ok") => NextResponse.redirect(new URL(`/dashboard/admin?tab=payments&${kind}=${encodeURIComponent(msg)}`, req.url));
  const p = await queryOne<{ razorpay_order_id: string | null; status: string }>(`SELECT razorpay_order_id, status FROM payments WHERE id=$1`, [id]);
  if (!p?.razorpay_order_id || p.status !== "created") return back("Nothing to reconcile for this payment.", "error");
  try {
    const { items } = await fetchOrderPayments(p.razorpay_order_id);
    const captured = items.find((x) => x.status === "captured");
    await audit({ id: s.user.id, email: s.user.email }, "reconcile", `payment:${id}`, { found: items.map((x) => x.status) });
    if (captured) { await markPaid(id, captured.id); return back("Razorpay shows this as paid — confirmed and fulfilled."); }
    if (items.length && items.every((x) => x.status === "failed")) { await query(`UPDATE payments SET status='failed' WHERE id=$1`, [id]); return back("Razorpay shows this payment failed."); }
    return back(items.length ? `Razorpay status: ${items.map((x) => x.status).join(", ")}.` : "No payment attempt found at Razorpay yet.");
  } catch (e) {
    return back(`Razorpay check failed: ${(e as Error).message}`, "error");
  }
}

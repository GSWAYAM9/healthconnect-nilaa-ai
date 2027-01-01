import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { startCheckout, PURPOSES, type Purpose } from "@/lib/payments";

/** POST { purpose, refId, coupon?, gstin? } → a Razorpay order / subscription to open in Checkout, or "free" when nothing is due. */
export async function POST(req: Request) {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const u = s.user as typeof s.user & { referredBy?: string | null; suspended?: boolean };
  if (u.suspended) return NextResponse.json({ error: "Your account is suspended." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { purpose?: string; refId?: string | number; coupon?: string; gstin?: string };
  if (!PURPOSES.includes(b.purpose as Purpose)) return NextResponse.json({ error: "Unknown purchase." }, { status: 400 });
  const gstin = String(b.gstin ?? "").toUpperCase().replace(/\s/g, "");
  if (gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(gstin)) return NextResponse.json({ error: "That GSTIN doesn't look right (15 characters)." }, { status: 400 });
  const r = await startCheckout({ id: u.id, name: u.name, role: u.role, referredBy: u.referredBy ?? null }, b.purpose as Purpose, String(b.refId ?? "").slice(0, 40), String(b.coupon ?? ""), gstin);
  if (r.kind === "error") return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ...r, prefill: { name: u.name, email: u.email, contact: (u as { phone?: string }).phone ?? "" } });
}

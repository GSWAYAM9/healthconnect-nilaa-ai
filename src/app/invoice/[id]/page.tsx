import { notFound, redirect } from "next/navigation";
import { queryOne } from "@/lib/db";
import { getSession } from "@/lib/session";
import { isAdminEmail } from "@/lib/admin";
import { getSettings, rupees } from "@/lib/settings";
import { PURPOSE_LABEL, type Purpose } from "@/lib/payments";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "Invoice – HealthConnect" };

/** Printable tax invoice / receipt. Intra-state supply shows CGST + SGST; inter-state shows IGST. */
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const id = Number((await params).id) || 0;
  const p = await queryOne<{ id: number; user_id: string; purpose: Purpose; description: string; base_paise: number; discount_paise: number; gst_paise: number; amount_paise: number;
    refunded_paise: number; coupon_code: string | null; invoice_no: string | null; paid_at: string | null; razorpay_payment_id: string | null; buyer_gstin: string | null; status: string;
    name: string; email: string; organization: string | null; city: string | null; country: string | null }>(
    `SELECT p.*, u.name, u.email, u.organization, u.city, u.country FROM payments p JOIN "user" u ON u.id=p.user_id WHERE p.id=$1`, [id]);
  if (!p || !p.invoice_no || (p.user_id !== session.user.id && !isAdminEmail(session.user.email))) notFound();
  const st = await getSettings();
  const c = st.company;
  const net = p.base_paise - p.discount_paise;
  const sameState = !p.buyer_gstin || !c.gstin || p.buyer_gstin.slice(0, 2) === c.gstin.slice(0, 2);
  const paidOn = p.paid_at ? new Date(p.paid_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: process.env.APP_TIMEZONE || "Asia/Kolkata" }) : "";
  return (
    <main className="mx-auto max-w-3xl bg-white p-8 text-sm text-ink-950 print:p-0">
      <div className="mb-6 flex items-start justify-between gap-6 print:hidden"><a href="/dashboard/billing" className="text-ink-700 hover:underline">← Back to billing</a><PrintButton /></div>
      <header className="flex flex-wrap items-start justify-between gap-6 border-b border-ink-900/15 pb-6">
        <div>
          <p className="text-2xl font-extrabold tracking-wide">HEALTH<span className="text-gold-600">CONNECT</span></p>
          <p className="mt-2 font-semibold">{c.legal_name}</p>
          {c.address && <p className="whitespace-pre-line text-ink-900/70">{c.address}</p>}
          {c.gstin && <p>GSTIN: {c.gstin}</p>}
          {c.email && <p>{c.email}</p>}
        </div>
        <div className="text-right">
          <p className="text-xl font-bold">{st.gst.enabled && c.gstin && p.gst_paise ? "Tax Invoice" : "Receipt"}</p>
          <p>No. <b>{p.invoice_no}</b></p>
          <p>Date: {paidOn}</p>
          {p.razorpay_payment_id && <p className="text-xs text-ink-900/60">Payment ref: {p.razorpay_payment_id}</p>}
        </div>
      </header>
      <section className="mt-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-900/55">Billed to</p>
        <p className="font-semibold">{p.organization || p.name}</p>
        {p.organization && <p>{p.name}</p>}
        <p>{[p.city, p.country].filter(Boolean).join(", ")}</p>
        <p>{p.email}</p>
        {p.buyer_gstin && <p>GSTIN: {p.buyer_gstin}</p>}
      </section>
      <table className="mt-6 w-full">
        <thead><tr className="border-b border-ink-900/15 text-left text-xs uppercase tracking-wide text-ink-900/55"><th className="py-2">Description</th><th className="py-2 text-right">Amount</th></tr></thead>
        <tbody>
          <tr className="border-b border-ink-900/10"><td className="py-3"><span className="block text-xs text-ink-900/55">{PURPOSE_LABEL[p.purpose]} · SAC 998314</span>{p.description}</td><td className="py-3 text-right">{rupees(p.base_paise)}</td></tr>
          {p.discount_paise > 0 && <tr><td className="py-1.5">Discount{p.coupon_code ? ` (${p.coupon_code})` : ""}</td><td className="py-1.5 text-right">− {rupees(p.discount_paise)}</td></tr>}
          <tr><td className="py-1.5">Taxable value</td><td className="py-1.5 text-right">{rupees(net)}</td></tr>
          {p.gst_paise > 0 && (sameState ? (
            <>
              <tr><td className="py-1.5">CGST @ {st.gst.percent / 2}%</td><td className="py-1.5 text-right">{rupees(Math.floor(p.gst_paise / 2))}</td></tr>
              <tr><td className="py-1.5">SGST @ {st.gst.percent / 2}%</td><td className="py-1.5 text-right">{rupees(p.gst_paise - Math.floor(p.gst_paise / 2))}</td></tr>
            </>
          ) : <tr><td className="py-1.5">IGST @ {st.gst.percent}%</td><td className="py-1.5 text-right">{rupees(p.gst_paise)}</td></tr>)}
          <tr className="border-t border-ink-900/20 font-bold"><td className="py-3">Total paid</td><td className="py-3 text-right">{rupees(p.amount_paise)}</td></tr>
          {p.refunded_paise > 0 && <tr className="text-rose-700"><td className="py-1.5">Refunded</td><td className="py-1.5 text-right">− {rupees(p.refunded_paise)}</td></tr>}
        </tbody>
      </table>
      <p className="mt-8 text-xs text-ink-900/55">This is a computer-generated document and needs no signature. Paid online via Razorpay.</p>
    </main>
  );
}

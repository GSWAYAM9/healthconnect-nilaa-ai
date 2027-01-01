import Link from "next/link";
import { Check, CreditCard, Gift, Receipt } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, PageHeader, Stat, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { PayButton } from "@/components/pay/PayButton";
import { FEATURE_KEYS, PURPOSE_LABEL, type Purpose } from "@/lib/payments";
import { getSettings, inr, rupees } from "@/lib/settings";
import { cancelAutoRenew } from "./actions";

export const metadata = { title: "Plans & Billing – HealthConnect" };

export default async function BillingPage() {
  const u = await requireUser();
  const st = await getSettings();
  const [plans, memberships, payments, refs] = await Promise.all([
    query<{ id: number; name: string; price_paise: number; period_days: number; trial_days: number; features: string[]; description: string | null; recurring: boolean; had: boolean }>(
      `SELECT p.*, EXISTS (SELECT 1 FROM memberships m WHERE m.plan_id=p.id AND m.user_id=$2) AS had FROM plans p WHERE p.active AND (p.audience=$1 OR p.audience='all') ORDER BY p.price_paise`, [u.role ?? "doctor", u.id]),
    query<{ id: number; name: string; status: string; ends_at: string; razorpay_subscription_id: string | null }>(
      `SELECT m.id, p.name, m.status, m.ends_at, m.razorpay_subscription_id FROM memberships m JOIN plans p ON p.id=m.plan_id WHERE m.user_id=$1 AND m.ends_at > now() - interval '90 days' ORDER BY m.ends_at DESC`, [u.id]),
    query<{ id: number; purpose: Purpose; description: string; amount_paise: number; refunded_paise: number; status: string; invoice_no: string | null; created_at: string }>(
      `SELECT id, purpose, description, amount_paise, refunded_paise, status, invoice_no, created_at FROM payments WHERE user_id=$1 AND status <> 'created' ORDER BY created_at DESC LIMIT 100`, [u.id]),
    query<{ n: number; earned: number }>(
      `SELECT (SELECT count(*) FROM "user" WHERE "referredBy"=$1)::int AS n,
              (SELECT COALESCE(sum(referral_paise),0) FROM payments WHERE referrer_id=$1 AND status IN ('paid','partially_refunded'))::int AS earned`, [u.id]),
  ]);
  const active = memberships.filter((m) => new Date(m.ends_at) > new Date());
  const code = (u as { referralCode?: string | null }).referralCode;
  const base = process.env.BETTER_AUTH_URL ?? "";
  return (
    <div className="space-y-8">
      <PageHeader icon={CreditCard} accent="bg-ink-900" title="Plans & Billing" subtitle="Premium plans, your payments, invoices and referral earnings." />

      <section>
        <h2 className="mb-3 font-bold">Your plan</h2>
        {active.length === 0 ? <p className="card p-5 text-sm text-ink-900/65">You&apos;re on the free plan.</p> : (
          <div className="card divide-y divide-ink-900/5">
            {active.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <span><b>{m.name}</b> · {m.status === "trial" ? "free trial" : m.status === "cancelled" ? "won't renew" : m.razorpay_subscription_id ? "auto-renews" : "active"} until {fmtDate(m.ends_at)}</span>
                {m.status === "active" && m.razorpay_subscription_id && <form action={cancelAutoRenew}><input type="hidden" name="id" value={m.id} /><SubmitButton className="btn-ghost btn-sm">Cancel auto-renewal</SubmitButton></form>}
              </div>
            ))}
          </div>
        )}
      </section>

      {plans.length > 0 && (
        <section>
          <h2 className="mb-3 font-bold">Premium plans</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((p) => (
              <div key={p.id} className="card flex flex-col p-5">
                <p className="font-bold">{p.name}</p>
                <p className="h-display mt-2 text-3xl font-semibold">{rupees(p.price_paise)}<span className="text-sm font-normal text-ink-900/55"> / {p.period_days} days{p.price_paise && st.gst.enabled ? ` + ${st.gst.percent}% GST` : ""}</span></p>
                {p.description && <p className="mt-2 text-sm text-ink-900/70">{p.description}</p>}
                <ul className="mt-3 space-y-1.5 text-sm">
                  {p.features.map((f) => <li key={f} className="flex gap-2"><Check size={15} className="mt-0.5 text-emerald-600" />{FEATURE_KEYS[f as keyof typeof FEATURE_KEYS] ?? f}</li>)}
                </ul>
                <div className="mt-auto pt-4"><PayButton purpose="plan" refId={p.id} extras label={p.trial_days && !p.had ? `Start ${p.trial_days}-day free trial` : p.recurring ? "Subscribe (auto-renews)" : p.had ? "Buy / extend plan" : "Buy plan"} done="/dashboard/billing" /></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {st.features.referrals && code && (
        <section className="card p-5">
          <h2 className="flex items-center gap-2 font-bold"><Gift size={17} /> Refer and earn</h2>
          <p className="mt-1 text-sm text-ink-900/65">Share your code. You earn {st.referral_percent}% of what HealthConnect earns from members you refer.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="rounded-xl bg-paper px-4 py-2 font-mono text-lg font-bold tracking-wider">{code}</span>
            <span className="break-all text-sm text-ink-900/60">{base}/sign-up?ref={code}</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-md"><Stat label="Members referred" value={refs[0]?.n ?? 0} /><Stat label="Referral earnings" value={inr(refs[0]?.earned ?? 0)} hint="Paid out with settlements" /></div>
        </section>
      )}

      <section>
        <h2 className="mb-3 flex items-center gap-2 font-bold"><Receipt size={17} /> Payment history</h2>
        {payments.length === 0 ? <Empty title="No payments yet" hint="Receipts and tax invoices for everything you buy appear here." /> : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Item</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Invoice</th></tr></thead>
              <tbody className="divide-y divide-ink-900/5">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap">{fmtDate(p.created_at)}</td>
                    <td className="px-4 py-2.5"><span className="block text-xs text-ink-900/50">{PURPOSE_LABEL[p.purpose]}</span>{p.description}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{rupees(p.amount_paise)}{p.refunded_paise ? <span className="block text-xs text-rose-700">refunded {rupees(p.refunded_paise)}</span> : null}</td>
                    <td className="px-4 py-2.5 capitalize">{p.status.replace("_", " ")}</td>
                    <td className="px-4 py-2.5">{p.invoice_no ? <Link href={`/invoice/${p.id}`} target="_blank" className="font-semibold text-ink-700 hover:underline">{p.invoice_no}</Link> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

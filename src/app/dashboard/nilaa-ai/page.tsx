import { Check, Sparkles } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Field, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { PayButton } from "@/components/pay/PayButton";
import { getSettings, rupees } from "@/lib/settings";
import { requestNilaaDemo } from "./actions";

export const metadata = { title: "Nilaa Healthcare AI – HealthConnect" };

export default async function NilaaAiPage() {
  const u = await requireUser();
  const st = await getSettings();
  const n = st.nilaa_ai;
  const [plans, asked] = await Promise.all([
    query<{ id: number; name: string; price_paise: number; period_days: number; trial_days: number; description: string | null; had: boolean }>(
      `SELECT id, name, price_paise, period_days, trial_days, description, EXISTS (SELECT 1 FROM memberships m WHERE m.plan_id=plans.id AND m.user_id=$1) AS had FROM plans WHERE audience='nilaa' AND active ORDER BY price_paise`, [u.id]),
    queryOne<{ created_at: string }>(`SELECT created_at FROM enquiries WHERE user_id=$1 AND item_type='nilaa_demo' ORDER BY created_at DESC LIMIT 1`, [u.id]),
  ]);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader icon={Sparkles} accent="bg-gradient-to-br from-ink-700 to-teal-500" title={n.headline} subtitle="From Nilaa AI, the team behind HealthConnect." />
      <section className="card p-6">
        <p className="whitespace-pre-line text-[0.98rem] leading-relaxed text-ink-900/80">{n.summary}</p>
        {n.features.length > 0 && (
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">{n.features.map((f) => <li key={f} className="flex items-start gap-2 text-sm"><Check size={16} className="mt-0.5 shrink-0 text-emerald-600" /> {f}</li>)}</ul>
        )}
      </section>
      {plans.length > 0 && (
        <section>
          <h2 className="mb-3 font-bold">Subscription options</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((p) => (
              <div key={p.id} className="card flex flex-col p-5">
                <p className="font-bold">{p.name}</p>
                <p className="h-display mt-2 text-3xl font-semibold">{rupees(p.price_paise)}<span className="text-sm font-normal text-ink-900/55"> / {p.period_days} days{p.price_paise ? " + GST" : ""}</span></p>
                {p.description && <p className="mt-2 text-sm text-ink-900/70">{p.description}</p>}
                <div className="mt-auto pt-4"><PayButton purpose="plan" refId={p.id} extras label={p.trial_days && !p.had ? `Start ${p.trial_days}-day free trial` : "Subscribe"} done="/dashboard/billing" /></div>
              </div>
            ))}
          </div>
        </section>
      )}
      {n.demo_enabled && (
        <section className="card p-6">
          <h2 className="font-bold">Request a demo</h2>
          {asked ? <p className="mt-2 text-sm text-emerald-700">Thanks — we received your demo request. Our team will contact you shortly.</p> : (
            <form action={requestNilaaDemo} className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Organisation *"><input name="org" required defaultValue={u.organization ?? ""} className="input" /></Field>
              <Field label="Phone *"><input name="phone" required defaultValue={(u as { phone?: string }).phone ?? ""} className="input" /></Field>
              <Field label="Number of beds / staff"><input name="size" className="input" /></Field>
              <Field label="Preferred time"><input name="when" className="input" placeholder="e.g. weekday afternoons" /></Field>
              <Field label="What would you like to see? *" full><textarea name="details" required maxLength={1500} className="input min-h-20" /></Field>
              <div className="sm:col-span-2"><SubmitButton>Request demo</SubmitButton></div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}

import { query } from "@/lib/db";
import { Empty, Field, FormPanel, Stat, fmtDate, fmtDateTime } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { FEATURE_KEYS, PURPOSES, PURPOSE_LABEL, type Purpose } from "@/lib/payments";
import { DEFAULTS, getSettings, inr, rupees } from "@/lib/settings";
import { ROLES } from "@/lib/modules";
import { razorpayEnabled } from "@/lib/razorpay";
import { emailEnabled, whatsappEnabled } from "@/lib/outbound";
import { adminRefund, broadcast, endAd, recordSettlement, reviewAd, saveCompany, saveCoupon, savePlan, savePricing, toggleCoupon } from "../super-actions";

const r2 = (p: number) => (p / 100).toString();
const LABEL: Record<string, string> = {
  featured_job: "Featured jobs", urgent_job: "Urgent jobs", ads: "Adverts", enquiry_unlock: "Business enquiry charges", course_commission: "Commission on courses",
  event_commission: "Commission on event tickets", booking_commission: "Commission on consultations", ad_per_day: "Advert, per day", enquiry_unlock_price: "Enquiry unlock",
  worldwide_jobs: "Worldwide live jobs", worldwide_tenders: "Worldwide live tenders", health_news: "Health news in feed", paid_courses: "Paid courses", paid_events: "Paid events",
  services: "Consultant services", referrals: "Referral programme", job_posts_per_month: "Job posts per month (free plan)", quotes_per_month: "Quotations per month (free plan)",
};

export async function Plans() {
  const plans = await query<{ id: number; name: string; audience: string; price_paise: number; period_days: number; trial_days: number; features: string[]; description: string | null; recurring: boolean; active: boolean; members: number }>(
    `SELECT p.*, (SELECT count(*) FROM memberships m WHERE m.plan_id=p.id AND m.ends_at > now())::int AS members FROM plans p ORDER BY p.audience, p.price_paise`);
  const PlanForm = ({ p }: { p?: (typeof plans)[number] }) => (
    <form action={savePlan} className="grid gap-3 sm:grid-cols-3">
      {p && <input type="hidden" name="id" value={p.id} />}
      <Field label="Name *"><input name="name" required defaultValue={p?.name} className="input" /></Field>
      <Field label="For"><select name="audience" defaultValue={p?.audience ?? "all"} className="input"><option value="all">Everyone</option>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}<option value="nilaa">Nilaa Healthcare AI</option></select></Field>
      <Field label="Price (₹, before GST)"><input name="price" type="number" min={0} step="0.01" defaultValue={p ? r2(p.price_paise) : 0} className="input" /></Field>
      <Field label="Period (days)"><input name="period_days" type="number" min={1} defaultValue={p?.period_days ?? 30} className="input" /></Field>
      <Field label="Free trial (days)"><input name="trial_days" type="number" min={0} defaultValue={p?.trial_days ?? 0} className="input" /></Field>
      <div className="flex flex-col justify-end gap-1 pb-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="recurring" defaultChecked={p?.recurring} className="accent-ink-900" /> Auto-renew (Razorpay Subscriptions)</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={p?.active ?? true} className="accent-ink-900" /> Available to buy</label>
      </div>
      <Field label="Description" full><input name="description" defaultValue={p?.description ?? ""} className="input" /></Field>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm sm:col-span-3">{Object.entries(FEATURE_KEYS).map(([k, l]) => <label key={k} className="flex items-center gap-1.5"><input type="checkbox" name="features" value={k} defaultChecked={p?.features.includes(k)} className="accent-ink-900" /> {l}</label>)}</div>
      <div className="sm:col-span-3"><SubmitButton className="btn-primary btn-sm">{p ? "Save plan" : "Create plan"}</SubmitButton></div>
    </form>
  );
  return (
    <div className="space-y-4">
      <div className="card p-5"><h3 className="mb-3 font-bold">＋ New plan</h3><PlanForm /></div>
      {plans.length === 0 ? <Empty title="No plans yet" hint="Create premium memberships for hospitals, vendors, recruiters and professionals." /> : plans.map((p) => (
        <details key={p.id} className="card p-5">
          <summary className="cursor-pointer list-none"><b>{p.name}</b> · {p.audience} · {rupees(p.price_paise)} / {p.period_days} days{p.trial_days ? ` · ${p.trial_days}-day trial` : ""}{p.recurring ? " · auto-renew" : ""} · {p.members} active member{p.members === 1 ? "" : "s"}{!p.active && <span className="chip ml-2">hidden</span>}</summary>
          <div className="mt-4"><PlanForm p={p} /></div>
        </details>
      ))}
    </div>
  );
}

export async function Pricing() {
  const st = await getSettings();
  return (
    <div className="space-y-6">
      <p className="card p-4 text-sm">Payments: <b>{razorpayEnabled() ? "Razorpay connected" : "Razorpay not connected (set RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET)"}</b> · Email: <b>{emailEnabled() ? "on" : "off"}</b> · WhatsApp: <b>{whatsappEnabled() ? "on" : "off"}</b></p>
      <form action={savePricing} className="card space-y-6 p-6">
        <section>
          <h3 className="mb-2 font-bold">Free or paid</h3>
          <div className="grid gap-2 text-sm sm:grid-cols-2">{Object.keys(DEFAULTS.paid).map((k) => <label key={k} className="flex items-center gap-2"><input type="checkbox" name={`paid_${k}`} defaultChecked={st.paid[k]} className="accent-ink-900" /> {LABEL[k] ?? k} — paid</label>)}</div>
        </section>
        <section className="grid gap-3 sm:grid-cols-4">
          <Field label="Featured job (₹)"><input name="price_featured_job" type="number" min={0} step="0.01" defaultValue={r2(st.prices.featured_job)} className="input" /></Field>
          <Field label="Featured for (days)"><input name="featured_days" type="number" min={1} defaultValue={st.featured_days} className="input" /></Field>
          <Field label="Urgent job (₹)"><input name="price_urgent_job" type="number" min={0} step="0.01" defaultValue={r2(st.prices.urgent_job)} className="input" /></Field>
          <Field label="Urgent for (days)"><input name="urgent_days" type="number" min={1} defaultValue={st.urgent_days} className="input" /></Field>
          <Field label="Advert per day (₹)"><input name="price_ad_per_day" type="number" min={0} step="0.01" defaultValue={r2(st.prices.ad_per_day)} className="input" /></Field>
          <Field label="Enquiry unlock (₹)"><input name="price_enquiry_unlock" type="number" min={0} step="0.01" defaultValue={r2(st.prices.enquiry_unlock)} className="input" /></Field>
        </section>
        <section className="grid gap-3 sm:grid-cols-4">
          {Object.keys(DEFAULTS.commission_percent).map((k) => <Field key={k} label={`Commission on ${k}s (%)`}><input name={`commission_${k}`} type="number" min={0} max={100} step="0.5" defaultValue={st.commission_percent[k]} className="input" /></Field>)}
          <Field label="Referral share (% of platform revenue)"><input name="referral_percent" type="number" min={0} max={100} step="0.5" defaultValue={st.referral_percent} className="input" /></Field>
        </section>
        <section className="grid gap-3 sm:grid-cols-4">
          <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="gst_enabled" defaultChecked={st.gst.enabled} className="accent-ink-900" /> Charge GST</label>
          <Field label="GST rate (%)"><input name="gst_percent" type="number" min={0} max={28} step="0.5" defaultValue={st.gst.percent} className="input" /></Field>
          {Object.keys(DEFAULTS.limits).map((k) => <Field key={k} label={`${LABEL[k] ?? k} (0 = unlimited)`}><input name={`limit_${k}`} type="number" min={0} defaultValue={st.limits[k]} className="input" /></Field>)}
        </section>
        <section>
          <h3 className="mb-2 font-bold">Features on / off</h3>
          <div className="grid gap-2 text-sm sm:grid-cols-3">{Object.keys(DEFAULTS.features).map((k) => <label key={k} className="flex items-center gap-2"><input type="checkbox" name={`feature_${k}`} defaultChecked={st.features[k]} className="accent-ink-900" /> {LABEL[k] ?? k}</label>)}</div>
        </section>
        <SubmitButton>Save pricing & switches</SubmitButton>
      </form>
      <form action={saveCompany} className="card grid gap-3 p-6 sm:grid-cols-2">
        <h3 className="font-bold sm:col-span-2">Invoice details & Nilaa Healthcare AI page</h3>
        <Field label="Legal name"><input name="legal_name" defaultValue={st.company.legal_name} className="input" /></Field>
        <Field label="GSTIN"><input name="gstin" defaultValue={st.company.gstin} maxLength={15} className="input uppercase" /></Field>
        <Field label="State"><input name="state" defaultValue={st.company.state} className="input" /></Field>
        <Field label="Billing email"><input name="email" defaultValue={st.company.email} className="input" /></Field>
        <Field label="Invoice prefix"><input name="invoice_prefix" defaultValue={st.company.invoice_prefix} maxLength={8} className="input uppercase" /></Field>
        <Field label="Address" full><textarea name="address" defaultValue={st.company.address} className="input min-h-16" /></Field>
        <Field label="Nilaa AI headline"><input name="nilaa_headline" defaultValue={st.nilaa_ai.headline} className="input" /></Field>
        <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="nilaa_demo" defaultChecked={st.nilaa_ai.demo_enabled} className="accent-ink-900" /> Accept demo requests</label>
        <Field label="Nilaa AI description" full><textarea name="nilaa_summary" defaultValue={st.nilaa_ai.summary} className="input min-h-20" /></Field>
        <Field label="Nilaa AI features (one per line)" full><textarea name="nilaa_features" defaultValue={st.nilaa_ai.features.join("\n")} className="input min-h-20" /></Field>
        <div className="sm:col-span-2"><SubmitButton>Save details</SubmitButton></div>
      </form>
    </div>
  );
}

export async function Coupons() {
  const rows = await query<{ code: string; percent_off: number | null; flat_paise: number | null; applies_to: string; max_uses: number | null; used: number; valid_until: string | null; active: boolean }>(`SELECT * FROM coupons ORDER BY created_at DESC`);
  return (
    <>
      <FormPanel title="＋ Create or update a coupon" action={saveCoupon} submit="Save coupon" open={!rows.length}>
        <Field label="Code *"><input name="code" required maxLength={40} className="input uppercase" placeholder="e.g. LAUNCH20" /></Field>
        <Field label="Applies to"><select name="applies_to" className="input"><option value="all">Everything</option>{PURPOSES.map((p) => <option key={p} value={p}>{PURPOSE_LABEL[p]}</option>)}</select></Field>
        <Field label="Percent off"><input name="percent_off" type="number" min={0} max={100} className="input" /></Field>
        <Field label="…or flat amount off (₹)"><input name="flat" type="number" min={0} className="input" /></Field>
        <Field label="Max uses (blank = unlimited)"><input name="max_uses" type="number" min={1} className="input" /></Field>
        <Field label="Valid until"><input name="valid_until" type="date" className="input" /></Field>
      </FormPanel>
      {rows.length === 0 ? <Empty title="No coupons yet" /> : (
        <div className="card divide-y divide-ink-900/5">
          {rows.map((c) => (
            <div key={c.code} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
              <span className="font-mono font-bold">{c.code}</span>
              <span className="flex-1">{c.percent_off ? `${c.percent_off}% off` : `${rupees(c.flat_paise)} off`} · {c.applies_to === "all" ? "everything" : PURPOSE_LABEL[c.applies_to as Purpose]} · used {c.used}{c.max_uses ? `/${c.max_uses}` : ""}{c.valid_until ? ` · until ${fmtDate(c.valid_until)}` : ""}</span>
              <form action={toggleCoupon}><input type="hidden" name="code" value={c.code} /><SubmitButton className="btn-ghost btn-sm">{c.active ? "Deactivate" : "Activate"}</SubmitButton></form>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export async function Payments({ q, status }: { q?: string; status?: string }) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (q) { params.push(`%${q}%`); where.push(`(u.email ILIKE $${params.length} OR p.description ILIKE $${params.length} OR p.invoice_no ILIKE $${params.length} OR p.razorpay_payment_id ILIKE $${params.length})`); }
  if (status) { params.push(status); where.push(`p.status = $${params.length}`); }
  const [rows, payees, stuck] = await Promise.all([
    query<{ id: number; purpose: Purpose; description: string; amount_paise: number; refunded_paise: number; status: string; invoice_no: string | null; created_at: string; email: string | null; razorpay_payment_id: string | null }>(
      `SELECT p.id, p.purpose, p.description, p.amount_paise, p.refunded_paise, p.status, p.invoice_no, p.created_at, u.email, p.razorpay_payment_id
       FROM payments p LEFT JOIN "user" u ON u.id=p.user_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY p.created_at DESC LIMIT 200`, params),
    query<{ payee_id: string; name: string; email: string; n: number; net: number }>(
      `SELECT p.payee_id, u.name, u.email, count(*)::int AS n, sum(p.base_paise - p.discount_paise - p.commission_paise)::int AS net
       FROM payments p JOIN "user" u ON u.id=p.payee_id WHERE p.status='paid' AND p.settlement_id IS NULL GROUP BY p.payee_id, u.name, u.email ORDER BY net DESC`),
    query<{ n: number }>(`SELECT count(*)::int AS n FROM payments WHERE status='created' AND razorpay_order_id IS NOT NULL AND created_at < now() - interval '30 minutes' AND created_at > now() - interval '7 days'`),
  ]);
  return (
    <div className="space-y-6">
      {stuck[0].n > 0 && <p className="rounded-2xl bg-amber-50 px-5 py-3 text-sm text-amber-900">{stuck[0].n} payment{stuck[0].n === 1 ? "" : "s"} started but not confirmed in the last week. The webhook confirms late payments automatically; use <b>Check with Razorpay</b> to reconcile one now.</p>}
      <section>
        <h3 className="mb-3 font-bold">Settlements due to providers</h3>
        {payees.length === 0 ? <p className="text-sm text-ink-900/55">Nothing due.</p> : (
          <div className="card divide-y divide-ink-900/5">
            {payees.map((p) => (
              <form key={p.payee_id} action={recordSettlement} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <input type="hidden" name="payee" value={p.payee_id} />
                <span className="flex-1"><b>{p.name}</b> · {p.email} · {p.n} sale{p.n === 1 ? "" : "s"} · due <b>{inr(p.net)}</b></span>
                <input name="reference" placeholder="Bank transfer / UTR ref" className="input w-48 py-1.5" />
                <SubmitButton className="btn-primary btn-sm">Record payout</SubmitButton>
              </form>
            ))}
          </div>
        )}
      </section>
      <section>
        <form className="mb-3 flex flex-wrap gap-2">
          <input type="hidden" name="tab" value="payments" />
          <input name="q" defaultValue={q} placeholder="Email, invoice, payment id or item" className="input min-w-52 flex-1" />
          <select name="status" defaultValue={status ?? ""} className="input w-auto"><option value="">All statuses</option>{["created", "paid", "failed", "refunded", "partially_refunded"].map((x) => <option key={x}>{x}</option>)}</select>
          <button className="btn-primary">Filter</button>
          <a href="/api/export/payments" className="btn-ghost">Export CSV</a>
        </form>
        {rows.length === 0 ? <Empty title="No payments" /> : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Member</th><th className="px-4 py-3">Item</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead>
              <tbody className="divide-y divide-ink-900/5">
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap">{fmtDateTime(p.created_at)}</td>
                    <td className="px-4 py-2.5">{p.email}</td>
                    <td className="px-4 py-2.5"><span className="block text-xs text-ink-900/50">{PURPOSE_LABEL[p.purpose]}{p.invoice_no ? ` · ${p.invoice_no}` : ""}</span>{p.description}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{rupees(p.amount_paise)}{p.refunded_paise ? <span className="block text-xs text-rose-700">−{rupees(p.refunded_paise)}</span> : null}</td>
                    <td className="px-4 py-2.5">{p.status}</td>
                    <td className="px-4 py-2.5">
                      {["paid", "partially_refunded"].includes(p.status) && (
                        <form action={adminRefund} className="flex gap-1"><input type="hidden" name="id" value={p.id} />
                          <input name="amount" type="number" min={1} step="0.01" defaultValue={r2(p.amount_paise - p.refunded_paise)} className="input w-24 py-1 text-xs" />
                          <input name="reason" placeholder="Reason" className="input w-28 py-1 text-xs" />
                          <SubmitButton className="btn-ghost btn-sm">Refund</SubmitButton></form>
                      )}
                      {p.status === "created" && <a href={`/api/pay/reconcile?id=${p.id}`} className="text-xs font-semibold text-ink-700 hover:underline">Check with Razorpay</a>}
                      {p.invoice_no && <a href={`/invoice/${p.id}`} target="_blank" className="ml-2 text-xs font-semibold text-ink-700 hover:underline">Invoice</a>}
                    </td>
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

export async function Revenue() {
  const [months, byPurpose, totals] = await Promise.all([
    query<{ month: string; gross: number; gst: number; refunds: number; platform: number; referral: number; n: number }>(
      `SELECT to_char(date_trunc('month', paid_at), 'Mon YYYY') AS month, count(*)::int AS n, sum(amount_paise)::int AS gross, sum(gst_paise)::int AS gst, sum(refunded_paise)::int AS refunds,
              sum(CASE WHEN status='refunded' THEN 0 ELSE commission_paise END)::int AS platform, sum(CASE WHEN status='refunded' THEN 0 ELSE referral_paise END)::int AS referral
       FROM payments WHERE status IN ('paid','partially_refunded','refunded') AND paid_at IS NOT NULL GROUP BY date_trunc('month', paid_at) ORDER BY date_trunc('month', paid_at) DESC LIMIT 24`),
    query<{ purpose: Purpose; n: number; gross: number; platform: number }>(
      `SELECT purpose, count(*)::int AS n, sum(amount_paise - refunded_paise)::int AS gross, sum(CASE WHEN status='refunded' THEN 0 ELSE commission_paise END)::int AS platform
       FROM payments WHERE status IN ('paid','partially_refunded','refunded') GROUP BY purpose ORDER BY gross DESC`),
    query<{ gross: number; platform: number; gst: number; refunds: number; owed: number }>(
      `SELECT COALESCE(sum(amount_paise),0)::int AS gross, COALESCE(sum(CASE WHEN status='refunded' THEN 0 ELSE commission_paise END),0)::int AS platform,
              COALESCE(sum(gst_paise),0)::int AS gst, COALESCE(sum(refunded_paise),0)::int AS refunds,
              COALESCE(sum(base_paise - discount_paise - commission_paise) FILTER (WHERE status='paid' AND payee_id IS NOT NULL AND settlement_id IS NULL),0)::int AS owed
       FROM payments WHERE status IN ('paid','partially_refunded','refunded')`),
  ]);
  const t = totals[0];
  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-900/60">HealthConnect revenue only (separate from other Nilaa AI products). Platform revenue = commissions on provider sales plus the full net price of platform products (plans, featured jobs, ads, enquiries), before referral payouts.</p>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Collected" value={inr(t.gross)} /><Stat label="Platform revenue" value={inr(t.platform)} /><Stat label="GST collected" value={inr(t.gst)} />
        <Stat label="Refunded" value={inr(t.refunds)} /><Stat label="Owed to providers" value={inr(t.owed)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto">
          <h3 className="px-5 pt-4 font-bold">By month</h3>
          <table className="mt-2 w-full text-sm"><thead className="bg-paper text-left text-xs uppercase text-ink-900/55"><tr><th className="px-4 py-2">Month</th><th className="px-4 py-2">Payments</th><th className="px-4 py-2">Collected</th><th className="px-4 py-2">Platform</th><th className="px-4 py-2">GST</th><th className="px-4 py-2">Referrals</th></tr></thead>
            <tbody className="divide-y divide-ink-900/5">{months.map((m) => <tr key={m.month}><td className="px-4 py-2">{m.month}</td><td className="px-4 py-2">{m.n}</td><td className="px-4 py-2">{inr(m.gross)}</td><td className="px-4 py-2">{inr(m.platform)}</td><td className="px-4 py-2">{inr(m.gst)}</td><td className="px-4 py-2">{inr(m.referral)}</td></tr>)}</tbody></table>
          {months.length === 0 && <p className="p-5 text-sm text-ink-900/55">No revenue yet.</p>}
        </section>
        <section className="card overflow-x-auto">
          <h3 className="px-5 pt-4 font-bold">By source</h3>
          <table className="mt-2 w-full text-sm"><thead className="bg-paper text-left text-xs uppercase text-ink-900/55"><tr><th className="px-4 py-2">Source</th><th className="px-4 py-2">Payments</th><th className="px-4 py-2">Collected (net of refunds)</th><th className="px-4 py-2">Platform</th></tr></thead>
            <tbody className="divide-y divide-ink-900/5">{byPurpose.map((m) => <tr key={m.purpose}><td className="px-4 py-2">{PURPOSE_LABEL[m.purpose]}</td><td className="px-4 py-2">{m.n}</td><td className="px-4 py-2">{inr(m.gross)}</td><td className="px-4 py-2">{inr(m.platform)}</td></tr>)}</tbody></table>
          {byPurpose.length === 0 && <p className="p-5 text-sm text-ink-900/55">No revenue yet.</p>}
        </section>
      </div>
    </div>
  );
}

export async function Ads() {
  const rows = await query<{ id: number; title: string; body: string; kind: string; status: string; days: number; email: string; link: string | null; impressions: number; clicks: number; ends_at: string | null; target_roles: string[]; target_countries: string[] }>(
    `SELECT a.*, u.email FROM ads a JOIN "user" u ON u.id=a.user_id WHERE a.status IN ('pending_review','active') ORDER BY (a.status='pending_review') DESC, a.created_at DESC`);
  if (!rows.length) return <Empty title="No adverts to review or running" hint="Paid adverts wait here for approval before going live." />;
  return (
    <div className="space-y-3">
      {rows.map((a) => (
        <div key={a.id} className="card p-5 text-sm">
          <p><span className="chip mr-2">{a.kind === "banner" ? "Banner" : "Sponsored post"}</span><b>{a.title}</b> <span className="chip ml-1">{a.status === "active" ? `Live till ${fmtDate(a.ends_at)}` : "Waiting for review"}</span></p>
          <p className="mt-1 whitespace-pre-line text-ink-900/75">{a.body}</p>
          <p className="mt-1 text-xs text-ink-900/55">{a.email} · {a.days} days · {a.target_roles.join(", ") || "everyone"}{a.target_countries.length ? ` · ${a.target_countries.join(", ")}` : ""}{a.link ? ` · ${a.link}` : ""} · {a.impressions} views · {a.clicks} clicks</p>
          {a.status === "pending_review" ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <form action={reviewAd}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="decision" value="approve" /><SubmitButton className="btn-primary btn-sm">Approve & go live</SubmitButton></form>
              <form action={reviewAd} className="flex min-w-52 flex-1 gap-2"><input type="hidden" name="id" value={a.id} /><input type="hidden" name="decision" value="reject" />
                <input name="note" required placeholder="Reason for rejecting" className="input flex-1 py-1.5" /><SubmitButton className="btn-ghost btn-sm">Reject & refund</SubmitButton></form>
            </div>
          ) : <form action={endAd} className="mt-3"><input type="hidden" name="id" value={a.id} /><SubmitButton className="btn-ghost btn-sm">Stop advert</SubmitButton></form>}
        </div>
      ))}
    </div>
  );
}

export async function Notify() {
  const sent = await query<{ created_at: string; admin_email: string; target: string; details: { title?: string; recipients?: number } }>(`SELECT created_at, admin_email, target, details FROM audit_log WHERE action='broadcast' ORDER BY created_at DESC LIMIT 20`);
  return (
    <div className="space-y-6">
      <form action={broadcast} className="card grid gap-3 p-6 sm:grid-cols-2">
        <h3 className="font-bold sm:col-span-2">Send a notification</h3>
        <Field label="Title *" full><input name="title" required maxLength={160} className="input" /></Field>
        <Field label="Message" full><textarea name="body" maxLength={500} className="input min-h-20" /></Field>
        <Field label="Link (optional)"><input name="link" className="input" placeholder="/dashboard/events" /></Field>
        <Field label="To"><select name="role" className="input"><option value="">Everyone</option>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select></Field>
        <div className="flex flex-wrap gap-4 text-sm sm:col-span-2">
          <label className="flex items-center gap-2"><input type="checkbox" name="verified" className="accent-ink-900" /> Verified members only</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="email" className="accent-ink-900" disabled={!emailEnabled()} /> Also email (members who allow it){!emailEnabled() && " — email not configured"}</label>
        </div>
        <div className="sm:col-span-2"><SubmitButton>Send</SubmitButton></div>
      </form>
      {sent.length > 0 && <div className="card divide-y divide-ink-900/5">{sent.map((x, i) => <p key={i} className="px-5 py-3 text-sm">{fmtDateTime(x.created_at)} · {x.details?.title} · to {x.target} · {x.details?.recipients} members · by {x.admin_email}</p>)}</div>}
    </div>
  );
}

export async function Audit() {
  const rows = await query<{ id: number; admin_email: string; action: string; target: string | null; details: unknown; created_at: string }>(`SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 300`);
  if (!rows.length) return <Empty title="No admin actions yet" />;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Admin</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Target</th><th className="px-4 py-3">Details</th></tr></thead>
        <tbody className="divide-y divide-ink-900/5">
          {rows.map((r) => <tr key={r.id}><td className="px-4 py-2 whitespace-nowrap">{fmtDateTime(r.created_at)}</td><td className="px-4 py-2">{r.admin_email}</td><td className="px-4 py-2">{r.action}</td><td className="px-4 py-2">{r.target}</td><td className="max-w-md truncate px-4 py-2 text-xs text-ink-900/60">{r.details ? JSON.stringify(r.details) : ""}</td></tr>)}
        </tbody>
      </table>
    </div>
  );
}

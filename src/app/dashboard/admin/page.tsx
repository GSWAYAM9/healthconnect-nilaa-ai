import { ShieldCheck, Trash2 } from "lucide-react";
import { query } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { Empty, Field, FormPanel, PageHeader, Stat, Tabs, fmtDate, fmtDateTime } from "@/components/ui";
import { LocalDateTimeInput } from "@/components/LocalDateTimeInput";
import { SubmitButton } from "@/components/SubmitButton";
import { addEvent, addTraining, adminApprove, adminDelete } from "./actions";
import { Members, Reports, Verification } from "./sections/people";
import { Ads, Audit, Coupons, Notify, Payments, Plans, Pricing, Revenue } from "./sections/money";

export const metadata = { title: "Admin – HealthConnect" };

const TABS = [
  { id: "overview", label: "Overview" }, { id: "members", label: "Members" }, { id: "verification", label: "Verification" }, { id: "reports", label: "Reports" },
  { id: "moderation", label: "Moderation" }, { id: "ads", label: "Ads" }, { id: "payments", label: "Payments" }, { id: "revenue", label: "Revenue" },
  { id: "plans", label: "Plans" }, { id: "pricing", label: "Pricing & settings" }, { id: "coupons", label: "Coupons" }, { id: "training", label: "CME" },
  { id: "events", label: "Events" }, { id: "enquiries", label: "Enrolments & demos" }, { id: "notify", label: "Notify" }, { id: "audit", label: "Audit log" },
];

function DeleteButton({ kind, id }: { kind: string; id: number }) {
  return (
    <form action={adminDelete}>
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
      <SubmitButton className="rounded p-1.5 text-ink-900/35 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></SubmitButton>
    </form>
  );
}

function Rows({ rows, kind, render }: { rows: { id: number }[]; kind: string; render: (r: never) => React.ReactNode }) {
  if (!rows.length) return <Empty title="Nothing published yet" hint="Use the form above to add the first one." />;
  return (
    <div className="card divide-y divide-ink-900/5">
      {rows.map((r) => (
        <div key={r.id} className="flex items-start gap-3 p-4">
          <div className="min-w-0 flex-1 text-sm">{render(r as never)}</div>
          <DeleteButton kind={kind} id={r.id} />
        </div>
      ))}
    </div>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; role?: string; status?: string }> }) {
  await requireAdmin();
  const { tab: t, q, role, status } = await searchParams;
  const tab = TABS.some((x) => x.id === t) ? t! : "overview";

  return (
    <>
      <PageHeader icon={ShieldCheck} accent="bg-ink-900" title="Admin"
        subtitle="Members, verification, moderation, monetisation, payments and platform settings." />
      <Tabs base="/dashboard/admin" current={tab} tabs={TABS} />
      {tab === "overview" && <Overview />}
      {tab === "enquiries" && <Enquiries />}
      {tab === "training" && <Trainings />}
      {tab === "events" && <Events />}
      {tab === "moderation" && <Moderation />}
      {tab === "members" && <Members q={q} role={role} />}
      {tab === "verification" && <Verification />}
      {tab === "reports" && <Reports />}
      {tab === "ads" && <Ads />}
      {tab === "payments" && <Payments q={q} status={status} />}
      {tab === "revenue" && <Revenue />}
      {tab === "plans" && <Plans />}
      {tab === "pricing" && <Pricing />}
      {tab === "coupons" && <Coupons />}
      {tab === "notify" && <Notify />}
      {tab === "audit" && <Audit />}
    </>
  );
}

async function Overview() {
  const [c] = await query<Record<string, number>>(
    `SELECT (SELECT count(*) FROM "user")::int AS users,
            (SELECT count(*) FROM "user" WHERE "createdAt" > now() - interval '7 days')::int AS new_users,
            (SELECT count(*) FROM "user" WHERE verified)::int AS verified,
            (SELECT count(*) FROM "user" WHERE suspended)::int AS suspended,
            (SELECT count(DISTINCT "userId") FROM session WHERE "updatedAt" > now() - interval '7 days')::int AS active7,
            (SELECT count(*) FROM posts WHERE created_at > now() - interval '7 days')::int AS posts7,
            (SELECT count(*) FROM jobs WHERE status='open')::int AS jobs,
            (SELECT count(*) FROM job_applications WHERE created_at > now() - interval '30 days')::int AS apps30,
            (SELECT count(*) FROM purchase_requirements WHERE status='open')::int AS open_reqs,
            (SELECT count(*) FROM vendor_listings)::int AS vendors,
            (SELECT count(*) FROM trainings)::int AS courses,
            (SELECT count(*) FROM events WHERE starts_at >= now())::int AS events,
            (SELECT count(*) FROM verification_requests WHERE status='pending')::int AS pending_verify,
            (SELECT count(*) FROM reports WHERE status='open')::int AS open_reports,
            (SELECT count(*) FROM ads WHERE status='pending_review')::int AS ads_review,
            (SELECT count(*) FROM memberships WHERE ends_at > now() AND status IN ('active','trial','cancelled'))::int AS members_paid,
            (SELECT COALESCE(sum(amount_paise - refunded_paise),0) FROM payments WHERE status IN ('paid','partially_refunded') AND paid_at > date_trunc('month', now()))::int AS revenue_month`,
  );
  const [roles, signups] = await Promise.all([
    query<{ role: string | null; n: number }>(`SELECT COALESCE("memberType", role) AS role, count(*)::int AS n FROM "user" GROUP BY 1 ORDER BY n DESC`),
    query<{ d: string; n: number }>(`SELECT to_char(d, 'DD Mon') AS d, (SELECT count(*) FROM "user" WHERE "createdAt"::date = d)::int AS n FROM generate_series(current_date - 29, current_date, interval '1 day') AS g(d) ORDER BY g.d`),
  ]);
  const max = Math.max(1, ...signups.map((x) => x.n));
  return (
    <div className="space-y-6">
      {(c.pending_verify > 0 || c.open_reports > 0 || c.ads_review > 0) && (
        <div className="flex flex-wrap gap-2 text-sm">
          {c.pending_verify > 0 && <a href="/dashboard/admin?tab=verification" className="chip bg-amber-50 text-amber-800">{c.pending_verify} verification request{c.pending_verify === 1 ? "" : "s"}</a>}
          {c.open_reports > 0 && <a href="/dashboard/admin?tab=reports" className="chip bg-rose-50 text-rose-700">{c.open_reports} open report{c.open_reports === 1 ? "" : "s"}</a>}
          {c.ads_review > 0 && <a href="/dashboard/admin?tab=ads" className="chip bg-sky-50 text-sky-800">{c.ads_review} advert{c.ads_review === 1 ? "" : "s"} to review</a>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Members" value={c.users} hint={`${c.new_users} joined this week · ${c.active7} active`} />
        <Stat label="Verified / suspended" value={`${c.verified} / ${c.suspended}`} />
        <Stat label="Paying members" value={c.members_paid} />
        <Stat label="Revenue this month" value={`₹${(c.revenue_month / 100).toLocaleString("en-IN")}`} />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <Stat label="Posts (7 days)" value={c.posts7} /><Stat label="Open jobs" value={c.jobs} /><Stat label="Applications (30 days)" value={c.apps30} />
        <Stat label="Open requirements" value={c.open_reqs} /><Stat label="Courses" value={c.courses} /><Stat label="Upcoming events" value={c.events} />
      </div>
      <div className="card p-5">
        <p className="mb-3 text-sm font-semibold">Sign-ups, last 30 days</p>
        <div className="flex h-32 items-end gap-1">{signups.map((x) => <div key={x.d} title={`${x.d}: ${x.n}`} className="flex-1 rounded-t bg-gold-500/80" style={{ height: `${Math.max(2, (x.n / max) * 100)}%` }} />)}</div>
        <div className="mt-1 flex justify-between text-[0.65rem] text-ink-900/45"><span>{signups[0]?.d}</span><span>{signups[signups.length - 1]?.d}</span></div>
      </div>
      <div className="card p-5">
        <p className="mb-2 text-sm font-semibold">Members by category</p>
        <div className="flex flex-wrap gap-2">{roles.map((r) => <span key={r.role ?? "none"} className="chip">{r.role ?? "not set"} · {r.n}</span>)}</div>
      </div>
    </div>
  );
}

async function Enquiries() {
  const demos = await query<{ id: number; details: string | null; meta: Record<string, string>; created_at: string; name: string; email: string }>(
    `SELECT e.id, e.details, e.meta, e.created_at, u.name, u.email FROM enquiries e JOIN "user" u ON u.id=e.user_id WHERE e.item_type='nilaa_demo' ORDER BY e.created_at DESC LIMIT 200`);
  const regs = await query<{ item_type: string; title: string | null; name: string; email: string; organization: string | null; created_at: string }>(
    `SELECT r.item_type, COALESCE(tr.title, ev.title) AS title, u.name, u.email, u.organization, r.created_at
     FROM enrollments r JOIN "user" u ON u.id=r.user_id
     LEFT JOIN trainings tr ON r.item_type='training' AND tr.id=r.item_id
     LEFT JOIN events ev ON r.item_type='event' AND ev.id=r.item_id
     ORDER BY r.created_at DESC LIMIT 200`,
  );
  return (
    <div className="space-y-8">
    <section>
      <h2 className="mb-3 font-bold">Nilaa Healthcare AI demo requests</h2>
      {demos.length === 0 ? <Empty title="No demo requests yet" /> : (
        <div className="card divide-y divide-ink-900/5">
          {demos.map((d) => <div key={d.id} className="p-4 text-sm"><p><b>{d.meta.org || d.name}</b> · {d.name} · <a className="underline" href={`mailto:${d.email}`}>{d.email}</a> · {d.meta.phone}{d.meta.size ? ` · ${d.meta.size}` : ""}{d.meta.when ? ` · prefers ${d.meta.when}` : ""}</p>{d.details && <p className="mt-1 text-ink-900/70">{d.details}</p>}<p className="text-xs text-ink-900/45">{fmtDateTime(d.created_at)}</p></div>)}
        </div>
      )}
    </section>
    <section>
      <h2 className="mb-3 font-bold">CME enrolments & event RSVPs</h2>
      {regs.length === 0 ? <Empty title="None yet" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55">
              <tr><th className="px-4 py-3">Type</th><th className="px-4 py-3">Listing</th><th className="px-4 py-3">Member</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Date</th></tr>
            </thead>
            <tbody className="divide-y divide-ink-900/5">
              {regs.map((r, i) => (
                <tr key={i}><td className="px-4 py-2.5">{r.item_type === "training" ? "CME" : "Event"}</td><td className="px-4 py-2.5">{r.title ?? "(removed)"}</td>
                  <td className="px-4 py-2.5">{r.name}{r.organization ? ` · ${r.organization}` : ""}</td><td className="px-4 py-2.5">{r.email}</td><td className="px-4 py-2.5">{fmtDate(r.created_at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
    </div>
  );
}

const linkField = <Field label="Official link" full><input name="link" type="url" className="input" placeholder="https://" /></Field>;

async function Trainings() {
  const rows = await query<{ id: number; title: string; provider: string; audience: string; format: string }>(`SELECT id, title, provider, audience, format FROM trainings ORDER BY id DESC`);
  return (
    <>
      <FormPanel title="＋ Publish a CME course or training" action={addTraining} submit="Publish" open={!rows.length}>
        <Field label="Title *" full><input name="title" required className="input" /></Field>
        <Field label="Provider *"><input name="provider" required className="input" /></Field>
        <Field label="For *"><select name="audience" required className="input">{["Doctors", "Nurses", "Allied health", "Administrators"].map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="CME credits"><input name="cme_credits" type="number" step="0.5" min={0} className="input" placeholder="e.g. 8" /></Field>
        <Field label="Format *"><select name="format" required className="input">{["Online", "In-person", "Hybrid"].map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Duration *"><input name="duration" required className="input" placeholder="e.g. 4 weeks" /></Field>
        <Field label="Price"><input name="price" className="input" /></Field>
        <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="certification" defaultChecked className="h-4 w-4 accent-ink-900" /> Certificate on completion</label>
        {linkField}
        <Field label="Description *" full><textarea name="description" required className="input min-h-20" /></Field>
      </FormPanel>
      <Rows rows={rows} kind="training" render={(r: (typeof rows)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.provider} · {r.audience} · {r.format}</p></>)} />
    </>
  );
}


async function Events() {
  const rows = await query<{ id: number; title: string; kind: string; starts_at: string; location: string }>(`SELECT id, title, kind, starts_at, location FROM events ORDER BY starts_at DESC LIMIT 200`);
  return (
    <>
      <FormPanel title="＋ Publish an official event" action={addEvent} submit="Publish" open={!rows.length}>
        <Field label="Title *" full><input name="title" required className="input" /></Field>
        <Field label="Type *"><select name="kind" required className="input">{["Conference", "CME Webinar", "Workshop", "Hands-on Course", "Symposium"].map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Date & time *"><LocalDateTimeInput name="starts_at" required /></Field>
        <Field label="Location *"><input name="location" required className="input" placeholder="City or “Online”" /></Field>
        <Field label="Organiser *"><input name="organizer" required defaultValue="HealthConnect" className="input" /></Field>
        {linkField}
        <Field label="Description *" full><textarea name="description" required className="input min-h-20" /></Field>
      </FormPanel>
      <Rows rows={rows} kind="event" render={(r: (typeof rows)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.kind} · {r.location} · {fmtDateTime(r.starts_at)}</p></>)} />
    </>
  );
}

async function ReviewQueue() {
  const items = await query<{ kind: string; id: number; title: string; reason: string | null; who: string | null; created_at: string }>(
    `SELECT * FROM (
       SELECT 'post' AS kind, p.id, left(p.content, 200) AS title, p.mod_reason AS reason, u.email AS who, p.created_at FROM posts p LEFT JOIN "user" u ON u.id=p.user_id WHERE p.moderation <> 'ok'
       UNION ALL SELECT 'job', j.id, j.title || ' · ' || j.org_name, j.mod_reason, u.email, j.created_at FROM jobs j LEFT JOIN "user" u ON u.id=j.posted_by WHERE j.moderation <> 'ok'
       UNION ALL SELECT 'vendor', v.id, v.title || ' · ' || v.company, v.mod_reason, u.email, v.created_at FROM vendor_listings v LEFT JOIN "user" u ON u.id=v.user_id WHERE v.moderation <> 'ok'
       UNION ALL SELECT 'event', e.id, e.title, e.mod_reason, u.email, e.created_at FROM events e LEFT JOIN "user" u ON u.id=e.user_id WHERE e.moderation <> 'ok'
       UNION ALL SELECT 'requirement', r.id, r.title, r.mod_reason, u.email, r.created_at FROM purchase_requirements r LEFT JOIN "user" u ON u.id=r.user_id WHERE r.moderation <> 'ok'
       UNION ALL SELECT 'offer', o.id, o.title, o.mod_reason, u.email, o.created_at FROM vendor_offers o LEFT JOIN "user" u ON u.id=o.user_id WHERE o.moderation <> 'ok'
       UNION ALL SELECT 'free', f.id, f.title, f.mod_reason, u.email, f.created_at FROM free_items f LEFT JOIN "user" u ON u.id=f.user_id WHERE f.moderation <> 'ok'
       UNION ALL SELECT 'course', t.id, t.title, t.mod_reason, u.email, t.created_at FROM trainings t LEFT JOIN "user" u ON u.id=t.user_id WHERE t.moderation <> 'ok'
       UNION ALL SELECT 'service', v.id, v.title, v.mod_reason, u.email, v.created_at FROM services v LEFT JOIN "user" u ON u.id=v.user_id WHERE v.moderation <> 'ok'
     ) q ORDER BY created_at DESC LIMIT 200`);
  if (!items.length) return <Empty title="Nothing waiting for review" hint="Content the Moderation AI holds back appears here for you to approve or remove." />;
  return (
    <div className="card divide-y divide-ink-900/5">
      {items.map((i) => (
        <div key={`${i.kind}-${i.id}`} className="flex flex-wrap items-start gap-3 p-4">
          <div className="min-w-0 flex-1 text-sm">
            <p><span className="chip mr-2 capitalize">{i.kind}</span><span className="font-semibold">{i.title}</span></p>
            <p className="mt-1 text-ink-900/60">{i.who ?? "—"} · {fmtDateTime(i.created_at)} · <span className="text-amber-800">{i.reason ?? "Held for review"}</span></p>
          </div>
          <form action={adminApprove}><input type="hidden" name="kind" value={i.kind} /><input type="hidden" name="id" value={i.id} /><SubmitButton className="btn-primary btn-sm">Approve</SubmitButton></form>
          <DeleteButton kind={i.kind} id={i.id} />
        </div>
      ))}
    </div>
  );
}

async function SuspiciousAccounts() {
  const rows = await query<{ id: string; name: string; email: string; role: string | null; created_at: string; blocked: number; flagged: number; cold_msgs: number; last_reason: string | null }>(
    `SELECT u.id, u.name, u.email, u.role, u."createdAt" AS created_at,
            count(*) FILTER (WHERE m.status='blocked' AND m.created_at > now() - interval '30 days')::int AS blocked,
            count(*) FILTER (WHERE m.status='flagged' AND m.created_at > now() - interval '30 days')::int AS flagged,
            (SELECT count(*) FROM messages x WHERE x.sender_id=u.id AND x.created_at > now() - interval '24 hours'
               AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=x.receiver_id AND f.following_id=u.id))::int AS cold_msgs,
            (SELECT reason FROM moderation_events z WHERE z.user_id=u.id ORDER BY created_at DESC LIMIT 1) AS last_reason
     FROM "user" u LEFT JOIN moderation_events m ON m.user_id=u.id
     GROUP BY u.id
     HAVING count(*) FILTER (WHERE m.status='blocked' AND m.created_at > now() - interval '30 days') >= 1
         OR count(*) FILTER (WHERE m.status='flagged' AND m.created_at > now() - interval '30 days') >= 3
         OR (SELECT count(*) FROM messages x WHERE x.sender_id=u.id AND x.created_at > now() - interval '24 hours'
               AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=x.receiver_id AND f.following_id=u.id)) >= 15
     ORDER BY blocked DESC, flagged DESC LIMIT 100`);
  if (!rows.length) return <Empty title="No suspicious accounts" hint="Accounts with blocked posts, repeated flags or mass cold messaging appear here." />;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55">
          <tr><th className="px-4 py-3">Member</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Blocked (30d)</th><th className="px-4 py-3">Flagged (30d)</th><th className="px-4 py-3">Cold messages (24h)</th><th className="px-4 py-3">Latest reason</th><th className="px-4 py-3">Joined</th></tr>
        </thead>
        <tbody className="divide-y divide-ink-900/5">
          {rows.map((r) => (
            <tr key={r.id}><td className="px-4 py-2.5"><p className="font-medium">{r.name}</p><p className="text-xs text-ink-900/55">{r.email}</p></td>
              <td className="px-4 py-2.5 capitalize">{r.role ?? "—"}</td><td className="px-4 py-2.5">{r.blocked}</td><td className="px-4 py-2.5">{r.flagged}</td>
              <td className="px-4 py-2.5">{r.cold_msgs}</td><td className="px-4 py-2.5">{r.last_reason ?? "—"}</td><td className="px-4 py-2.5">{fmtDate(r.created_at)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Moderation() {
  const [jobs, vendors, posts] = await Promise.all([
    query<{ id: number; title: string; org_name: string; who: string | null }>(`SELECT j.id, j.title, j.org_name, u.email AS who FROM jobs j LEFT JOIN "user" u ON u.id=j.posted_by ORDER BY j.created_at DESC LIMIT 100`),
    query<{ id: number; title: string; company: string; who: string | null }>(`SELECT v.id, v.title, v.company, u.email AS who FROM vendor_listings v LEFT JOIN "user" u ON u.id=v.user_id ORDER BY v.created_at DESC LIMIT 100`),
    query<{ id: number; content: string; who: string }>(`SELECT p.id, p.content, u.email AS who FROM posts p JOIN "user" u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 100`),
  ]);
  return (
    <div className="space-y-8">
      <section><h2 className="mb-1 font-bold">🛡️ Held by the Content Moderation AI</h2><p className="mb-3 text-sm text-ink-900/55">Only the author can see these until you approve them.</p><ReviewQueue /></section>
      <section><h2 className="mb-1 font-bold">Suspicious accounts</h2><p className="mb-3 text-sm text-ink-900/55">Blocked content, repeated flags, or messaging many people who don&apos;t follow them.</p><SuspiciousAccounts /></section>
      <section><h2 className="mb-3 font-bold">Job vacancies</h2><Rows rows={jobs} kind="job" render={(r: (typeof jobs)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.org_name} · {r.who ?? "—"}</p></>)} /></section>
      <section><h2 className="mb-3 font-bold">Vendor listings</h2><Rows rows={vendors} kind="vendor" render={(r: (typeof vendors)[number]) => (<><p className="font-semibold">{r.title}</p><p className="text-ink-900/60">{r.company} · {r.who ?? "—"}</p></>)} /></section>
      <section><h2 className="mb-3 font-bold">Network posts</h2><Rows rows={posts} kind="post" render={(r: (typeof posts)[number]) => (<><p className="line-clamp-2">{r.content}</p><p className="text-ink-900/60">{r.who}</p></>)} /></section>
    </div>
  );
}

import Link from "next/link";
import { Clock, Handshake, MessageSquare } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Avatar, Empty, Field, FilterBar, FormPanel, PageHeader, Tabs, fmtDateTime } from "@/components/ui";
import { LocalDateTimeInput } from "@/components/LocalDateTimeInput";
import { SubmitButton } from "@/components/SubmitButton";
import { PayButton } from "@/components/pay/PayButton";
import { ReportMenu } from "@/components/network/ReportMenu";
import { VerifiedBadge } from "@/components/network/VerifiedBadge";
import { Reviews, ratingFor, Stars } from "@/components/reviews/Reviews";
import { getSettings, rupees } from "@/lib/settings";
import { PROVIDER_ROLES_TRAINING, SERVICE_CATEGORIES } from "@/lib/modules";
import { bookService, publishService, toggleService, updateBooking } from "./actions";

export const metadata = { title: "Consultants & Services – HealthConnect" };

type Svc = { id: number; user_id: string; title: string; category: string; description: string; mode: string; duration_min: number; fee_paise: number; active: boolean; moderation: string;
  name: string; image: string | null; organization: string | null; verified: boolean };

const STATUS: Record<string, string> = { pending_payment: "Awaiting payment", requested: "Requested", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled" };

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; category?: string }> }) {
  const sp = await searchParams;
  const tab = ["browse", "bookings", "mine"].includes(sp.tab ?? "") ? sp.tab! : "browse";
  const u = await requireUser();
  const st = await getSettings();
  const canOffer = PROVIDER_ROLES_TRAINING.includes(u.role ?? "");
  if (!st.features.services) return <Empty title="Consultant services are switched off" hint="Please check back later." />;
  return (
    <>
      <PageHeader icon={Handshake} accent="bg-fuchsia-600" title="Consultants & Services"
        subtitle="Book healthcare consultants, accreditation experts, career counsellors and trainers — online or in person." />
      <Tabs base="/dashboard/services" current={tab} tabs={[{ id: "browse", label: "Find a consultant" }, { id: "bookings", label: "My bookings" }, ...(canOffer ? [{ id: "mine", label: "My services & requests" }] : [])]} />
      {tab === "browse" && <Browse userId={u.id} sp={sp} />}
      {tab === "bookings" && <MyBookings userId={u.id} />}
      {tab === "mine" && canOffer && (
        <>
          <FormPanel title="＋ Offer a service" action={publishService} submit="Publish service">
            <Field label="Title *" full><input name="title" required maxLength={140} className="input" placeholder="e.g. NABH accreditation readiness review" /></Field>
            <Field label="Category *"><select name="category" required className="input">{SERVICE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Mode *"><select name="mode" className="input">{["Online", "In-person", "Either"].map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Session length (minutes)"><input name="duration_min" type="number" min={10} max={480} defaultValue={30} className="input" /></Field>
            <Field label="Fee per session (₹, 0 = free)"><input name="fee" type="number" min={0} defaultValue={0} className="input" /></Field>
            <Field label="Description *" full><textarea name="description" required maxLength={2000} className="input min-h-24" placeholder="What you help with, your experience, what the client gets…" /></Field>
            {st.paid.booking_commission && <p className="text-xs text-ink-900/50 sm:col-span-2">Fees are collected online; HealthConnect keeps a {st.commission_percent.booking}% commission and settles the rest to you (see Earnings).</p>}
          </FormPanel>
          <Mine userId={u.id} />
        </>
      )}
    </>
  );
}

const SELECT = `SELECT s.*, u.name, u.image, u.organization, u.verified FROM services s JOIN "user" u ON u.id=s.user_id`;

async function Browse({ userId, sp }: { userId: string; sp: { q?: string; category?: string } }) {
  const params: unknown[] = [userId];
  const where = [`s.active`, `s.moderation='ok'`, `NOT u.suspended`, `s.user_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id=$1 UNION SELECT blocker_id FROM blocks WHERE blocked_id=$1)`];
  if (sp.q) { params.push(`%${sp.q}%`); where.push(`(s.title ILIKE $${params.length} OR s.description ILIKE $${params.length} OR u.name ILIKE $${params.length})`); }
  if (sp.category) { params.push(sp.category); where.push(`s.category = $${params.length}`); }
  const rows = await query<Svc>(`${SELECT} WHERE ${where.join(" AND ")} ORDER BY u.verified DESC, s.created_at DESC LIMIT 100`, params);
  const ratings = await Promise.all(rows.map((r) => ratingFor("service", r.id)));
  return (
    <>
      <FilterBar>
        <input type="hidden" name="tab" value="browse" />
        <input name="q" defaultValue={sp.q} placeholder="Search consultants and services" className="input min-w-52 flex-1" />
        <select name="category" defaultValue={sp.category ?? ""} className="input w-auto"><option value="">All categories</option>{SERVICE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      </FilterBar>
      {rows.length === 0 ? <Empty title="No services listed yet" hint="Consultants, doctors and training centres can offer services from “My services & requests”." /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((r, i) => (
            <article key={r.id} className="card flex flex-col p-5">
              <div className="flex items-center gap-3">
                <Link href={`/dashboard/people/${r.user_id}`}><Avatar name={r.name} image={r.image} size={44} /></Link>
                <div className="min-w-0 flex-1">
                  <Link href={`/dashboard/people/${r.user_id}`} className="flex items-center gap-1 font-semibold hover:underline">{r.name} {r.verified && <VerifiedBadge size={14} />}</Link>
                  <p className="truncate text-xs text-ink-900/55">{r.organization}{ratings[i]?.n ? <> · <Stars value={ratings[i]!.avg ?? 0} size={11} /> {ratings[i]!.avg} ({ratings[i]!.n})</> : null}</p>
                </div>
                {r.user_id !== userId && <ReportMenu type="service" id={r.id} back="/dashboard/services" />}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5"><span className="chip">{r.category}</span><span className="chip">{r.mode}</span><span className="chip"><Clock size={11} /> {r.duration_min} min</span></div>
              <h3 className="mt-2 font-bold">{r.title}</h3>
              <p className="mt-1 whitespace-pre-line text-sm text-ink-900/70">{r.description}</p>
              <div className="mt-auto pt-4">
                <p className="mb-2 font-semibold">{rupees(r.fee_paise)}{r.fee_paise ? " / session" : ""}</p>
                {r.user_id === userId ? <span className="chip">Your service</span> : (
                  <details>
                    <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">Book a session</summary>
                    <form action={bookService} className="mt-3 grid gap-2 sm:grid-cols-2">
                      <input type="hidden" name="service_id" value={r.id} />
                      <LocalDateTimeInput name="slot" required />
                      <input name="message" maxLength={1000} placeholder="What would you like help with?" className="input" />
                      <div className="sm:col-span-2"><SubmitButton className="btn-primary btn-sm">{r.fee_paise ? "Continue to payment" : "Send booking request"}</SubmitButton></div>
                    </form>
                  </details>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

async function MyBookings({ userId }: { userId: string }) {
  const rows = await query<{ id: number; slot: string; status: string; message: string | null; service_id: number; title: string; fee_paise: number; provider: string; name: string }>(
    `SELECT b.id, b.slot, b.status, b.message, s.id AS service_id, s.title, s.fee_paise, s.user_id AS provider, u.name
     FROM bookings b JOIN services s ON s.id=b.service_id JOIN "user" u ON u.id=s.user_id WHERE b.user_id=$1 ORDER BY b.slot DESC`, [userId]);
  if (!rows.length) return <Empty title="No bookings yet" hint="Find a consultant and book a session." />;
  return (
    <div className="space-y-3">
      {rows.map((b) => (
        <div key={b.id} className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-semibold">{b.title}</p><p className="text-sm text-ink-900/55">{b.name} · {fmtDateTime(b.slot)} · {rupees(b.fee_paise)}</p></div>
            <span className={`chip ${b.status === "confirmed" ? "bg-emerald-50 text-emerald-700" : b.status === "cancelled" ? "bg-rose-50 text-rose-700" : ""}`}>{STATUS[b.status] ?? b.status}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {b.status === "pending_payment" && <PayButton purpose="booking" refId={b.id} extras label={`Pay ${rupees(b.fee_paise)}`} done="/dashboard/services?tab=bookings" />}
            {["requested", "confirmed", "completed"].includes(b.status) && <Link href={`/dashboard/network?tab=messages&with=${b.provider}`} className="btn-ghost btn-sm"><MessageSquare size={13} /> Message</Link>}
            {["requested", "pending_payment"].includes(b.status) && (
              <form action={updateBooking}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="action" value="cancel" /><SubmitButton className="btn-ghost btn-sm">Cancel</SubmitButton></form>
            )}
          </div>
          {["confirmed", "completed"].includes(b.status) && <Reviews type="service" id={b.service_id} me={userId} canReview back="/dashboard/services?tab=bookings" />}
        </div>
      ))}
    </div>
  );
}

async function Mine({ userId }: { userId: string }) {
  const [svcs, reqs] = await Promise.all([
    query<Svc & { bookings: number }>(`SELECT x.*, (SELECT count(*) FROM bookings b WHERE b.service_id=x.id AND b.status <> 'pending_payment')::int AS bookings FROM (${SELECT} WHERE s.user_id=$1) x ORDER BY x.created_at DESC`, [userId]),
    query<{ id: number; slot: string; status: string; message: string | null; title: string; client: string; client_id: string; email: string; paid: boolean }>(
      `SELECT b.id, b.slot, b.status, b.message, s.title, u.name AS client, u.id AS client_id, u.email, (b.payment_id IS NOT NULL) AS paid
       FROM bookings b JOIN services s ON s.id=b.service_id JOIN "user" u ON u.id=b.user_id
       WHERE s.user_id=$1 AND b.status <> 'pending_payment' ORDER BY (b.status IN ('requested','confirmed')) DESC, b.slot`, [userId]),
  ]);
  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-3 font-bold">Booking requests</h2>
        {reqs.length === 0 ? <Empty title="No bookings yet" hint="Requests for your services appear here." /> : (
          <div className="card divide-y divide-ink-900/5">
            {reqs.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{b.title} · {fmtDateTime(b.slot)}</p>
                  <p className="text-ink-900/60">{b.client} · {b.email}{b.paid ? " · paid" : ""}</p>
                  {b.message && <p className="mt-1 text-ink-900/75">“{b.message}”</p>}
                </div>
                <span className="chip">{STATUS[b.status]}</span>
                <Link href={`/dashboard/network?tab=messages&with=${b.client_id}`} className="btn-ghost btn-sm"><MessageSquare size={13} /> Message</Link>
                {b.status === "requested" && <form action={updateBooking}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="action" value="confirm" /><SubmitButton className="btn-primary btn-sm">Confirm</SubmitButton></form>}
                {b.status === "confirmed" && <form action={updateBooking}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="action" value="complete" /><SubmitButton className="btn-primary btn-sm">Mark completed</SubmitButton></form>}
                {["requested", "confirmed"].includes(b.status) && <form action={updateBooking}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="action" value="cancel" /><SubmitButton className="btn-ghost btn-sm">{b.paid ? "Cancel & refund" : "Decline"}</SubmitButton></form>}
              </div>
            ))}
          </div>
        )}
      </section>
      <section>
        <h2 className="mb-3 font-bold">My services</h2>
        {svcs.length === 0 ? <Empty title="No services yet" hint="Publish one with “Offer a service”." /> : (
          <div className="card divide-y divide-ink-900/5">
            {svcs.map((x) => (
              <div key={x.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <div className="min-w-0 flex-1"><p className="font-semibold">{x.title}</p><p className="text-ink-900/60">{x.category} · {rupees(x.fee_paise)} · {x.bookings} booking{x.bookings === 1 ? "" : "s"}{x.moderation !== "ok" ? " · under review" : ""}</p></div>
                <form action={toggleService}><input type="hidden" name="id" value={x.id} /><SubmitButton className="btn-ghost btn-sm">{x.active ? "Pause" : "Resume"}</SubmitButton></form>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

import { CalendarDays, Download, MapPin, Users } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, Field, FilterBar, FormPanel, PageHeader, Tabs, fmtDateTime, fmtDay, fmtMon } from "@/components/ui";
import { LocalDateTimeInput } from "@/components/LocalDateTimeInput";
import { SubmitButton } from "@/components/SubmitButton";
import { PayButton } from "@/components/pay/PayButton";
import { ReportMenu } from "@/components/network/ReportMenu";
import { Reviews } from "@/components/reviews/Reviews";
import { getSettings, rupees } from "@/lib/settings";
import { cancelRegistration, hostEvent, toggleAttendance, toggleEnrollment } from "../actions";

export const metadata = { title: "Conferences & Events – HealthConnect" };

const KINDS = ["Conference", "Exhibition", "Seminar", "Workshop", "CME Webinar", "Hands-on Course", "Symposium"];
type Ev = { id: number; user_id: string | null; title: string; kind: string; starts_at: string; location: string; organizer: string; description: string; link: string | null;
  fee_paise: number; capacity: number | null; going: boolean; attendees: number; moderation: string };

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ kind?: string; tab?: string }> }) {
  const sp = await searchParams;
  const tab = ["browse", "mine", "registered"].includes(sp.tab ?? "") ? sp.tab! : "browse";
  const u = await requireUser();
  const st = await getSettings();
  return (
    <>
      <PageHeader icon={CalendarDays} accent="bg-blue-600" title="Medical Conferences & Events"
        subtitle="Conferences, exhibitions, seminars, workshops and CME webinars — free or ticketed." />
      <Tabs base="/dashboard/events" current={tab} tabs={[{ id: "browse", label: "Upcoming" }, { id: "registered", label: "My registrations" }, { id: "mine", label: "Events I host" }]} />
      {tab === "mine" && (
        <FormPanel title="＋ Host an event" action={hostEvent} submit="Publish event">
          <Field label="Title *"><input name="title" required className="input" /></Field>
          <Field label="Type *"><select name="kind" required className="input">{KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
          <Field label="Date & time *"><LocalDateTimeInput name="starts_at" required /></Field>
          <Field label="Location *"><input name="location" required className="input" placeholder="City or “Online”" /></Field>
          <Field label="Organiser *"><input name="organizer" required defaultValue={u.organization ?? u.name} className="input" /></Field>
          <Field label="Ticket price (₹, 0 = free)"><input name="fee" type="number" min={0} step="1" defaultValue={0} className="input" disabled={!st.features.paid_events} /></Field>
          <Field label="Capacity (blank = unlimited)"><input name="capacity" type="number" min={1} className="input" /></Field>
          <Field label="Event website"><input name="link" type="url" className="input" placeholder="https://" /></Field>
          <Field label="Description *" full><textarea name="description" required className="input min-h-24" /></Field>
          {st.paid.event_commission && <p className="text-xs text-ink-900/50 sm:col-span-2">Ticket sales are collected online; HealthConnect keeps a {st.commission_percent.event}% commission and settles the rest to you. See Earnings.</p>}
        </FormPanel>
      )}
      {tab === "browse" && <Browse userId={u.id} kind={sp.kind} />}
      {tab === "registered" && <Registered userId={u.id} />}
      {tab === "mine" && <Hosting userId={u.id} />}
    </>
  );
}

function EventCard({ e, me, children }: { e: Ev; me: string; children?: React.ReactNode }) {
  const d = new Date(e.starts_at);
  const full = e.capacity !== null && e.attendees >= e.capacity;
  const past = d < new Date();
  return (
    <article className="card p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-ink-900 text-center text-white">
          <div><p className="h-display text-2xl font-semibold leading-none">{fmtDay(d)}</p><p className="mt-1 text-xs uppercase tracking-wider text-gold-400">{fmtMon(d)}</p></div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-1.5">
            <span className="chip">{e.kind}</span><span className="chip"><MapPin size={12} />{e.location}</span>
            <span className="chip">{e.attendees}{e.capacity ? ` / ${e.capacity}` : ""} going</span>
            <span className={`chip ${e.fee_paise ? "bg-emerald-50 text-emerald-700" : ""}`}>{e.fee_paise ? rupees(e.fee_paise) : "Free"}</span>
            {e.moderation !== "ok" && <span className="chip bg-amber-50 text-amber-800">Under review</span>}
          </div>
          <h3 className="mt-2 font-bold">{e.title}</h3>
          <p className="text-sm text-ink-900/55">{e.organizer} · {fmtDateTime(e.starts_at)}</p>
          <p className="mt-1 whitespace-pre-line text-sm text-ink-900/70">{e.description}</p>
          {e.link && <a href={e.link} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-block text-sm font-semibold text-ink-700 hover:underline">Event website →</a>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {e.user_id === me ? <span className="chip">You host this</span>
            : e.going ? (
              <form action={toggleEnrollment}><input type="hidden" name="item_type" value="event" /><input type="hidden" name="item_id" value={e.id} /><SubmitButton className="btn-ghost">✓ Registered</SubmitButton></form>
            ) : past ? <span className="chip">Ended</span> : full ? <span className="chip">Full</span>
            : e.fee_paise ? <PayButton purpose="event" refId={e.id} extras label={`Buy ticket · ${rupees(e.fee_paise)}`} className="btn-primary" done="/dashboard/events?tab=registered" />
            : <form action={toggleEnrollment}><input type="hidden" name="item_type" value="event" /><input type="hidden" name="item_id" value={e.id} /><SubmitButton className="btn-primary">Register free</SubmitButton></form>}
          {e.user_id !== me && <ReportMenu type="event" id={e.id} back="/dashboard/events" />}
        </div>
      </div>
      {children}
    </article>
  );
}

const SELECT = `SELECT e.*, EXISTS (SELECT 1 FROM enrollments r WHERE r.user_id=$1 AND r.item_type='event' AND r.item_id=e.id AND r.status='confirmed') AS going,
  (SELECT count(*) FROM enrollments r WHERE r.item_type='event' AND r.item_id=e.id AND r.status='confirmed')::int AS attendees FROM events e`;

async function Browse({ userId, kind }: { userId: string; kind?: string }) {
  const params: unknown[] = [userId];
  let extra = "";
  if (kind) { params.push(kind); extra = ` AND e.kind = $2`; }
  const events = await query<Ev>(`${SELECT} WHERE e.starts_at >= now() - interval '1 day' AND (e.moderation='ok' OR e.user_id=$1)${extra} ORDER BY e.starts_at`, params);
  return (
    <>
      <FilterBar>
        <input type="hidden" name="tab" value="browse" />
        <select name="kind" defaultValue={kind ?? ""} className="input w-auto"><option value="">All events</option>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
      </FilterBar>
      {events.length === 0 ? <Empty title="No upcoming events" hint="Host one from “Events I host”, or check back soon." /> : (
        <div className="space-y-4">{events.map((e) => <EventCard key={e.id} e={e} me={userId} />)}</div>
      )}
    </>
  );
}

async function Registered({ userId }: { userId: string }) {
  const events = await query<Ev>(`${SELECT} WHERE EXISTS (SELECT 1 FROM enrollments r WHERE r.user_id=$1 AND r.item_type='event' AND r.item_id=e.id AND r.status='confirmed') ORDER BY e.starts_at DESC`, [userId]);
  if (!events.length) return <Empty title="You haven't registered for any events" hint="Browse upcoming conferences, workshops and webinars." />;
  return (
    <div className="space-y-4">
      {events.map((e) => (
        <EventCard key={e.id} e={e} me={userId}>
          <Reviews type="event" id={e.id} me={userId} canReview={new Date(e.starts_at) < new Date()} back="/dashboard/events?tab=registered" />
        </EventCard>
      ))}
    </div>
  );
}

async function Hosting({ userId }: { userId: string }) {
  const events = await query<Ev & { revenue: number }>(`SELECT x.*, (SELECT COALESCE(sum(p.amount_paise - p.gst_paise - p.refunded_paise),0) FROM payments p WHERE p.purpose='event' AND p.ref_id=x.id::text AND p.status IN ('paid','partially_refunded'))::int AS revenue
    FROM (${SELECT} WHERE e.user_id=$1) x ORDER BY x.starts_at DESC`, [userId]);
  if (!events.length) return <Empty title="You haven't hosted any events" hint="Use “Host an event” above — free or ticketed." />;
  const people = await query<{ id: number; item_id: number; name: string; email: string; organization: string | null; status: string; attended: boolean; paid: number | null }>(
    `SELECT r.id, r.item_id, u.name, u.email, u.organization, r.status, r.attended, p.amount_paise AS paid FROM enrollments r JOIN "user" u ON u.id=r.user_id
     LEFT JOIN payments p ON p.id=r.payment_id WHERE r.item_type='event' AND r.item_id = ANY($1::int[]) ORDER BY r.created_at`, [events.map((e) => e.id)]);
  return (
    <div className="space-y-4">
      {events.map((e) => {
        const list = people.filter((p) => p.item_id === e.id);
        return (
          <EventCard key={e.id} e={e} me={userId}>
            <details className="mt-4 rounded-xl bg-paper p-4">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 text-sm font-semibold">
                <Users size={15} /> Participants ({list.filter((p) => p.status === "confirmed").length})
                {e.fee_paise > 0 && <span className="font-normal text-ink-900/60">Ticket sales (before commission): {rupees(e.revenue)}</span>}
                <a href={`/api/export/participants?type=event&id=${e.id}`} className="ml-auto inline-flex items-center gap-1 text-ink-700 hover:underline"><Download size={13} /> CSV</a>
              </summary>
              {list.length === 0 ? <p className="mt-3 text-sm text-ink-900/55">No registrations yet.</p> : (
                <ul className="mt-3 divide-y divide-ink-900/10 text-sm">
                  {list.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 py-2">
                      <span className="min-w-0 flex-1"><b>{p.name}</b> · {p.email}{p.organization ? ` · ${p.organization}` : ""}{p.paid ? ` · paid ${rupees(p.paid)}` : ""}</span>
                      {p.status !== "confirmed" ? <span className="chip capitalize">{p.status}</span> : (
                        <>
                          <form action={toggleAttendance}><input type="hidden" name="id" value={p.id} /><SubmitButton className={p.attended ? "btn-primary btn-sm" : "btn-ghost btn-sm"}>{p.attended ? "✓ Attended" : "Mark attended"}</SubmitButton></form>
                          <form action={cancelRegistration}><input type="hidden" name="id" value={p.id} /><SubmitButton className="btn-ghost btn-sm">{p.paid ? "Cancel & refund" : "Cancel"}</SubmitButton></form>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </EventCard>
        );
      })}
    </div>
  );
}

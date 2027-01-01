import { Award, BadgeCheck, Download, Trash2, Users } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, Field, FilterBar, FormPanel, PageHeader, Tabs, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { PayButton } from "@/components/pay/PayButton";
import { ReportMenu } from "@/components/network/ReportMenu";
import { Reviews } from "@/components/reviews/Reviews";
import { getSettings, rupees } from "@/lib/settings";
import { PROVIDER_ROLES_TRAINING } from "@/lib/modules";
import { cancelRegistration, deleteCourse, publishCourse, toggleAttendance, toggleEnrollment } from "../actions";

export const metadata = { title: "Courses & CME – HealthConnect" };

const AUDIENCES = ["Doctors", "Nurses", "Allied health", "Administrators", "Students", "Everyone"];
type Course = { id: number; user_id: string | null; title: string; provider: string; audience: string; format: string; duration: string; certification: boolean;
  description: string; link: string | null; cme_credits: string | null; fee_paise: number; seats: number | null; starts_on: string | null; moderation: string;
  enrolled: boolean; taken: number };

export default async function TrainingPage({ searchParams }: { searchParams: Promise<{ audience?: string; q?: string; tab?: string; fee?: string }> }) {
  const sp = await searchParams;
  const tab = ["browse", "registered", "mine"].includes(sp.tab ?? "") ? sp.tab! : "browse";
  const u = await requireUser();
  const st = await getSettings();
  const canPublish = PROVIDER_ROLES_TRAINING.includes(u.role ?? "");
  return (
    <>
      <PageHeader icon={Award} accent="bg-orange-500" title="Courses & CME"
        subtitle="Continuing medical education, certification programmes and skills courses from training centres, hospitals and experts." />
      <Tabs base="/dashboard/training" current={tab} tabs={[{ id: "browse", label: "Browse" }, { id: "registered", label: "My registrations" }, ...(canPublish ? [{ id: "mine", label: "Courses I offer" }] : [])]} />
      {tab === "mine" && canPublish && (
        <FormPanel title="＋ Publish a course or certification programme" action={publishCourse} submit="Publish course">
          <Field label="Title *" full><input name="title" required className="input" placeholder="e.g. Basic Life Support (BLS) certification" /></Field>
          <Field label="Provider *"><input name="provider" required defaultValue={u.organization ?? u.name} className="input" /></Field>
          <Field label="For *"><select name="audience" required className="input">{AUDIENCES.map((a) => <option key={a}>{a}</option>)}</select></Field>
          <Field label="Format *"><select name="format" required className="input">{["Online", "In-person", "Hybrid"].map((a) => <option key={a}>{a}</option>)}</select></Field>
          <Field label="Duration *"><input name="duration" required className="input" placeholder="e.g. 2 days / 6 weeks" /></Field>
          <Field label="Starts on"><input name="starts_on" type="date" className="input" /></Field>
          <Field label="Fee (₹, 0 = free)"><input name="fee" type="number" min={0} defaultValue={0} className="input" disabled={!st.features.paid_courses} /></Field>
          <Field label="Seats (blank = unlimited)"><input name="seats" type="number" min={1} className="input" /></Field>
          <Field label="CME credits"><input name="cme_credits" type="number" step="0.5" min={0} className="input" /></Field>
          <Field label="Course website"><input name="link" type="url" className="input" placeholder="https://" /></Field>
          <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="certification" defaultChecked className="h-4 w-4 accent-ink-900" /> Certificate on completion</label>
          <Field label="Description *" full><textarea name="description" required className="input min-h-24" placeholder="What participants learn, faculty, schedule, accreditation…" /></Field>
          {st.paid.course_commission && <p className="text-xs text-ink-900/50 sm:col-span-2">Fees are collected online; HealthConnect keeps a {st.commission_percent.course}% commission and settles the rest to you (see Earnings).</p>}
        </FormPanel>
      )}
      {tab === "browse" && <Browse userId={u.id} sp={sp} />}
      {tab === "registered" && <Registered userId={u.id} />}
      {tab === "mine" && canPublish && <Mine userId={u.id} />}
    </>
  );
}

function CourseCard({ t, me, children }: { t: Course; me: string; children?: React.ReactNode }) {
  const full = t.seats !== null && t.taken >= t.seats;
  return (
    <article className="card flex flex-col p-5">
      <div className="flex flex-wrap gap-1.5">
        <span className="chip">For {t.audience}</span><span className="chip">{t.format}</span><span className="chip">{t.duration}</span>
        {t.cme_credits && <span className="chip bg-teal-50 text-teal-800">{Number(t.cme_credits)} CME credits</span>}
        {t.certification && <span className="chip bg-emerald-50 text-emerald-700"><BadgeCheck size={12} /> Certificate</span>}
        {t.starts_on && <span className="chip">Starts {fmtDate(t.starts_on)}</span>}
        {t.moderation !== "ok" && <span className="chip bg-amber-50 text-amber-800">Under review</span>}
      </div>
      <h3 className="mt-3 font-bold">{t.title}</h3>
      <p className="text-sm text-ink-900/55">{t.provider}{t.seats ? ` · ${Math.max(0, t.seats - t.taken)} of ${t.seats} seats left` : ""}</p>
      <p className="mt-2 whitespace-pre-line text-sm text-ink-900/70">{t.description}</p>
      {t.link && <a href={t.link} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-block text-sm font-semibold text-ink-700 hover:underline">Course website →</a>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
        <p className="font-semibold">{rupees(t.fee_paise)}</p>
        <span className="flex items-center gap-3">
          {t.user_id !== me && <ReportMenu type="course" id={t.id} back="/dashboard/training" />}
          {t.user_id === me ? <span className="chip">Your course</span>
            : t.enrolled ? <form action={toggleEnrollment}><input type="hidden" name="item_type" value="training" /><input type="hidden" name="item_id" value={t.id} /><SubmitButton className="btn-ghost btn-sm">✓ Registered</SubmitButton></form>
            : full ? <span className="chip">Full</span>
            : t.fee_paise ? <PayButton purpose="course" refId={t.id} extras label={`Register · ${rupees(t.fee_paise)}`} done="/dashboard/training?tab=registered" />
            : <form action={toggleEnrollment}><input type="hidden" name="item_type" value="training" /><input type="hidden" name="item_id" value={t.id} /><SubmitButton className="btn-primary btn-sm">Register free</SubmitButton></form>}
        </span>
      </div>
      {children}
    </article>
  );
}

const SELECT = `SELECT t.*, EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id=$1 AND e.item_type='training' AND e.item_id=t.id AND e.status='confirmed') AS enrolled,
  (SELECT count(*) FROM enrollments e WHERE e.item_type='training' AND e.item_id=t.id AND e.status='confirmed')::int AS taken FROM trainings t`;

async function Browse({ userId, sp }: { userId: string; sp: { audience?: string; q?: string; fee?: string } }) {
  const params: unknown[] = [userId];
  const where: string[] = ["(t.moderation='ok' OR t.user_id=$1)"];
  if (sp.audience) { params.push(sp.audience); where.push(`t.audience = $${params.length}`); }
  if (sp.q) { params.push(`%${sp.q}%`); where.push(`(t.title ILIKE $${params.length} OR t.description ILIKE $${params.length} OR t.provider ILIKE $${params.length})`); }
  if (sp.fee === "free") where.push(`t.fee_paise = 0`);
  if (sp.fee === "cme") where.push(`t.cme_credits > 0`);
  const rows = await query<Course>(`${SELECT} WHERE ${where.join(" AND ")} ORDER BY t.id DESC`, params);
  return (
    <>
      <FilterBar>
        <input type="hidden" name="tab" value="browse" />
        <input name="q" defaultValue={sp.q} placeholder="Search courses" className="input min-w-52 flex-1" />
        <select name="audience" defaultValue={sp.audience ?? ""} className="input w-auto"><option value="">Everyone</option>{AUDIENCES.map((a) => <option key={a}>{a}</option>)}</select>
        <select name="fee" defaultValue={sp.fee ?? ""} className="input w-auto"><option value="">All courses</option><option value="free">Free only</option><option value="cme">With CME credits</option></select>
      </FilterBar>
      {rows.length === 0 ? <Empty title={sp.q || sp.audience || sp.fee ? "No courses match" : "No courses listed yet"} hint="New CME programmes and courses appear here as soon as they are published." /> : (
        <div className="grid gap-4 md:grid-cols-2">{rows.map((t) => <CourseCard key={t.id} t={t} me={userId} />)}</div>
      )}
    </>
  );
}

async function Registered({ userId }: { userId: string }) {
  const rows = await query<Course>(`${SELECT} WHERE EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id=$1 AND e.item_type='training' AND e.item_id=t.id AND e.status='confirmed') ORDER BY t.id DESC`, [userId]);
  if (!rows.length) return <Empty title="No registrations yet" hint="Browse courses and CME programmes." />;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {rows.map((t) => <CourseCard key={t.id} t={t} me={userId}><Reviews type="course" id={t.id} me={userId} canReview back="/dashboard/training?tab=registered" /></CourseCard>)}
    </div>
  );
}

async function Mine({ userId }: { userId: string }) {
  const rows = await query<Course>(`${SELECT} WHERE t.user_id=$1 ORDER BY t.id DESC`, [userId]);
  if (!rows.length) return <Empty title="You haven't published a course" hint="Use the form above to publish your first course or certification programme." />;
  const people = await query<{ id: number; item_id: number; name: string; email: string; status: string; attended: boolean; paid: number | null }>(
    `SELECT e.id, e.item_id, u.name, u.email, e.status, e.attended, p.amount_paise AS paid FROM enrollments e JOIN "user" u ON u.id=e.user_id LEFT JOIN payments p ON p.id=e.payment_id
     WHERE e.item_type='training' AND e.item_id = ANY($1::int[]) ORDER BY e.created_at`, [rows.map((r) => r.id)]);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {rows.map((t) => {
        const list = people.filter((p) => p.item_id === t.id);
        return (
          <CourseCard key={t.id} t={t} me={userId}>
            <details className="mt-4 rounded-xl bg-paper p-4 text-sm">
              <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold"><Users size={15} /> Participants ({t.taken})
                <a href={`/api/export/participants?type=training&id=${t.id}`} className="ml-auto inline-flex items-center gap-1 text-ink-700 hover:underline"><Download size={13} /> CSV</a>
              </summary>
              {list.length === 0 ? <p className="mt-2 text-ink-900/55">No registrations yet.</p> : (
                <ul className="mt-2 divide-y divide-ink-900/10">
                  {list.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
                      <span className="min-w-0 flex-1"><b>{p.name}</b> · {p.email}{p.paid ? ` · ${rupees(p.paid)}` : ""}</span>
                      {p.status !== "confirmed" ? <span className="chip capitalize">{p.status}</span> : (
                        <>
                          <form action={toggleAttendance}><input type="hidden" name="id" value={p.id} /><SubmitButton className={p.attended ? "btn-primary btn-sm" : "btn-ghost btn-sm"}>{p.attended ? "✓ Completed" : "Mark completed"}</SubmitButton></form>
                          <form action={cancelRegistration}><input type="hidden" name="id" value={p.id} /><SubmitButton className="btn-ghost btn-sm">{p.paid ? "Cancel & refund" : "Cancel"}</SubmitButton></form>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </details>
            <form action={deleteCourse} className="mt-3"><input type="hidden" name="id" value={t.id} /><SubmitButton className="btn-ghost btn-sm"><Trash2 size={12} /> Delete course</SubmitButton></form>
          </CourseCard>
        );
      })}
    </div>
  );
}

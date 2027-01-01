import { Briefcase, Flame, Home, MapPin, Plane, Star } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, FilterBar, PageHeader, Tabs, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import Link from "next/link";
import { applyJob, setApplicationStatus, toggleJobStatus } from "../actions";
import { PayButton } from "@/components/pay/PayButton";
import { getSettings, rupees } from "@/lib/settings";
import { ReportMenu } from "@/components/network/ReportMenu";
import { SPECIALTIES } from "@/lib/modules";
import { candidatesForJob } from "@/lib/matching";
import { Avatar } from "@/components/ui";
import { WorldwideJobs } from "./WorldwideJobs";
import { GLOBAL_COUNTRIES } from "@/lib/global-jobs";

export const metadata = { title: "Global Job Portal – HealthConnect" };

const CATS = [
  ["doctor", "Doctor / Specialist"], ["nurse", "Nursing"], ["allied", "Allied Health"], ["administrative", "Hospital Administration"],
] as const;

type F = { q?: string; category?: string; country?: string; acc?: string; specialty?: string; type?: string; visa?: string; exp?: string; minsal?: string; qual?: string };
type SP = Promise<F & { tab?: string }>;

export default async function JobsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = ["browse", "worldwide", "applied", "posted"].includes(sp.tab ?? "") ? sp.tab! : "browse";
  const u = await requireUser();
  return (
    <>
      <PageHeader icon={Briefcase} accent="bg-indigo-500" title="Global Job Portal"
        subtitle="Doctor, nursing, allied health and hospital administration vacancies worldwide." />
      <Tabs base="/dashboard/jobs" current={tab} tabs={[{ id: "browse", label: "On this network" }, { id: "worldwide", label: "Worldwide (live)" }, { id: "applied", label: "My applications" }, { id: "posted", label: "Manage job posts" }]} />
      {tab === "browse" && <Browse userId={u.id} sp={sp} />}
      {tab === "worldwide" && <WorldwideJobs countries={GLOBAL_COUNTRIES} defaultCountry={u.country ?? ""} />}
      {tab === "applied" && <Applied userId={u.id} />}
      {tab === "posted" && <Posted userId={u.id} />}
    </>
  );
}

async function Browse({ userId, sp }: { userId: string; sp: F }) {
  const params: unknown[] = [userId];
  const where: string[] = ["(j.moderation='ok' OR j.posted_by=$1)", "(j.status='open' OR j.posted_by=$1)"];
  if (sp.q) { params.push(`%${sp.q}%`); const p = `$${params.length}`; where.push(`(j.title ILIKE ${p} OR j.subject ILIKE ${p} OR j.org_name ILIKE ${p} OR j.description ILIKE ${p} OR j.city ILIKE ${p})`); }
  if (sp.category) { params.push(sp.category); where.push(`j.category = $${params.length}`); }
  if (sp.country) { params.push(`%${sp.country}%`); where.push(`j.country ILIKE $${params.length}`); }
  if (sp.acc === "1") where.push(`j.accommodation`);
  if (sp.visa === "1") where.push(`j.visa_sponsorship`);
  if (sp.specialty) { params.push(sp.specialty); where.push(`j.specialty = $${params.length}`); }
  if (sp.type) { params.push(sp.type); where.push(`j.employment_type = $${params.length}`); }
  if (sp.qual) { params.push(`%${sp.qual}%`); where.push(`(j.qualification ILIKE $${params.length} OR j.description ILIKE $${params.length})`); }
  if (sp.exp !== undefined && sp.exp !== "" && Number.isFinite(Number(sp.exp))) { params.push(Number(sp.exp)); where.push(`j.experience_min <= $${params.length}`); }
  if (Number(sp.minsal) > 0) { params.push(Number(sp.minsal)); where.push(`COALESCE(j.salary_max, j.salary_min) >= $${params.length}`); }
  const jobs = await query<{
    id: number; title: string; category: string; subject: string | null; org_name: string; country: string; city: string | null;
    specialty: string | null; salary: string | null; accommodation: boolean; experience_min: number; description: string; created_at: string; applied: boolean; mine: boolean;
    qualification: string | null; employment_type: string | null; visa_sponsorship: boolean; licensing: string | null; featured: boolean; urgent: boolean; status: string;
  }>(
    `SELECT j.*, EXISTS (SELECT 1 FROM job_applications a WHERE a.job_id=j.id AND a.user_id=$1) AS applied, (j.posted_by=$1) AS mine,
            COALESCE(j.featured_until > now(), false) AS featured, COALESCE(j.urgent_until > now(), false) AS urgent
     FROM jobs j ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY featured DESC, urgent DESC, j.created_at DESC LIMIT 100`,
    params,
  );

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-900/60">Vacancies posted by hospitals and clinics on this network.</p>
        <div className="flex gap-2">
          <Link href="/dashboard/jobs/matches" className="btn-ghost">✨ Jobs that match you</Link>
          <Link href="/dashboard/jobs/post" className="btn-primary">＋ Post a job</Link>
        </div>
      </div>

      <FilterBar>
        <input name="q" defaultValue={sp.q} placeholder="Role, specialty, hospital or city" className="input min-w-52 flex-1" />
        <select name="category" defaultValue={sp.category ?? ""} className="input w-auto">
          <option value="">All categories</option>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <input name="country" defaultValue={sp.country} placeholder="Country" className="input w-40" />
        <select name="specialty" defaultValue={sp.specialty ?? ""} className="input w-auto"><option value="">Any specialty</option>{SPECIALTIES.map((x) => <option key={x}>{x}</option>)}</select>
        <select name="type" defaultValue={sp.type ?? ""} className="input w-auto"><option value="">Any type</option>{["Full-time", "Part-time", "Contract", "Locum", "Internship", "Fellowship"].map((x) => <option key={x}>{x}</option>)}</select>
        <input name="qual" defaultValue={sp.qual} placeholder="Qualification" className="input w-36" />
        <input name="exp" type="number" min={0} defaultValue={sp.exp} placeholder="My experience (yrs)" className="input w-40" />
        <input name="minsal" type="number" min={0} defaultValue={sp.minsal} placeholder="Min monthly salary" className="input w-44" />
        <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" name="acc" value="1" defaultChecked={sp.acc === "1"} className="h-4 w-4 accent-ink-900" /> With housing</label>
        <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" name="visa" value="1" defaultChecked={sp.visa === "1"} className="h-4 w-4 accent-ink-900" /> Visa sponsorship</label>
      </FilterBar>

      <p className="mb-3 text-sm text-ink-900/55">{jobs.length} vacanc{jobs.length === 1 ? "y" : "ies"}</p>
      {jobs.length === 0 ? <Empty title={sp.q || sp.category || sp.country || sp.acc || sp.specialty || sp.type || sp.visa ? "No vacancies match" : "No vacancies posted yet"} hint="Hospitals and clinics can post a vacancy with “Post a job” above." /> : (
        <div className="space-y-4">
          {jobs.map((j) => (
            <article key={j.id} id={`job-${j.id}`} className={`card p-5 ${j.featured ? "ring-2 ring-gold-400" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="mb-1 flex gap-1.5">
                    {j.featured && <span className="chip bg-gold-300/60 text-gold-600"><Star size={11} /> Featured</span>}
                    {j.urgent && <span className="chip bg-rose-50 text-rose-700"><Flame size={11} /> Urgent hiring</span>}
                    {j.status !== "open" && <span className="chip">Closed</span>}
                  </p>
                  <h3 className="text-lg font-bold">{j.title}</h3>
                  <p className="text-sm text-ink-900/65">{j.org_name}</p>
                </div>
                {j.salary && <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">{j.salary}</span>}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="chip"><MapPin size={12} /> {[j.city, j.country].filter(Boolean).join(", ")}</span>
                <span className="chip capitalize">{j.category.replace("-", " ")}</span>
                {j.specialty && <span className="chip">{j.specialty}</span>}
                {j.experience_min > 0 && <span className="chip">{j.experience_min}+ yrs</span>}
                {j.employment_type && <span className="chip">{j.employment_type}</span>}
                {j.qualification && <span className="chip">{j.qualification}</span>}
                {j.accommodation && <span className="chip bg-gold-300/50"><Home size={12} /> Housing</span>}
                {j.visa_sponsorship && <span className="chip bg-sky-50 text-sky-800"><Plane size={12} /> Visa sponsorship</span>}
                {j.licensing && <span className="chip">Licence: {j.licensing}</span>}
                <span className="chip">Posted {fmtDate(j.created_at)}</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-900/70">{j.description}</p>
              <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
                <div>{j.mine ? <span className="chip">Your posting</span> : j.applied ? (
                  <span className="chip bg-emerald-50 text-emerald-700">✓ Applied</span>
                ) : (
                  <details className="group">
                    <summary className="btn-primary btn-sm w-fit cursor-pointer list-none">Apply now</summary>
                    <form action={applyJob} className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input type="hidden" name="id" value={j.id} />
                      <input name="cover_note" maxLength={2000} placeholder="Short cover note (optional)" className="input flex-1" />
                      <SubmitButton>Submit application</SubmitButton>
                    </form>
                  </details>
                )}</div>
                {!j.mine && <ReportMenu type="job" id={j.id} back="/dashboard/jobs" />}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

async function Applied({ userId }: { userId: string }) {
  const rows = await query<{ id: number; status: string; created_at: string; title: string; org_name: string; country: string; city: string | null }>(
    `SELECT a.id, a.status, a.created_at, j.title, j.org_name, j.country, j.city
     FROM job_applications a JOIN jobs j ON j.id=a.job_id WHERE a.user_id=$1 ORDER BY a.created_at DESC`, [userId]);
  if (!rows.length) return <Empty title="No applications yet" hint="Browse vacancies and apply in one click." />;
  return (
    <div className="card divide-y divide-ink-900/5">
      {rows.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-semibold">{r.title}</p>
            <p className="text-sm text-ink-900/55">{r.org_name} · {[r.city, r.country].filter(Boolean).join(", ")} · Applied {fmtDate(r.created_at)}</p>
          </div>
          <StatusChip status={r.status} />
        </div>
      ))}
    </div>
  );
}

async function Posted({ userId }: { userId: string }) {
  const jobs = await query<Parameters<typeof candidatesForJob>[0] & { moderation: string; mod_reason: string | null }>(
    `SELECT * FROM jobs WHERE posted_by=$1 ORDER BY created_at DESC`, [userId]);
  if (!jobs.length) {
    return <Empty title="You haven't posted any vacancies" hint="Post a job and the AI will suggest matching candidates here." />;
  }
  const apps = await query<{
    job_id: number; app_id: number; status: string; cover_note: string | null; user_id: string;
    name: string; email: string; designation: string | null; organization: string | null; exp: number | null;
  }>(
    `SELECT a.job_id, a.id AS app_id, a.status, a.cover_note, a.user_id, u.name, u.email, u.designation, u.organization, u."experienceYears" AS exp
     FROM job_applications a JOIN jobs j ON j.id=a.job_id JOIN "user" u ON u.id=a.user_id
     WHERE j.posted_by=$1 ORDER BY a.created_at`, [userId]);
  const candidates = await Promise.all(jobs.map((j) => candidatesForJob(j, 6)));
  const st = await getSettings();
  const promo = await query<{ id: number; featured_until: string | null; urgent_until: string | null; status: string }>(`SELECT id, featured_until, urgent_until, status FROM jobs WHERE posted_by=$1`, [userId]);
  return (
    <div className="space-y-4">
      {jobs.map((job, i) => {
        const list = apps.filter((a) => a.job_id === job.id);
        const applied = new Set(list.map((a) => a.user_id));
        const suggested = candidates[i].filter((c) => !applied.has(c.id));
        return (
          <div key={job.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-bold">{job.title}</h3>
                <p className="text-sm text-ink-900/55">{job.org_name} · {[job.city, job.country].filter(Boolean).join(", ")} · {list.length} applicant{list.length === 1 ? "" : "s"}</p>
              </div>
              {job.moderation !== "ok" && <span className="chip bg-amber-50 text-amber-800">Under review{job.mod_reason ? `: ${job.mod_reason}` : ""}</span>}
            </div>
            {(() => {
              const pr = promo.find((x) => x.id === job.id);
              const feat = pr?.featured_until && new Date(pr.featured_until) > new Date();
              const urg = pr?.urgent_until && new Date(pr.urgent_until) > new Date();
              return (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-paper px-4 py-3 text-sm">
                  {feat ? <span className="chip bg-gold-300/60 text-gold-600"><Star size={11} /> Featured till {fmtDate(pr!.featured_until)}</span>
                    : <PayButton purpose="featured_job" refId={job.id} extras label={`★ Feature it · ${st.paid.featured_job ? rupees(st.prices.featured_job) : "free"} / ${st.featured_days} days`} className="btn-gold btn-sm" done="/dashboard/jobs?tab=posted" />}
                  {urg ? <span className="chip bg-rose-50 text-rose-700"><Flame size={11} /> Urgent till {fmtDate(pr!.urgent_until)}</span>
                    : <PayButton purpose="urgent_job" refId={job.id} extras label={`Mark urgent · ${st.paid.urgent_job ? rupees(st.prices.urgent_job) : "free"} / ${st.urgent_days} days`} className="btn-ghost btn-sm" done="/dashboard/jobs?tab=posted" />}
                  <form action={toggleJobStatus} className="ml-auto"><input type="hidden" name="id" value={job.id} /><SubmitButton className="btn-ghost btn-sm">{pr?.status === "closed" ? "Reopen" : "Close job"}</SubmitButton></form>
                </div>
              );
            })()}
            {list.length === 0 ? <p className="mt-3 text-sm text-ink-900/55">No applicants yet.</p> : (
              <ul className="mt-3 divide-y divide-ink-900/5">
                {list.map((a) => (
                  <li key={a.app_id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold"><Link href={`/dashboard/people/${a.user_id}`} className="hover:underline">{a.name}</Link> <span className="font-normal text-ink-900/55">· {a.email}</span></p>
                      <p className="text-xs text-ink-900/55">{[a.designation, a.organization, a.exp ? `${a.exp} yrs` : null].filter(Boolean).join(" · ")}</p>
                      {a.cover_note && <p className="mt-1 text-sm text-ink-900/70">“{a.cover_note}”</p>}
                    </div>
                    <form action={setApplicationStatus} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={a.app_id} />
                      <select name="status" defaultValue={a.status} className="input w-auto py-1.5 text-xs">
                        {["submitted", "shortlisted", "rejected", "hired"].map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <SubmitButton className="btn-ghost btn-sm">Update</SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            {suggested.length > 0 && (
              <div className="mt-4 rounded-xl bg-paper p-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-900/55">✨ AI-suggested candidates on the network</p>
                <ul className="space-y-2">
                  {suggested.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-3">
                      <Avatar name={c.name ?? "?"} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold"><Link href={`/dashboard/people/${c.id}`} className="hover:underline">{c.name}</Link> <span className="font-normal text-ink-900/55">· {[c.designation, c.organization].filter(Boolean).join(", ")}</span></p>
                        <p className="text-xs text-ink-900/55">{c.score}% match · {c.reasons.join(" · ")}</p>
                      </div>
                      <Link href={`/dashboard/network?tab=messages&with=${c.id}`} className="btn-ghost btn-sm">Invite to apply</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const c = { submitted: "bg-paper-2", shortlisted: "bg-sky-50 text-sky-700", rejected: "bg-rose-50 text-rose-700", hired: "bg-emerald-50 text-emerald-700" }[status] ?? "";
  return <span className={`chip capitalize ${c}`}>{status}</span>;
}

import Link from "next/link";
import { Briefcase, CalendarDays, ClipboardCheck, FileText, GraduationCap, Handshake, Search, Store, Users } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { hiddenIdsSql } from "@/lib/network";
import { Avatar, Empty, PageHeader, fmtDate, fmtDateTime } from "@/components/ui";
import { VerifiedBadge } from "@/components/network/VerifiedBadge";

export const metadata = { title: "Search – HealthConnect" };

const TYPES = [
  { id: "all", label: "All" }, { id: "people", label: "People" }, { id: "jobs", label: "Jobs" }, { id: "courses", label: "Courses" },
  { id: "services", label: "Consultants" }, { id: "events", label: "Events" }, { id: "products", label: "Products" },
  { id: "requirements", label: "Requirements" }, { id: "posts", label: "Posts" },
] as const;

const rupees = (p: number) => (p ? `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "Free");

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const q = (sp.q ?? "").trim().slice(0, 80);
  const type = TYPES.some((t) => t.id === sp.type) ? sp.type! : "all";
  const want = (t: string) => type === "all" || type === t;
  const lim = type === "all" ? 5 : 40;
  const like = `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;

  const [people, jobs, courses, services, events, products, reqs, posts] = q.length < 2 ? [[], [], [], [], [], [], [], []] : await Promise.all([
    want("people") ? query<{ id: string; name: string; image: string | null; designation: string | null; organization: string | null; city: string | null; country: string | null; verified: boolean; memberType: string | null }>(
      `SELECT u.id, u.name, u.image, u.designation, u.organization, u.city, u.country, u.verified, u."memberType" FROM "user" u
       WHERE u.id <> $1 AND NOT u.suspended AND u.id NOT IN ${hiddenIdsSql("$1")}
         AND (u.name ILIKE $2 OR u.organization ILIKE $2 OR u.designation ILIKE $2 OR u.specialty ILIKE $2 OR u.city ILIKE $2 OR u."memberType" ILIKE $2 OR u.bio ILIKE $2)
       ORDER BY u.verified DESC, u."createdAt" DESC LIMIT ${lim}`, [u.id, like]) : [],
    want("jobs") ? query<{ id: number; title: string; org_name: string; city: string | null; country: string; created_at: string }>(
      `SELECT id, title, org_name, city, country, created_at FROM jobs WHERE moderation='ok' AND status='open'
         AND (title ILIKE $1 OR org_name ILIKE $1 OR specialty ILIKE $1 OR subject ILIKE $1 OR city ILIKE $1 OR country ILIKE $1 OR description ILIKE $1)
       ORDER BY (featured_until > now()) DESC NULLS LAST, created_at DESC LIMIT ${lim}`, [like]) : [],
    want("courses") ? query<{ id: number; title: string; provider: string; format: string; fee_paise: number }>(
      `SELECT id, title, provider, format, fee_paise FROM trainings WHERE moderation='ok' AND (title ILIKE $1 OR provider ILIKE $1 OR description ILIKE $1) ORDER BY id DESC LIMIT ${lim}`, [like]) : [],
    want("services") ? query<{ id: number; title: string; category: string; fee_paise: number; name: string }>(
      `SELECT s.id, s.title, s.category, s.fee_paise, u.name FROM services s JOIN "user" u ON u.id=s.user_id
       WHERE s.active AND s.moderation='ok' AND NOT u.suspended AND (s.title ILIKE $1 OR s.category ILIKE $1 OR s.description ILIKE $1 OR u.name ILIKE $1) ORDER BY s.created_at DESC LIMIT ${lim}`, [like]) : [],
    want("events") ? query<{ id: number; title: string; kind: string; starts_at: string; location: string }>(
      `SELECT id, title, kind, starts_at, location FROM events WHERE moderation='ok' AND starts_at >= now() - interval '1 day'
         AND (title ILIKE $1 OR location ILIKE $1 OR organizer ILIKE $1 OR description ILIKE $1) ORDER BY starts_at LIMIT ${lim}`, [like]) : [],
    want("products") ? query<{ id: number; title: string; company: string; category: string }>(
      `SELECT id, title, company, category FROM vendor_listings WHERE moderation='ok' AND (title ILIKE $1 OR company ILIKE $1 OR category ILIKE $1 OR description ILIKE $1) ORDER BY created_at DESC LIMIT ${lim}`, [like]) : [],
    want("requirements") ? query<{ id: number; title: string; category: string; location: string | null; created_at: string }>(
      `SELECT id, title, category, location, created_at FROM purchase_requirements WHERE moderation='ok' AND status='open' AND (title ILIKE $1 OR category ILIKE $1 OR description ILIKE $1) ORDER BY created_at DESC LIMIT ${lim}`, [like]) : [],
    want("posts") ? query<{ id: number; title: string | null; content: string; name: string; created_at: string }>(
      `SELECT p.id, p.title, p.content, u.name, p.created_at FROM posts p JOIN "user" u ON u.id=p.user_id
       WHERE p.moderation='ok' AND p.user_id NOT IN ${hiddenIdsSql("$1")} AND (p.content ILIKE $2 OR p.title ILIKE $2) ORDER BY p.created_at DESC LIMIT ${lim}`, [u.id, like]) : [],
  ]);
  const total = people.length + jobs.length + courses.length + services.length + events.length + products.length + reqs.length + posts.length;

  const Section = ({ id, title, icon: Icon, children, n }: { id: string; title: string; icon: typeof Users; children: React.ReactNode; n: number }) =>
    n === 0 ? null : (
      <section className="card overflow-hidden">
        <h2 className="flex items-center gap-2 border-b border-ink-900/5 px-5 py-3 font-bold"><Icon size={17} /> {title}
          {type === "all" && n >= lim && <Link href={`/dashboard/search?q=${encodeURIComponent(q)}&type=${id}`} className="ml-auto text-sm font-semibold text-ink-700 hover:underline">See all</Link>}
        </h2>
        <div className="divide-y divide-ink-900/5">{children}</div>
      </section>
    );
  const Row = ({ href, title, sub }: { href: string; title: React.ReactNode; sub: string }) => (
    <Link href={href} className="block px-5 py-3 hover:bg-paper"><p className="font-semibold">{title}</p><p className="text-sm text-ink-900/55">{sub}</p></Link>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader icon={Search} accent="bg-ink-900" title="Search" subtitle="People, jobs, courses, consultants, events, products, hospital requirements and posts." />
      <form className="flex gap-2" role="search">
        <input name="q" defaultValue={q} autoFocus placeholder="e.g. cardiologist Dubai, ICU nurse, ACLS, patient monitor" className="input flex-1" />
        <input type="hidden" name="type" value={type} />
        <button className="btn-primary">Search</button>
      </form>
      <div className="flex flex-wrap gap-2">
        {TYPES.map((t) => (
          <Link key={t.id} href={`/dashboard/search?q=${encodeURIComponent(q)}&type=${t.id}`}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${type === t.id ? "bg-ink-900 text-white ring-ink-900" : "bg-white ring-ink-900/15"}`}>{t.label}</Link>
        ))}
      </div>
      {q.length < 2 ? <Empty title="Type at least 2 letters" hint="Search across members, jobs, courses, consultants, events, products and posts." />
        : total === 0 ? <Empty title={`No results for “${q}”`} hint="Try fewer or different words." /> : (
        <>
          <Section id="people" title="People & organisations" icon={Users} n={people.length}>
            {people.map((p) => (
              <Link key={p.id} href={`/dashboard/people/${p.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-paper">
                <Avatar name={p.name} image={p.image} size={40} />
                <div className="min-w-0"><p className="flex items-center gap-1 font-semibold">{p.name} {p.verified && <VerifiedBadge size={14} />}</p>
                  <p className="truncate text-sm text-ink-900/55">{[p.designation, p.organization, p.memberType, [p.city, p.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p></div>
              </Link>
            ))}
          </Section>
          <Section id="jobs" title="Jobs" icon={Briefcase} n={jobs.length}>
            {jobs.map((j) => <Row key={j.id} href={`/dashboard/jobs?q=${encodeURIComponent(j.title)}`} title={j.title} sub={`${j.org_name} · ${[j.city, j.country].filter(Boolean).join(", ")} · ${fmtDate(j.created_at)}`} />)}
          </Section>
          <Section id="courses" title="Courses & CME" icon={GraduationCap} n={courses.length}>
            {courses.map((c) => <Row key={c.id} href={`/dashboard/training?q=${encodeURIComponent(c.title)}`} title={c.title} sub={`${c.provider} · ${c.format} · ${rupees(c.fee_paise)}`} />)}
          </Section>
          <Section id="services" title="Consultants & services" icon={Handshake} n={services.length}>
            {services.map((s) => <Row key={s.id} href={`/dashboard/services?q=${encodeURIComponent(s.title)}`} title={s.title} sub={`${s.name} · ${s.category} · ${rupees(s.fee_paise)}`} />)}
          </Section>
          <Section id="events" title="Conferences & events" icon={CalendarDays} n={events.length}>
            {events.map((e) => <Row key={e.id} href="/dashboard/events" title={e.title} sub={`${e.kind} · ${e.location} · ${fmtDateTime(e.starts_at)}`} />)}
          </Section>
          <Section id="products" title="Products & services" icon={Store} n={products.length}>
            {products.map((p) => <Row key={p.id} href={`/dashboard/vendors?q=${encodeURIComponent(p.title)}`} title={p.title} sub={`${p.company} · ${p.category}`} />)}
          </Section>
          <Section id="requirements" title="Hospital requirements" icon={ClipboardCheck} n={reqs.length}>
            {reqs.map((r) => <Row key={r.id} href="/dashboard/requirements" title={r.title} sub={`${r.category}${r.location ? ` · ${r.location}` : ""} · ${fmtDate(r.created_at)}`} />)}
          </Section>
          <Section id="posts" title="Posts" icon={FileText} n={posts.length}>
            {posts.map((p) => <Row key={p.id} href={`/dashboard/posts/${p.id}`} title={p.title ?? `${p.name}: ${p.content.slice(0, 80)}${p.content.length > 80 ? "…" : ""}`} sub={`${p.name} · ${fmtDate(p.created_at)}`} />)}
          </Section>
        </>
      )}
    </div>
  );
}

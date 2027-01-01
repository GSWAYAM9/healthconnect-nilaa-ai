import Link from "next/link";
import { query } from "@/lib/db";
import { Empty, fmtDate, fmtDateTime } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { MEMBER_TYPES, ROLES } from "@/lib/modules";
import { changeMemberRole, resolveReport, reviewVerification, setMemberFlag } from "../super-actions";

export async function Members({ q, role }: { q?: string; role?: string }) {
  const params: unknown[] = [];
  const where: string[] = [];
  if (q) { params.push(`%${q}%`); where.push(`(name ILIKE $${params.length} OR email ILIKE $${params.length} OR organization ILIKE $${params.length})`); }
  if (role) { params.push(role); where.push(`role = $${params.length}`); }
  const rows = await query<{ id: string; name: string; email: string; role: string | null; memberType: string | null; organization: string | null; city: string | null; country: string | null; verified: boolean; suspended: boolean; createdAt: string; plan: string | null }>(
    `SELECT u.id, u.name, u.email, u.role, u."memberType", u.organization, u.city, u.country, u.verified, u.suspended, u."createdAt",
            (SELECT p.name FROM memberships m JOIN plans p ON p.id=m.plan_id WHERE m.user_id=u.id AND m.ends_at > now() ORDER BY m.ends_at DESC LIMIT 1) AS plan
     FROM "user" u ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY u."createdAt" DESC LIMIT 300`, params);
  return (
    <>
      <form className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="tab" value="members" />
        <input name="q" defaultValue={q} placeholder="Name, email or organisation" className="input min-w-52 flex-1" />
        <select name="role" defaultValue={role ?? ""} className="input w-auto"><option value="">All roles</option>{ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
        <button className="btn-primary">Search</button>
      </form>
      <p className="mb-2 text-sm text-ink-900/55">{rows.length} member{rows.length === 1 ? "" : "s"} shown (latest 300)</p>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55"><tr><th className="px-4 py-3">Member</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Joined</th><th className="px-4 py-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-ink-900/5">
            {rows.map((r) => (
              <tr key={r.id} className={r.suspended ? "bg-rose-50/60" : ""}>
                <td className="px-4 py-2.5"><Link href={`/dashboard/people/${r.id}`} className="font-medium hover:underline">{r.name}</Link>{r.verified && <span className="ml-1 text-gold-600">✓</span>}
                  <p className="text-xs text-ink-900/55">{r.email}</p><p className="text-xs text-ink-900/45">{[r.organization, r.city, r.country].filter(Boolean).join(" · ")}</p></td>
                <td className="px-4 py-2.5">
                  <form action={changeMemberRole} className="flex gap-1"><input type="hidden" name="userId" value={r.id} />
                    <select name="memberType" defaultValue={r.memberType ?? ""} className="input w-44 py-1 text-xs"><option value="">{r.role ?? "—"}</option>{MEMBER_TYPES.map((m) => <option key={m.value}>{m.value}</option>)}</select>
                    <SubmitButton className="btn-ghost btn-sm">Set</SubmitButton></form>
                </td>
                <td className="px-4 py-2.5">{r.plan ?? "Free"}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{fmtDate(r.createdAt)}</td>
                <td className="px-4 py-2.5">
                  <div className="flex gap-1">
                    <form action={setMemberFlag}><input type="hidden" name="userId" value={r.id} /><input type="hidden" name="flag" value="verified" /><input type="hidden" name="value" value={String(!r.verified)} /><SubmitButton className="btn-ghost btn-sm">{r.verified ? "Unverify" : "Verify"}</SubmitButton></form>
                    <form action={setMemberFlag}><input type="hidden" name="userId" value={r.id} /><input type="hidden" name="flag" value="suspended" /><input type="hidden" name="value" value={String(!r.suspended)} /><SubmitButton className={r.suspended ? "btn-primary btn-sm" : "btn-ghost btn-sm"}>{r.suspended ? "Reinstate" : "Suspend"}</SubmitButton></form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export async function Verification() {
  const rows = await query<{ id: number; user_id: string; name: string; email: string; role: string | null; memberType: string | null; organization: string | null; kind: string; registration_no: string; authority: string; document_url: string | null; note: string | null; created_at: string }>(
    `SELECT v.*, u.name, u.email, u.role, u."memberType", u.organization FROM verification_requests v JOIN "user" u ON u.id=v.user_id WHERE v.status='pending' ORDER BY v.created_at`);
  if (!rows.length) return <Empty title="No verification requests waiting" hint="Members submit their registration number and certificate from “Get verified”." />;
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.id} className="card p-5 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold"><Link href={`/dashboard/people/${r.user_id}`} className="hover:underline">{r.name}</Link> · {r.memberType ?? r.role} · {r.organization}</p>
              <p className="text-ink-900/60">{r.email} · submitted {fmtDateTime(r.created_at)}</p>
              <p className="mt-2"><b>{r.authority}</b> · Registration / licence no. <b>{r.registration_no}</b></p>
              {r.note && <p className="mt-1 text-ink-900/70">“{r.note}”</p>}
              {r.document_url && <a href={r.document_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold text-ink-700 hover:underline">Open document →</a>}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <form action={reviewVerification}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="decision" value="approve" /><SubmitButton className="btn-primary btn-sm">Approve</SubmitButton></form>
            <form action={reviewVerification} className="flex min-w-64 flex-1 gap-2">
              <input type="hidden" name="id" value={r.id} /><input type="hidden" name="decision" value="reject" />
              <input name="note" required maxLength={500} placeholder="Reason for rejecting (sent to the member)" className="input flex-1 py-1.5" />
              <SubmitButton className="btn-ghost btn-sm">Reject</SubmitButton>
            </form>
          </div>
        </div>
      ))}
    </div>
  );
}

const HREF: Record<string, (id: string) => string> = {
  user: (id) => `/dashboard/people/${id}`, post: (id) => `/dashboard/posts/${id}`, job: () => `/dashboard/jobs`, listing: () => `/dashboard/vendors`,
  event: () => `/dashboard/events`, course: () => `/dashboard/training`, service: () => `/dashboard/services`,
};

export async function Reports() {
  const rows = await query<{ id: number; target_type: string; target_id: string; reason: string; details: string | null; created_at: string; reporter: string | null; n: number; label: string | null }>(
    `SELECT r.*, u.email AS reporter,
            (SELECT count(*) FROM reports x WHERE x.target_type=r.target_type AND x.target_id=r.target_id AND x.status='open')::int AS n,
            CASE r.target_type
              WHEN 'user' THEN (SELECT name || ' (' || email || ')' FROM "user" WHERE id=r.target_id)
              WHEN 'post' THEN (SELECT left(content, 160) FROM posts WHERE id::text=r.target_id)
              WHEN 'job' THEN (SELECT title FROM jobs WHERE id::text=r.target_id)
              WHEN 'listing' THEN (SELECT title FROM vendor_listings WHERE id::text=r.target_id)
              WHEN 'event' THEN (SELECT title FROM events WHERE id::text=r.target_id)
              WHEN 'course' THEN (SELECT title FROM trainings WHERE id::text=r.target_id)
              WHEN 'service' THEN (SELECT title FROM services WHERE id::text=r.target_id)
            END AS label
     FROM reports r LEFT JOIN "user" u ON u.id=r.reporter_id WHERE r.status='open' ORDER BY r.created_at DESC LIMIT 200`);
  if (!rows.length) return <Empty title="No open reports" hint="Reports from members about people or content appear here." />;
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.id} className="card p-5 text-sm">
          <p><span className="chip mr-2 capitalize">{r.target_type}</span><b>{r.reason}</b>{r.n > 1 && <span className="ml-2 chip bg-rose-50 text-rose-700">{r.n} reports</span>}</p>
          <p className="mt-1 text-ink-900/75">{r.label ?? "(removed)"} · <Link href={HREF[r.target_type]?.(r.target_id) ?? "/dashboard"} className="font-semibold text-ink-700 hover:underline">View</Link></p>
          {r.details && <p className="mt-1 text-ink-900/65">“{r.details}”</p>}
          <p className="mt-1 text-xs text-ink-900/45">By {r.reporter ?? "a member"} · {fmtDateTime(r.created_at)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <form action={resolveReport}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="action" value="dismiss" /><SubmitButton className="btn-ghost btn-sm">Dismiss</SubmitButton></form>
            {r.target_type !== "user" && <form action={resolveReport}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="action" value="remove" /><SubmitButton className="btn-primary btn-sm">Remove content</SubmitButton></form>}
            {r.target_type === "user" && <form action={resolveReport}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="action" value="suspend" /><SubmitButton className="btn-primary btn-sm">Suspend member</SubmitButton></form>}
          </div>
        </div>
      ))}
    </div>
  );
}

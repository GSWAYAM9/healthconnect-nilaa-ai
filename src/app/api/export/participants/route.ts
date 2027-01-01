import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin";
import { query, queryOne } from "@/lib/db";

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** CSV of participants for an event or course, for its organiser (or an admin). ?type=event|training&id=1 */
export async function GET(req: Request) {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return new Response("Please sign in", { status: 401 });
  const sp = new URL(req.url).searchParams;
  const type = sp.get("type") === "training" ? "training" : "event";
  const id = Number(sp.get("id")) || 0;
  const owner = await queryOne<{ user_id: string | null; title: string }>(`SELECT user_id, title FROM ${type === "training" ? "trainings" : "events"} WHERE id=$1`, [id]);
  if (!owner || (owner.user_id !== s.user.id && !isAdminEmail(s.user.email))) return new Response("Not found", { status: 404 });
  const rows = await query<{ name: string; email: string; phone: string | null; designation: string | null; organization: string | null; city: string | null; created_at: string; status: string; attended: boolean; amount: number | null }>(
    `SELECT u.name, u.email, u.phone, u.designation, u.organization, u.city, e.created_at, e.status, e.attended, p.amount_paise AS amount
     FROM enrollments e JOIN "user" u ON u.id=e.user_id LEFT JOIN payments p ON p.id=e.payment_id
     WHERE e.item_type=$1 AND e.item_id=$2 ORDER BY e.created_at`, [type, id]);
  const lines = [["Name", "Email", "Phone", "Designation", "Organisation", "City", "Registered", "Status", "Attended", "Paid (INR)"].map(csv).join(",")];
  for (const r of rows) lines.push([r.name, r.email, r.phone, r.designation, r.organization, r.city, new Date(r.created_at).toISOString().slice(0, 10), r.status, r.attended ? "yes" : "no", r.amount ? (r.amount / 100).toFixed(2) : "0"].map(csv).join(","));
  return new Response(lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="participants-${type}-${id}.csv"` } });
}

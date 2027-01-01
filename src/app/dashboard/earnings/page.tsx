import { Wallet } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, PageHeader, Stat, fmtDate } from "@/components/ui";
import { PURPOSE_LABEL, type Purpose } from "@/lib/payments";
import { inr as rupees } from "@/lib/settings";

export const metadata = { title: "Earnings – HealthConnect" };

/** For course providers, event organisers and consultants: what members paid, the platform commission and settlements. */
export default async function EarningsPage() {
  const u = await requireUser();
  const [rows, settlements, totals] = await Promise.all([
    query<{ id: number; purpose: Purpose; description: string; net: number; commission_paise: number; refunded_paise: number; status: string; paid_at: string; settlement_id: number | null; buyer: string }>(
      `SELECT p.id, p.purpose, p.description, (p.base_paise - p.discount_paise) AS net, p.commission_paise, p.refunded_paise, p.status, p.paid_at, p.settlement_id, u.name AS buyer
       FROM payments p LEFT JOIN "user" u ON u.id=p.user_id WHERE p.payee_id=$1 AND p.status IN ('paid','partially_refunded','refunded') ORDER BY p.paid_at DESC LIMIT 200`, [u.id]),
    query<{ id: number; net_paise: number; reference: string | null; created_at: string }>(`SELECT id, net_paise, reference, created_at FROM settlements WHERE payee_id=$1 ORDER BY created_at DESC`, [u.id]),
    query<{ gross: number; commission: number; due: number; settled: number }>(
      `SELECT COALESCE(sum(base_paise - discount_paise) FILTER (WHERE status <> 'refunded'),0)::int AS gross,
              COALESCE(sum(commission_paise) FILTER (WHERE status <> 'refunded'),0)::int AS commission,
              COALESCE(sum(base_paise - discount_paise - commission_paise) FILTER (WHERE status = 'paid' AND settlement_id IS NULL),0)::int AS due,
              (SELECT COALESCE(sum(net_paise),0) FROM settlements WHERE payee_id=$1)::int AS settled
       FROM payments WHERE payee_id=$1 AND status IN ('paid','partially_refunded','refunded')`, [u.id]),
  ]);
  const t = totals[0];
  return (
    <div className="space-y-6">
      <PageHeader icon={Wallet} accent="bg-emerald-600" title="Earnings" subtitle="Course fees, event tickets and consultation fees paid to you through HealthConnect, less the platform commission. GST is collected and filed by the platform." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total sales" value={rupees(t.gross)} hint="Before commission, excluding GST" />
        <Stat label="Platform commission" value={rupees(t.commission)} />
        <Stat label="Due to you" value={rupees(t.due)} hint="Settled by the HealthConnect team" />
        <Stat label="Settled so far" value={rupees(t.settled)} />
      </div>
      <section>
        <h2 className="mb-3 font-bold">Sales</h2>
        {rows.length === 0 ? <Empty title="No sales yet" hint="Publish a paid course, a ticketed event or a paid consulting service to start earning." /> : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper text-left text-xs uppercase tracking-wide text-ink-900/55"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Item</th><th className="px-4 py-3">Buyer</th><th className="px-4 py-3">Sale</th><th className="px-4 py-3">Commission</th><th className="px-4 py-3">Your share</th><th className="px-4 py-3">Status</th></tr></thead>
              <tbody className="divide-y divide-ink-900/5">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap">{fmtDate(r.paid_at)}</td>
                    <td className="px-4 py-2.5"><span className="block text-xs text-ink-900/50">{PURPOSE_LABEL[r.purpose]}</span>{r.description}</td>
                    <td className="px-4 py-2.5">{r.buyer}</td>
                    <td className="px-4 py-2.5">{rupees(r.net)}</td>
                    <td className="px-4 py-2.5">{rupees(r.commission_paise)}</td>
                    <td className="px-4 py-2.5 font-semibold">{r.status === "refunded" ? "—" : rupees(r.net - r.commission_paise)}</td>
                    <td className="px-4 py-2.5">{r.status === "refunded" ? "Refunded" : r.settlement_id ? "Settled" : "Due"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {settlements.length > 0 && (
        <section>
          <h2 className="mb-3 font-bold">Settlements</h2>
          <div className="card divide-y divide-ink-900/5">
            {settlements.map((x) => <div key={x.id} className="flex justify-between px-5 py-3 text-sm"><span>{fmtDate(x.created_at)}{x.reference ? ` · ref ${x.reference}` : ""}</span><b>{rupees(x.net_paise)}</b></div>)}
          </div>
        </section>
      )}
    </div>
  );
}

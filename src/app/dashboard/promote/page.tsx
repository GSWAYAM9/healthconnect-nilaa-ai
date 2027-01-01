import { Megaphone, Trash2 } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Empty, Field, FormPanel, PageHeader, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { PayButton } from "@/components/pay/PayButton";
import { getSettings, rupees } from "@/lib/settings";
import { ROLES, SPECIALTIES } from "@/lib/modules";
import { createAd, deleteAd } from "./actions";

export const metadata = { title: "Promote & Ads – HealthConnect" };
const STATUS: Record<string, string> = { pending_payment: "Awaiting payment", pending_review: "In review", active: "Live", rejected: "Rejected", ended: "Ended" };

export default async function PromotePage() {
  const u = await requireUser();
  const st = await getSettings();
  if (!st.features.ads) return <Empty title="Advertising is switched off" hint="Please check back later." />;
  const ads = await query<{ id: number; kind: string; title: string; body: string; status: string; days: number; starts_at: string | null; ends_at: string | null; impressions: number; clicks: number; target_roles: string[]; target_countries: string[] }>(
    `SELECT * FROM ads WHERE user_id=$1 ORDER BY created_at DESC`, [u.id]);
  return (
    <div className="space-y-6">
      <PageHeader icon={Megaphone} accent="bg-fuchsia-600" title="Promote & Ads"
        subtitle={`Sponsored posts in the feed and sidebar banners, targeted by profession, specialty and country. ${st.paid.ads ? `${rupees(st.prices.ad_per_day)} per day + GST.` : "Free for now."}`} />
      <FormPanel title="＋ Create an advert" action={createAd} submit="Save advert" open={ads.length === 0}>
        <Field label="Format *"><select name="kind" className="input"><option value="sponsored">Sponsored post (in the feed)</option><option value="banner">Sidebar banner</option></select></Field>
        <Field label="Days *"><input name="days" type="number" min={1} max={90} defaultValue={7} className="input" /></Field>
        <Field label="Headline *" full><input name="title" required maxLength={100} className="input" placeholder="e.g. Register for the National Critical Care Summit 2027" /></Field>
        <Field label="Text *" full><textarea name="body" required maxLength={500} className="input min-h-20" /></Field>
        <Field label="Link (where the advert goes)" full><input name="link" type="url" className="input" placeholder="https://" /></Field>
        <Field label="Show to (leave empty for everyone)" full>
          <div className="flex flex-wrap gap-3 text-sm">{ROLES.map((r) => <label key={r.value} className="flex items-center gap-1.5"><input type="checkbox" name="roles" value={r.value} className="accent-ink-900" /> {r.label}</label>)}</div>
        </Field>
        <Field label="Specialties (optional)"><select name="specialties" multiple className="input h-28">{SPECIALTIES.map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Countries (comma separated, optional)"><input name="countries" className="input" placeholder="e.g. India, United Arab Emirates" /></Field>
        <p className="text-xs text-ink-900/50 sm:col-span-2">Adverts are reviewed before they go live. Medical claims must be accurate and lawful; prescription medicines can&apos;t be advertised to the public.</p>
      </FormPanel>
      {ads.length === 0 ? <Empty title="No adverts yet" hint="Create one above." /> : (
        <div className="card divide-y divide-ink-900/5">
          {ads.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.title} <span className="chip ml-1">{a.kind === "banner" ? "Banner" : "Sponsored post"}</span></p>
                <p className="text-ink-900/60">{a.days} days · {a.target_roles.length ? a.target_roles.join(", ") : "everyone"}{a.target_countries.length ? ` · ${a.target_countries.join(", ")}` : ""}
                  {a.starts_at ? ` · ${fmtDate(a.starts_at)} – ${fmtDate(a.ends_at)}` : ""} · {a.impressions} views · {a.clicks} clicks</p>
              </div>
              <span className={`chip ${a.status === "active" ? "bg-emerald-50 text-emerald-700" : a.status === "rejected" ? "bg-rose-50 text-rose-700" : ""}`}>{STATUS[a.status] ?? a.status}</span>
              {a.status === "pending_payment" && <PayButton purpose="ad" refId={a.id} extras label={`Pay ${rupees(st.paid.ads ? st.prices.ad_per_day * a.days : 0)}`} done="/dashboard/promote" />}
              {["pending_payment", "rejected", "ended"].includes(a.status) && <form action={deleteAd}><input type="hidden" name="id" value={a.id} /><SubmitButton className="btn-ghost btn-sm"><Trash2 size={12} /></SubmitButton></form>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

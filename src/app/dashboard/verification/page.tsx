import { BadgeCheck, ShieldCheck } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { Field, PageHeader, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { VerifiedBadge } from "@/components/network/VerifiedBadge";
import { requestVerification } from "./actions";

export const metadata = { title: "Get verified – HealthConnect" };

const AUTHORITIES: Record<string, string[]> = {
  doctor: ["National Medical Commission (NMC)", "State Medical Council", "Dental Council of India / State Dental Council", "GMC (UK)", "State medical board (US)", "DHA / DOH / MOHAP (UAE)", "SCFHS (Saudi Arabia)", "Other medical council"],
  professional: ["State Nursing Council", "Indian Nursing Council", "State Pharmacy Council", "Physiotherapy council / association", "Paramedical council", "NMC (UK nursing)", "DHA / DOH / MOHAP (UAE)", "Other licensing body"],
  student: ["College / university student ID", "University enrolment letter", "Internship (CRMI) letter"],
  hospital: ["Clinical Establishment registration", "State health department licence", "NABH / NABL / JCI accreditation", "GST registration", "University / NMC recognition (medical colleges)", "Other licence"],
  vendor: ["GST registration", "Drug licence", "CDSCO medical device registration", "Company incorporation (CIN)", "Other licence"],
  services: ["GST registration", "Company / firm registration", "Professional body membership", "Other licence"],
};

export default async function VerificationPage() {
  const u = await requireUser();
  const verified = (u as { verified?: boolean }).verified;
  const history = await query<{ id: number; registration_no: string; authority: string; status: string; admin_note: string | null; created_at: string }>(
    `SELECT id, registration_no, authority, status, admin_note, created_at FROM verification_requests WHERE user_id=$1 ORDER BY created_at DESC`, [u.id]);
  const pending = history.some((h) => h.status === "pending");
  const org = ["hospital", "vendor", "services"].includes(u.role ?? "");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader icon={ShieldCheck} accent="bg-teal-600" title="Get verified"
        subtitle={org ? "Verified institutions and companies get a tick next to their name, so doctors, hospitals and buyers know they're genuine." : "Verified professionals get a tick next to their name, so hospitals and colleagues know your registration is genuine."} />
      {verified ? (
        <div className="card flex items-center gap-4 p-6"><VerifiedBadge size={40} /><div><p className="font-semibold">Your account is verified</p><p className="text-sm text-ink-900/60">The tick shows on your profile, posts and search results.</p></div></div>
      ) : pending ? (
        <div className="card flex items-center gap-4 p-6"><BadgeCheck size={36} className="text-amber-500" /><div><p className="font-semibold">Your request is being reviewed</p><p className="text-sm text-ink-900/60">We check the registration with the issuing authority. You&apos;ll get a notification when it&apos;s done.</p></div></div>
      ) : (
        <form action={requestVerification} className="card grid gap-4 p-6 sm:grid-cols-2">
          <Field label={org ? "Registration / licence number *" : "Registration number *"}><input name="registration_no" required maxLength={80} className="input" placeholder={org ? "e.g. GSTIN or licence number" : "e.g. NMC / council registration no."} /></Field>
          <Field label="Issued by *">
            <select name="authority" required className="input">{(AUTHORITIES[u.role ?? ""] ?? AUTHORITIES.doctor).map((a) => <option key={a}>{a}</option>)}</select>
          </Field>
          <Field label="Certificate or licence (PDF, JPG or PNG, up to 4 MB) *" full><input name="document" type="file" required accept=".pdf,.jpg,.jpeg,.png" className="input" /></Field>
          <Field label="Anything we should know (optional)" full><textarea name="note" maxLength={500} className="input min-h-20" /></Field>
          <p className="text-xs text-ink-900/50 sm:col-span-2">Your document is private: only you and HealthConnect administrators can open it.</p>
          <div className="sm:col-span-2"><SubmitButton>Submit for verification</SubmitButton></div>
        </form>
      )}
      {history.length > 0 && (
        <div className="card mt-6 divide-y divide-ink-900/5">
          {history.map((h) => (
            <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
              <span>{h.authority} · {h.registration_no} · {fmtDate(h.created_at)}{h.admin_note ? <span className="block text-xs text-ink-900/55">Note: {h.admin_note}</span> : null}</span>
              <span className={`chip capitalize ${h.status === "approved" ? "bg-emerald-50 text-emerald-700" : h.status === "rejected" ? "bg-rose-50 text-rose-700" : ""}`}>{h.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

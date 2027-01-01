import { FilePlus2 } from "lucide-react";
import { requireUser } from "@/lib/session";
import { SPECIALTIES } from "@/lib/modules";
import { COUNTRIES } from "@/lib/countries";
import { Field, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { postJob } from "../../actions";

export const metadata = { title: "Post a Job – HealthConnect" };

const CATS = [["doctor", "Doctor / Specialist"], ["nurse", "Nursing"], ["allied", "Allied Health"], ["administrative", "Hospital Administration"]] as const;

export default async function PostJobPage() {
  const u = await requireUser();
  return (
    <>
      <PageHeader icon={FilePlus2} accent="bg-indigo-500" title="Post a Job"
        subtitle="Publish a vacancy. The Job Matching AI notifies members whose profile fits and suggests candidates under Manage Job Posts." />
      <form action={postJob} className="card grid gap-4 p-6 sm:grid-cols-2">
        <input type="hidden" name="back" value="/dashboard/jobs/post" />
        <Field label="Job title *"><input name="title" required className="input" placeholder="e.g. Consultant Cardiologist" /></Field>
        <Field label="Category *">
          <select name="category" required className="input">{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </Field>
        <Field label="Department"><input name="subject" className="input" placeholder="e.g. ICU, Emergency, Cardiology OPD" /></Field>
        <Field label="Hospital / clinic name *"><input name="org_name" required defaultValue={u.organization ?? ""} className="input" /></Field>
        <Field label="Country *">
          <select name="country" required defaultValue={COUNTRIES.includes(u.country ?? "") ? u.country! : "India"} className="input">{COUNTRIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
        <Field label="City"><input name="city" defaultValue={u.city ?? ""} className="input" /></Field>
        <Field label="Specialty">
          <select name="specialty" defaultValue={u.specialty ?? ""} className="input"><option value="">—</option>{SPECIALTIES.map((b) => <option key={b}>{b}</option>)}</select>
        </Field>
        <Field label="Salary / package"><input name="salary" className="input" placeholder="e.g. ₹1.5 – ₹2.5 lakh / month" /></Field>
        <Field label="Minimum experience (years)"><input name="experience_min" type="number" min={0} defaultValue={0} className="input" /></Field>
        <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="accommodation" className="h-4 w-4 accent-ink-900" /> Housing / accommodation provided</label>
        <Field label="Description *" full><textarea name="description" required className="input min-h-32" placeholder="Responsibilities, requirements, benefits…" /></Field>
        <div className="sm:col-span-2"><SubmitButton pendingText="Checking & publishing…">Publish vacancy</SubmitButton></div>
      </form>
    </>
  );
}

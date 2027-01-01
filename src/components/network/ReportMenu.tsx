import { Flag } from "lucide-react";
import { SubmitButton } from "@/components/SubmitButton";
import { reportContent } from "@/app/dashboard/network-actions";
import { REPORT_REASONS } from "@/lib/report-reasons";

/** Small "Report" disclosure with a reason picker. Works without JavaScript. */
export function ReportMenu({ type, id, back, label = "Report", allowBlock = false }: { type: string; id: string | number; back: string; label?: string; allowBlock?: boolean }) {
  return (
    <details className="relative inline-block text-left">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-ink-900/50 hover:text-rose-700"><Flag size={12} /> {label}</summary>
      <form action={reportContent} className="absolute right-0 z-30 mt-2 w-72 space-y-2 rounded-2xl bg-white p-4 text-sm shadow-xl ring-1 ring-ink-900/10">
        <input type="hidden" name="target_type" value={type} /><input type="hidden" name="target_id" value={String(id)} /><input type="hidden" name="back" value={back} />
        <p className="font-semibold">Why are you reporting this?</p>
        <select name="reason" required className="input py-2 text-sm">{REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
        <textarea name="details" maxLength={1000} placeholder="Anything else we should know (optional)" className="input min-h-16 text-sm" />
        {allowBlock && <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="block" className="accent-ink-900" /> Also block this member</label>}
        <SubmitButton className="btn-primary btn-sm w-full">Send report</SubmitButton>
      </form>
    </details>
  );
}

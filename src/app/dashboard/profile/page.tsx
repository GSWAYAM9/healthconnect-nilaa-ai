import { Bell, Settings } from "lucide-react";
import { SubmitButton } from "@/components/SubmitButton";
import { saveNotificationPrefs, applyReferral } from "./actions";
import { requireUser } from "@/lib/session";
import { ProfileForm } from "@/components/ProfileForm";
import { ProfileView } from "@/components/profile/ProfileView";
import { Activity } from "@/components/profile/Activity";

export const metadata = { title: "My profile – HealthConnect" };

export default async function ProfilePage() {
  const u = await requireUser();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <ProfileView userId={u.id} viewerId={u.id} />
      <section id="settings" className="card scroll-mt-24 p-6 sm:p-8">
        <h2 className="mb-1 flex items-center gap-2 text-lg font-bold"><Settings size={18} /> {u.role === "vendor" ? "Company details" : "Profile details"}</h2>
        <p className="mb-5 text-xs text-ink-900/50">Signed in as {u.email}. Your position, workplace, specialty and experience shown above come from here, and help the AI match you with jobs, people and vendors.</p>
        <ProfileForm initial={u} mode="edit" />
      </section>
      <section className="card p-6 sm:p-8">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Bell size={18} /> Notifications</h2>
        <form action={saveNotificationPrefs} className="space-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="email" defaultChecked={(u as { notifyEmail?: boolean }).notifyEmail !== false} className="accent-ink-900" /> Email me about applications, quotations, bookings, payments and important updates</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="whatsapp" defaultChecked={Boolean((u as { notifyWhatsapp?: boolean }).notifyWhatsapp)} className="accent-ink-900" /> Send the same updates on WhatsApp{(u as { phone?: string }).phone ? ` (${(u as { phone?: string }).phone})` : " (add your phone number above)"}</label>
          <SubmitButton className="btn-ghost btn-sm">Save</SubmitButton>
        </form>
        {!(u as { referredBy?: string | null }).referredBy && Date.now() - new Date(u.createdAt).getTime() < 30 * 86400_000 && (
          <form action={applyReferral} className="mt-5 flex flex-wrap items-center gap-2 border-t border-ink-900/10 pt-4 text-sm">
            <span>Were you referred by someone?</span>
            <input name="code" required maxLength={20} placeholder="Referral code" className="input w-40 py-1.5 uppercase" />
            <SubmitButton className="btn-ghost btn-sm">Add</SubmitButton>
          </form>
        )}
      </section>
      <Activity userId={u.id} me={{ id: u.id, name: u.name, image: u.image ?? null }} />
    </div>
  );
}

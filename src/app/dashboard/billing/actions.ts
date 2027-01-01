"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { cancelSubscription } from "@/lib/razorpay";

/** Stops auto-renewal. The plan stays active until the end of the period already paid for. */
export async function cancelAutoRenew(fd: FormData) {
  const u = await requireUser();
  const m = await queryOne<{ id: number; razorpay_subscription_id: string | null }>(`SELECT id, razorpay_subscription_id FROM memberships WHERE id=$1 AND user_id=$2`, [Number(fd.get("id")) || 0, u.id]);
  if (!m) return;
  if (m.razorpay_subscription_id) {
    try { await cancelSubscription(m.razorpay_subscription_id); }
    catch (e) { redirect(`/dashboard/billing?error=${encodeURIComponent(`Couldn't cancel auto-renewal: ${(e as Error).message}`)}`); }
  }
  await query(`UPDATE memberships SET status='cancelled' WHERE id=$1`, [m.id]);
  revalidatePath("/dashboard/billing");
  redirect(`/dashboard/billing?ok=${encodeURIComponent("Auto-renewal cancelled. Your plan stays active until the end of the current period.")}`);
}

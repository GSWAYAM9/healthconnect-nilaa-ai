"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { moderate } from "@/lib/moderation";
import { notify } from "@/lib/notify";
import { refund } from "@/lib/payments";
import { PROVIDER_ROLES_TRAINING } from "@/lib/modules";

const s = (fd: FormData, k: string, max = 500) => { const v = fd.get(k); return typeof v === "string" ? v.trim().slice(0, max) : ""; };
const go = (to: string, kind: "ok" | "error", msg: string) => redirect(`${to}${to.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);

export async function publishService(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/services?tab=mine";
  if (!PROVIDER_ROLES_TRAINING.includes(u.role ?? "")) go("/dashboard/services", "error", "Services are offered by consultants, doctors, professionals, hospitals and training centres.");
  const title = s(fd, "title", 140), description = s(fd, "description", 2000);
  if (!title || !description) go(to, "error", "Add a title and description.");
  const m = await moderate(`${title}\n${description}`, "consulting service listing", u.id);
  if (m.status === "blocked") go(to, "error", `This can't be published: ${m.reason}.`);
  const fee = Math.max(0, Math.round(Number(s(fd, "fee", 12)) * 100) || 0);
  await query(`INSERT INTO services (user_id, title, category, description, mode, duration_min, fee_paise, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [u.id, title, s(fd, "category", 80) || "Other", description, s(fd, "mode", 20) || "Online", Math.min(480, Math.max(10, Number(s(fd, "duration_min", 4)) || 30)),
     Math.min(fee, 10_000_000), m.status === "flagged" ? "flagged" : "ok", m.reason]);
  revalidatePath("/dashboard/services");
  go(to, "ok", m.status === "flagged" ? "Published. It's being reviewed before others can see it." : "Service published.");
}

export async function toggleService(fd: FormData) {
  const u = await requireUser();
  await query(`UPDATE services SET active = NOT active WHERE id=$1 AND user_id=$2`, [Number(fd.get("id")) || 0, u.id]);
  revalidatePath("/dashboard/services");
}

/** A member books a slot. Paid services wait for payment (the Pay button on My bookings). */
export async function bookService(fd: FormData) {
  const u = await requireUser();
  const sid = Number(fd.get("service_id")) || 0;
  const svc = await queryOne<{ user_id: string; title: string; fee_paise: number; active: boolean }>(`SELECT user_id, title, fee_paise, active FROM services WHERE id=$1 AND moderation='ok'`, [sid]);
  if (!svc || !svc.active) go("/dashboard/services", "error", "This service isn't available.");
  if (svc!.user_id === u.id) go("/dashboard/services", "error", "You can't book your own service.");
  const slot = new Date(s(fd, "slot", 40));
  if (Number.isNaN(slot.getTime()) || slot < new Date()) go("/dashboard/services", "error", "Choose a future date and time.");
  const blocked = await queryOne(`SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1)`, [u.id, svc!.user_id]);
  if (blocked) go("/dashboard/services", "error", "You can't book this provider.");
  const paid = svc!.fee_paise > 0;
  await query(`INSERT INTO bookings (service_id, user_id, slot, message, status) VALUES ($1,$2,$3,$4,$5)`, [sid, u.id, slot, s(fd, "message", 1000) || null, paid ? "pending_payment" : "requested"]);
  if (!paid) await notify(svc!.user_id, "booking", `New booking request: ${svc!.title}`, `${u.name} · ${slot.toLocaleString("en-IN", { timeZone: process.env.APP_TIMEZONE || "Asia/Kolkata" })}`, "/dashboard/services?tab=mine");
  revalidatePath("/dashboard/services");
  go("/dashboard/services?tab=bookings", "ok", paid ? "Slot held. Complete the payment below to send the request." : "Booking request sent. You'll be notified when it's confirmed.");
}

/** Provider: confirm, complete or cancel (paid bookings are refunded in full). Client: cancel before it's confirmed. */
export async function updateBooking(fd: FormData) {
  const u = await requireUser();
  const bid = Number(fd.get("id")) || 0;
  const action = s(fd, "action", 20);
  const b = await queryOne<{ id: number; user_id: string; provider: string; status: string; payment_id: number | null; title: string }>(
    `SELECT b.id, b.user_id, s.user_id AS provider, b.status, b.payment_id, s.title FROM bookings b JOIN services s ON s.id=b.service_id WHERE b.id=$1`, [bid]);
  if (!b) return;
  const isProvider = b.provider === u.id, isClient = b.user_id === u.id;
  const back = isProvider ? "/dashboard/services?tab=mine" : "/dashboard/services?tab=bookings";
  if (action === "confirm" && isProvider && b.status === "requested") {
    await query(`UPDATE bookings SET status='confirmed' WHERE id=$1`, [bid]);
    await notify(b.user_id, "booking", `Booking confirmed: ${b.title}`, "You can message the provider to share meeting details.", "/dashboard/services?tab=bookings");
  } else if (action === "complete" && isProvider && b.status === "confirmed") {
    await query(`UPDATE bookings SET status='completed' WHERE id=$1`, [bid]);
    await notify(b.user_id, "booking", `Consultation completed: ${b.title}`, "You can now leave a review.", "/dashboard/services?tab=bookings");
  } else if (action === "cancel" && (isProvider ? ["requested", "confirmed", "pending_payment"].includes(b.status) : isClient && ["requested", "pending_payment"].includes(b.status))) {
    if (b.payment_id) {
      const p = await queryOne<{ amount_paise: number; refunded_paise: number; status: string }>(`SELECT amount_paise, refunded_paise, status FROM payments WHERE id=$1`, [b.payment_id]);
      if (p?.status === "paid") {
        try { await refund(b.payment_id, p.amount_paise - p.refunded_paise, isProvider ? "Cancelled by the provider" : "Cancelled by you before confirmation"); }
        catch (e) { go(back, "error", `Refund failed: ${(e as Error).message}`); }
      }
    }
    await query(`UPDATE bookings SET status='cancelled' WHERE id=$1`, [bid]);
    await notify(isProvider ? b.user_id : b.provider, "booking", `Booking cancelled: ${b.title}`, b.payment_id ? "A full refund has been issued." : null, isProvider ? "/dashboard/services?tab=bookings" : "/dashboard/services?tab=mine");
  }
  revalidatePath("/dashboard/services");
}

"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { moderate } from "@/lib/moderation";
import { notify } from "@/lib/notify";

const str = (fd: FormData, k: string, max = 600) => { const v = fd.get(k); return typeof v === "string" ? v.trim().slice(0, max) : ""; };

/** Who may review what: registered for the course / event, had a completed or confirmed booking, or got a quotation from the vendor. */
async function eligible(userId: string, type: string, id: string): Promise<{ ok: boolean; owner: string | null }> {
  const n = Number(id) || 0;
  switch (type) {
    case "course": {
      const r = await queryOne<{ owner: string | null; ok: boolean }>(`SELECT t.user_id AS owner, EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id=$1 AND e.item_type='training' AND e.item_id=t.id AND e.status='confirmed') AS ok FROM trainings t WHERE t.id=$2`, [userId, n]);
      return { ok: !!r?.ok, owner: r?.owner ?? null };
    }
    case "event": {
      const r = await queryOne<{ owner: string | null; ok: boolean }>(`SELECT e.user_id AS owner, EXISTS (SELECT 1 FROM enrollments x WHERE x.user_id=$1 AND x.item_type='event' AND x.item_id=e.id AND x.status='confirmed') AND e.starts_at < now() AS ok FROM events e WHERE e.id=$2`, [userId, n]);
      return { ok: !!r?.ok, owner: r?.owner ?? null };
    }
    case "service": {
      const r = await queryOne<{ owner: string; ok: boolean }>(`SELECT s.user_id AS owner, EXISTS (SELECT 1 FROM bookings b WHERE b.user_id=$1 AND b.service_id=s.id AND b.status IN ('confirmed','completed')) AS ok FROM services s WHERE s.id=$2`, [userId, n]);
      return { ok: !!r?.ok, owner: r?.owner ?? null };
    }
    case "vendor": {
      const ok = await queryOne(`SELECT 1 FROM requirement_quotes q JOIN purchase_requirements r ON r.id=q.requirement_id WHERE q.vendor_id=$2 AND r.user_id=$1
                                 UNION SELECT 1 FROM enquiries e WHERE e.user_id=$1 AND e.to_user_id=$2`, [userId, id]);
      return { ok: !!ok, owner: id };
    }
  }
  return { ok: false, owner: null };
}

export async function saveReview(fd: FormData) {
  const u = await requireUser();
  const type = str(fd, "type", 20), id = str(fd, "id", 64);
  const rating = Math.min(5, Math.max(1, Number(fd.get("rating")) || 5));
  const comment = str(fd, "comment");
  const back = str(fd, "back", 300);
  const to = back.startsWith("/dashboard") ? back : "/dashboard";
  const e = await eligible(u.id, type, id);
  if (!e.ok || e.owner === u.id) redirect(`${to}${to.includes("?") ? "&" : "?"}error=${encodeURIComponent("You can review this once you've used it.")}`);
  if (comment) {
    const m = await moderate(comment, "review", u.id);
    if (m.status !== "ok") redirect(`${to}${to.includes("?") ? "&" : "?"}error=${encodeURIComponent(`Review not posted: ${m.reason ?? "please edit it"}.`)}`);
  }
  const fresh = await query(`INSERT INTO reviews (user_id, target_type, target_id, rating, comment) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (user_id, target_type, target_id) DO UPDATE SET rating=EXCLUDED.rating, comment=EXCLUDED.comment, created_at=now() RETURNING (xmax = 0) AS inserted`, [u.id, type, id, rating, comment || null]);
  if (type === "vendor") {
    await query(`UPDATE vendor_listings SET rating=(SELECT round(avg(rating)::numeric,1) FROM reviews WHERE target_type='vendor' AND target_id=$1) WHERE user_id=$1`, [id]);
  }
  if (e.owner && fresh.length) await notify(e.owner, "review", `${u.name} rated you ${"★".repeat(rating)}`, comment.slice(0, 120) || null, back);
  revalidatePath(to.split("?")[0]);
  redirect(`${to}${to.includes("?") ? "&" : "?"}ok=${encodeURIComponent("Thanks for your review.")}`);
}

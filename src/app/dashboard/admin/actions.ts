"use server";
import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { notify } from "@/lib/notify";
import { requireAdmin } from "@/lib/admin";
import { audit } from "@/lib/audit";

function s(fd: FormData, key: string, max = 500): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function req(fd: FormData, key: string, max = 500): string {
  const v = s(fd, key, max);
  if (!v) throw new Error(`${key} is required`);
  return v;
}
function url(fd: FormData, key = "link"): string | null {
  const v = s(fd, key, 500);
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    throw new Error("Link must be a full web address starting with https://");
  }
}
function id(fd: FormData): number {
  const v = parseInt(s(fd, "id", 12), 10);
  if (!Number.isInteger(v) || v <= 0) throw new Error("Invalid id");
  return v;
}
function credits(fd: FormData): number | null {
  const v = Number(s(fd, "cme_credits", 8));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 999) : null;
}
const done = (tab: string) => revalidatePath("/dashboard/admin") || revalidatePath(`/dashboard/${tab}`);

export async function addTraining(fd: FormData) {
  const admin = await requireAdmin();
  await audit(admin, "publish_course", s(fd, "title", 160));
  await query(
    `INSERT INTO trainings (title, provider, audience, format, duration, certification, price, description, link, cme_credits)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [req(fd, "title", 160), req(fd, "provider", 160), req(fd, "audience", 30), req(fd, "format", 20), req(fd, "duration", 60),
     fd.get("certification") === "on", s(fd, "price", 60) || null, req(fd, "description", 2000), url(fd), credits(fd)],
  );
  done("training");
}

export async function addEvent(fd: FormData) {
  const u = await requireAdmin();
  await audit(u, "publish_event", s(fd, "title", 160));
  const when = new Date(req(fd, "starts_at", 40));
  if (Number.isNaN(when.getTime())) throw new Error("Invalid date");
  await query(
    `INSERT INTO events (user_id, title, kind, starts_at, location, organizer, description, link) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [u.id, req(fd, "title", 160), req(fd, "kind", 20), when, req(fd, "location", 120), req(fd, "organizer", 160), req(fd, "description", 2000), url(fd)],
  );
  done("events");
}

const DELETABLE: Record<string, { table: string; path: string }> = {
  training: { table: "trainings", path: "training" },
  course: { table: "trainings", path: "training" },
  service: { table: "services", path: "services" },
  listing: { table: "vendor_listings", path: "vendors" },
  event: { table: "events", path: "events" },
  job: { table: "jobs", path: "jobs" },
  vendor: { table: "vendor_listings", path: "vendors" },
  post: { table: "posts", path: "network" },
  requirement: { table: "purchase_requirements", path: "requirements" },
  offer: { table: "vendor_offers", path: "vendors" },
  free: { table: "free_items", path: "vendors" },
};
const ENROLL_TYPE: Record<string, string> = { training: "training", course: "training", event: "event" };

/** Removes any listing (also used for moderation of user content). */
export async function adminDelete(fd: FormData) {
  const admin = await requireAdmin();
  const kind = s(fd, "kind", 20);
  const target = DELETABLE[kind];
  if (!target) throw new Error("Bad kind");
  const itemId = id(fd);
  await query(`DELETE FROM ${target.table} WHERE id=$1`, [itemId]);
  await audit(admin, "delete", `${kind}:${itemId}`);
  if (kind === "vendor" || kind === "listing") await query(`DELETE FROM enquiries WHERE item_type IN ('quote','demo','enquiry') AND item_id=$1`, [itemId]);
  if (ENROLL_TYPE[kind]) await query(`DELETE FROM enrollments WHERE item_type=$1 AND item_id=$2`, [ENROLL_TYPE[kind], itemId]);
  done(target.path);
}

/** Approves content the Content Moderation AI held for review, and tells the author. */
export async function adminApprove(fd: FormData) {
  const admin = await requireAdmin();
  const target = DELETABLE[s(fd, "kind", 20)];
  if (!target || !["jobs", "vendor_listings", "posts", "events", "purchase_requirements", "vendor_offers", "free_items", "trainings", "services"].includes(target.table)) throw new Error("Bad kind");
  const owner = target.table === "jobs" ? "posted_by" : "user_id";
  const rows = await query<{ uid: string | null }>(`UPDATE ${target.table} SET moderation='ok', mod_reason=NULL WHERE id=$1 RETURNING ${owner} AS uid`, [id(fd)]);
  await audit(admin, "approve", `${s(fd, "kind", 20)}:${id(fd)}`);
  if (rows[0]?.uid) await notify(rows[0].uid, "moderation", "Your post was approved and is now visible", null, `/dashboard/${target.path}`);
  done(target.path);
}

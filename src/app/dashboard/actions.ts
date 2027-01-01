"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { canMessage } from "@/lib/network";
import { overLimit, refund, hasFeature } from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import { EMPLOYER_ROLES, PROVIDER_ROLES_TRAINING } from "@/lib/modules";
import { moderate } from "@/lib/moderation";
import { notify, notifyMany } from "@/lib/notify";
import { candidatesForJob, vendorsForRequirement, marketingTargets, vendorCategories } from "@/lib/matching";

// ───────── helpers ─────────
function s(fd: FormData, key: string, max = 500): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function req(fd: FormData, key: string, max = 500): string {
  const v = s(fd, key, max);
  if (!v) throw new Error(`${key} is required`);
  return v;
}
function n(fd: FormData, key: string, fallback = 0): number {
  const v = Number(s(fd, key, 20));
  return Number.isFinite(v) ? v : fallback;
}
function id(fd: FormData, key = "id"): number {
  const v = parseInt(s(fd, key, 12), 10);
  if (!Number.isInteger(v) || v <= 0) throw new Error("Invalid id");
  return v;
}
/** Where to send the member back to (only paths inside the dashboard). */
function back(fd: FormData, fallback: string) {
  const b = s(fd, "back", 200);
  return b.startsWith("/dashboard") ? b : fallback;
}
const withMsg = (path: string, key: "ok" | "error", msg: string) => `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`;

/** Content Moderation AI gate: blocked content goes back with a message; flagged content is held for review. */
async function screen(text: string, context: string, userId: string, backTo: string) {
  const v = await moderate(text, context, userId);
  if (v.status === "blocked") redirect(withMsg(backTo, "error", `This can't be posted: ${v.reason}. Please edit it and try again.`));
  return { moderation: v.status === "flagged" ? "flagged" : "ok", reason: v.reason };
}
const reviewNote = (m: { moderation: string }) => (m.moderation === "flagged" ? " It's being reviewed before others can see it." : "");

// ───────── Network ─────────
export async function toggleFollow(fd: FormData) {
  const u = await requireUser();
  const target = req(fd, "userId", 64);
  if (target === u.id) return;
  const del = await query(`DELETE FROM follows WHERE follower_id=$1 AND following_id=$2 RETURNING 1`, [u.id, target]);
  if (!del.length) {
    const added = await query(
      `INSERT INTO follows (follower_id, following_id) SELECT $1, id FROM "user" WHERE id=$2 ON CONFLICT DO NOTHING RETURNING 1`,
      [u.id, target],
    );
    if (added.length) await notify(target, "follow", `${u.name} started following you`, u.organization ?? null, "/dashboard/connections?tab=followers");
  }
  revalidatePath("/dashboard/network");
  revalidatePath("/dashboard/connections");
  revalidatePath("/dashboard");
}

export async function sendMessage(fd: FormData) {
  const u = await requireUser();
  const to = req(fd, "to", 64);
  const body = req(fd, "body", 4000);
  const exists = await queryOne(`SELECT 1 FROM "user" WHERE id=$1`, [to]);
  if (!exists || to === u.id) throw new Error("Recipient not found");
  const thread = `/dashboard/network?tab=messages&with=${to}`;
  const allowed = await canMessage(u.id, to);
  if (!allowed.ok) redirect(withMsg(thread, "error", allowed.reason ?? "You can't message this member yet."));
  // Spam control: first messages to people who don't follow you are screened.
  const known = await queryOne(`SELECT 1 FROM follows WHERE follower_id=$1 AND following_id=$2`, [to, u.id]);
  const recent = await queryOne<{ n: number }>(`SELECT count(DISTINCT receiver_id)::int AS n FROM messages WHERE sender_id=$1 AND created_at > now() - interval '1 hour'`, [u.id]);
  if ((recent?.n ?? 0) >= 25) redirect(withMsg(thread, "error", "You've messaged a lot of people in the last hour. Please try again later."));
  if (!known) {
    const m = await screen(body, "private message to someone who doesn't know the sender", u.id, thread);
    if (m.moderation === "flagged") redirect(withMsg(thread, "error", `Message not sent: ${m.reason}.`));
  }
  await query(`INSERT INTO messages (sender_id, receiver_id, body) VALUES ($1,$2,$3)`, [u.id, to, body]);
  const unreadFromMe = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM messages WHERE sender_id=$1 AND receiver_id=$2 AND NOT read`, [u.id, to]);
  if ((unreadFromMe?.n ?? 0) <= 1) await notify(to, "message", `New message from ${u.name}`, body.slice(0, 120), `/dashboard/network?tab=messages&with=${u.id}`);
  revalidatePath("/dashboard/network");
}

// ───────── Jobs ─────────
export async function toggleJobStatus(fd: FormData) {
  const u = await requireUser();
  await query(`UPDATE jobs SET status = CASE WHEN status='open' THEN 'closed' ELSE 'open' END WHERE id=$1 AND posted_by=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/jobs");
}

export async function postJob(fd: FormData) {
  const u = await requireUser();
  const to = back(fd, "/dashboard/jobs/post");
  if (!EMPLOYER_ROLES.includes(u.role ?? "")) redirect(withMsg("/dashboard/jobs", "error", "Only hospitals, clinics, doctors and recruitment agencies can post jobs."));
  const limit = await overLimit(u.id, "job_posts");
  if (limit) redirect(withMsg(to, "error", limit));
  const title = req(fd, "title", 120);
  const description = req(fd, "description", 3000);
  const m = await screen(`${title}\n${description}\n${s(fd, "salary", 80)}`, "job vacancy", u.id, to);
  const sal = (k: string) => { const v = n(fd, k); return v > 0 ? Math.min(v, 100_000_000) : null; };
  const [job] = await query<{ id: number }>(
    `INSERT INTO jobs (posted_by, title, category, subject, org_name, country, city, specialty, salary, accommodation, experience_min, description, moderation, mod_reason,
                       qualification, employment_type, visa_sponsorship, licensing, salary_min, salary_max)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING id`,
    [u.id, title, req(fd, "category", 30), s(fd, "subject", 60) || null, req(fd, "org_name", 120),
     req(fd, "country", 60), s(fd, "city", 60) || null, s(fd, "specialty", 40) || null, s(fd, "salary", 80) || null,
     fd.get("accommodation") === "on", Math.max(0, n(fd, "experience_min")), description, m.moderation, m.reason,
     s(fd, "qualification", 120) || null, s(fd, "employment_type", 20) || "Full-time", fd.get("visa_sponsorship") === "on", s(fd, "licensing", 120) || null,
     sal("salary_min"), sal("salary_max")],
  );
  // Job Matching AI: tell well-matched members about the new vacancy.
  if (m.moderation === "ok") {
    const full = await queryOne<Parameters<typeof candidatesForJob>[0]>(`SELECT * FROM jobs WHERE id=$1`, [job.id]);
    if (full) {
      const matches = await candidatesForJob(full, 50);
      await notifyMany(matches.filter((c) => c.score >= 55).map((c) => c.id), "job_match",
        `New vacancy that matches you: ${title}`, `${full.org_name} · ${[full.city, full.country].filter(Boolean).join(", ")}`, "/dashboard/jobs/matches");
    }
  }
  revalidatePath("/dashboard/jobs");
  redirect(withMsg("/dashboard/jobs?tab=posted", "ok", `Vacancy published.${reviewNote(m)}`));
}

export async function applyJob(fd: FormData) {
  const u = await requireUser();
  const jobId = id(fd);
  const added = await query(
    `INSERT INTO job_applications (job_id, user_id, cover_note) VALUES ($1,$2,$3) ON CONFLICT (job_id, user_id) DO NOTHING RETURNING 1`,
    [jobId, u.id, s(fd, "cover_note", 2000) || null],
  );
  const job = await queryOne<{ posted_by: string | null; title: string }>(`SELECT posted_by, title FROM jobs WHERE id=$1`, [jobId]);
  if (added.length && job?.posted_by) await notify(job.posted_by, "application", `New application: ${job.title}`, `${u.name}${u.designation ? ` · ${u.designation}` : ""}`, "/dashboard/jobs?tab=posted");
  revalidatePath("/dashboard/jobs");
  revalidatePath("/dashboard/jobs/matches");
}

export async function setApplicationStatus(fd: FormData) {
  const u = await requireUser();
  const status = req(fd, "status", 20);
  if (!["submitted", "shortlisted", "rejected", "hired"].includes(status)) throw new Error("Bad status");
  const rows = await query<{ user_id: string; title: string; org_name: string }>(
    `UPDATE job_applications a SET status=$1 FROM jobs j WHERE a.id=$2 AND a.job_id=j.id AND j.posted_by=$3 RETURNING a.user_id, j.title, j.org_name`,
    [status, id(fd), u.id],
  );
  if (rows[0] && status !== "submitted") {
    await notify(rows[0].user_id, "application_status", `Application ${status}: ${rows[0].title}`, rows[0].org_name, "/dashboard/jobs?tab=applied");
  }
  revalidatePath("/dashboard/jobs");
}

// ───────── Vendors ─────────
export async function addListing(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/vendors?tab=mine";
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const m = await screen(`${title}\n${description}`, "vendor product listing", u.id, to);
  await query(
    `INSERT INTO vendor_listings (user_id, company, category, title, description, price_range, country, rating, moderation, mod_reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,$8,$9)`,
    [u.id, req(fd, "company", 120), req(fd, "category", 60), title, description,
     s(fd, "price_range", 80) || null, s(fd, "country", 60) || null, m.moderation, m.reason],
  );
  revalidatePath("/dashboard/vendors");
  redirect(withMsg(to, "ok", `Listing published.${reviewNote(m)}`));
}

export async function deleteListing(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM vendor_listings WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/vendors");
}

/** Quotation request, product demo request or business enquiry on a marketplace listing. */
export async function createEnquiry(fd: FormData) {
  const u = await requireUser();
  const type = req(fd, "item_type", 20);
  if (!["quote", "demo", "enquiry"].includes(type)) throw new Error("Bad type");
  const meta: Record<string, string> = {};
  for (const k of ["budget", "quantity", "preferred_date"]) {
    const v = s(fd, k, 120);
    if (v) meta[k] = v;
  }
  const itemId = id(fd, "item_id");
  const l = await queryOne<{ user_id: string | null; title: string }>(`SELECT user_id, title FROM vendor_listings WHERE id=$1`, [itemId]);
  if (!l) throw new Error("Listing not found");
  // Qualified enquiry charges: when the admin turns them on, the vendor unlocks the buyer's contact details by paying (or via a plan).
  const st = await getSettings();
  const unlocked = !st.paid.enquiry_unlock || !l.user_id || (await hasFeature(l.user_id, "enquiries_included"));
  await query(`INSERT INTO enquiries (user_id, item_type, item_id, details, meta, to_user_id, unlocked) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [u.id, type, itemId, s(fd, "details", 3000) || null, JSON.stringify(meta), l.user_id, unlocked]);
  const label = { quote: "Quotation request", demo: "Demo request", enquiry: "Business enquiry" }[type];
  if (l.user_id) await notify(l.user_id, "enquiry", `${label}: ${l.title}`, `${u.organization ?? u.name}${unlocked ? ` · ${u.name}` : " · unlock to see contact details"}`, "/dashboard/vendors?tab=mine");
  revalidatePath("/dashboard/vendors");
}

// ───────── Enrolments: training (CME) | event ─────────
/** Free registration / cancellation. Paid courses and events go through checkout (PayButton). */
export async function toggleEnrollment(fd: FormData) {
  const u = await requireUser();
  const type = req(fd, "item_type", 20);
  if (!["training", "event"].includes(type)) throw new Error("Bad type");
  const itemId = id(fd, "item_id");
  const table = type === "training" ? "trainings" : "events";
  const item = await queryOne<{ user_id: string | null; title: string; fee_paise: number; cap: number | null }>(
    `SELECT user_id, title, fee_paise, ${type === "training" ? "seats" : "capacity"} AS cap FROM ${table} WHERE id=$1`, [itemId]);
  if (!item) throw new Error("Not found");
  const path = type === "training" ? "/dashboard/training" : "/dashboard/events";
  const existing = await queryOne<{ status: string; payment_id: number | null }>(`SELECT status, payment_id FROM enrollments WHERE user_id=$1 AND item_type=$2 AND item_id=$3`, [u.id, type, itemId]);
  if (existing?.status === "confirmed") {
    if (existing.payment_id) redirect(withMsg(path, "error", "Paid registrations can be cancelled by the organiser or our support team, who will arrange the refund."));
    await query(`DELETE FROM enrollments WHERE user_id=$1 AND item_type=$2 AND item_id=$3`, [u.id, type, itemId]);
  } else {
    if (item.fee_paise > 0) redirect(withMsg(path, "error", "This one is paid — use the Pay button to register."));
    if (item.cap) {
      const n = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM enrollments WHERE item_type=$1 AND item_id=$2 AND status='confirmed'`, [type, itemId]);
      if ((n?.n ?? 0) >= item.cap) redirect(withMsg(path, "error", "Sorry, this is full."));
    }
    await query(`INSERT INTO enrollments (user_id, item_type, item_id, status) VALUES ($1,$2,$3,'confirmed') ON CONFLICT (user_id, item_type, item_id) DO UPDATE SET status='confirmed'`, [u.id, type, itemId]);
    if (item.user_id && item.user_id !== u.id) await notify(item.user_id, type === "event" ? "event_rsvp" : "registration", `${u.name} registered for ${item.title}`, u.organization ?? null, `${path}?tab=mine`);
  }
  revalidatePath(path);
  revalidatePath("/dashboard");
}

/** Organisers mark who attended (participant management). */
export async function toggleAttendance(fd: FormData) {
  const u = await requireUser();
  const enrollmentId = id(fd);
  await query(`UPDATE enrollments e SET attended = NOT attended
               WHERE e.id=$1 AND ((e.item_type='event' AND EXISTS (SELECT 1 FROM events x WHERE x.id=e.item_id AND x.user_id=$2))
                               OR (e.item_type='training' AND EXISTS (SELECT 1 FROM trainings x WHERE x.id=e.item_id AND x.user_id=$2)))`, [enrollmentId, u.id]);
  revalidatePath("/dashboard/events");
  revalidatePath("/dashboard/training");
}

/** Organisers can cancel a registration; paid ones are refunded in full. */
export async function cancelRegistration(fd: FormData) {
  const u = await requireUser();
  const enrollmentId = id(fd);
  const e = await queryOne<{ id: number; user_id: string; payment_id: number | null; item_type: string }>(
    `SELECT e.id, e.user_id, e.payment_id, e.item_type FROM enrollments e
     WHERE e.id=$1 AND ((e.item_type='event' AND EXISTS (SELECT 1 FROM events x WHERE x.id=e.item_id AND x.user_id=$2))
                     OR (e.item_type='training' AND EXISTS (SELECT 1 FROM trainings x WHERE x.id=e.item_id AND x.user_id=$2)))`, [enrollmentId, u.id]);
  if (!e) return;
  const path = e.item_type === "event" ? "/dashboard/events?tab=mine" : "/dashboard/training?tab=mine";
  if (e.payment_id) {
    const p = await queryOne<{ amount_paise: number; refunded_paise: number; status: string }>(`SELECT amount_paise, refunded_paise, status FROM payments WHERE id=$1`, [e.payment_id]);
    if (p && p.status === "paid") {
      try { await refund(e.payment_id, p.amount_paise - p.refunded_paise, "Cancelled by the organiser"); }
      catch (err) { redirect(withMsg(path, "error", `Refund failed: ${(err as Error).message}`)); }
    }
  }
  await query(`UPDATE enrollments SET status='cancelled' WHERE id=$1`, [e.id]);
  await notify(e.user_id, "registration", "Your registration was cancelled by the organiser", e.payment_id ? "A full refund has been issued." : null, e.item_type === "event" ? "/dashboard/events?tab=registered" : "/dashboard/training?tab=registered");
  revalidatePath(path.split("?")[0]);
}

// ───────── Courses (training centres, hospitals, colleges, consultants) ─────────
export async function publishCourse(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/training?tab=mine";
  if (!PROVIDER_ROLES_TRAINING.includes(u.role ?? "")) redirect(withMsg("/dashboard/training", "error", "Courses are published by training centres, hospitals, colleges and professionals."));
  const title = req(fd, "title", 160);
  const description = req(fd, "description", 3000);
  const m = await screen(`${title}\n${description}`, "course listing", u.id, to);
  const fee = Math.max(0, Math.round(Number(s(fd, "fee", 12)) * 100) || 0);
  const credits = Number(s(fd, "cme_credits", 8));
  await query(
    `INSERT INTO trainings (user_id, title, provider, audience, format, duration, certification, price, description, link, cme_credits, fee_paise, seats, starts_on, moderation, mod_reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [u.id, title, req(fd, "provider", 160), req(fd, "audience", 30), req(fd, "format", 20), req(fd, "duration", 60), fd.get("certification") === "on",
     fee ? null : "Free", description, safeUrl(s(fd, "link", 300)), Number.isFinite(credits) && credits > 0 ? Math.min(credits, 999) : null,
     Math.min(fee, 100_000_00), n(fd, "seats") > 0 ? n(fd, "seats") : null, s(fd, "starts_on", 10) || null, m.moderation, m.reason]);
  revalidatePath("/dashboard/training");
  redirect(withMsg(to, "ok", `Course published.${reviewNote(m)}`));
}

export async function deleteCourse(fd: FormData) {
  const u = await requireUser();
  const paid = await queryOne(`SELECT 1 FROM enrollments WHERE item_type='training' AND item_id=$1 AND payment_id IS NOT NULL AND status='confirmed'`, [id(fd)]);
  if (paid) redirect(withMsg("/dashboard/training?tab=mine", "error", "This course has paid registrations. Cancel and refund them first."));
  await query(`DELETE FROM trainings WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/training");
}

// ───────── Events ─────────
export async function hostEvent(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/events?tab=mine";
  const when = new Date(req(fd, "starts_at", 30));
  if (Number.isNaN(when.getTime())) redirect(withMsg(to, "error", "Please choose a valid date and time."));
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const fee = Math.max(0, Math.round(Number(s(fd, "fee", 12)) * 100) || 0);
  const m = await screen(`${title}\n${description}`, "event listing", u.id, to);
  await query(`INSERT INTO events (user_id, title, kind, starts_at, location, organizer, description, moderation, mod_reason, fee_paise, capacity, link) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [u.id, title, req(fd, "kind", 30), when, req(fd, "location", 120), req(fd, "organizer", 120), description, m.moderation, m.reason, Math.min(fee, 100_000_00), n(fd, "capacity") > 0 ? n(fd, "capacity") : null, safeUrl(s(fd, "link", 300))]);
  revalidatePath("/dashboard/events");
  redirect(withMsg(to, "ok", `Event published.${reviewNote(m)}`));
}

function safeUrl(v: string): string | null {
  if (!v) return null;
  try { const x = new URL(v); return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : null; } catch { return null; }
}

// ───────── Hospital purchase requirements & quotations (Vendor Matching AI) ─────────
export async function postRequirement(fd: FormData) {
  const u = await requireUser();
  if (!["doctor", "hospital"].includes(u.role ?? "")) redirect(withMsg("/dashboard/requirements", "error", "Purchase requirements are posted by hospitals, clinics and doctors."));
  const to = "/dashboard/requirements";
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const category = req(fd, "category", 60);
  const m = await screen(`${title}\n${description}`, "hospital purchase requirement", u.id, to);
  const location = s(fd, "location", 120) || [u.city, u.country].filter(Boolean).join(", ") || null;
  await query(
    `INSERT INTO purchase_requirements (user_id, title, category, description, quantity, budget, needed_by, location, moderation, mod_reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [u.id, title, category, description, s(fd, "quantity", 60) || null, s(fd, "budget", 80) || null, s(fd, "needed_by", 10) || null, location, m.moderation, m.reason],
  );
  let reached = 0;
  if (m.moderation === "ok") {
    const vendors = await vendorsForRequirement({ title, category, description, location, user_id: u.id }, 25);
    const ids = vendors.map((v) => v.user_id).filter(Boolean) as string[];
    // Vendors whose profile category matches, even without a listing yet.
    const byProfile = await query<{ id: string }>(`SELECT id FROM "user" WHERE role='vendor' AND "vendorCategory"=$1 AND id <> $2 LIMIT 50`, [category, u.id]);
    const all = [...new Set([...ids, ...byProfile.map((r) => r.id)])];
    reached = all.length;
    await notifyMany(all, "requirement_match", `A hospital needs: ${title}`, `${u.organization ?? u.name}${location ? ` · ${location}` : ""} · ${category}`, "/dashboard/requirements");
  }
  revalidatePath("/dashboard/requirements");
  redirect(withMsg(to, "ok", m.moderation === "flagged" ? `Requirement saved.${reviewNote(m)}` : `Requirement posted. ${reached} matching supplier${reached === 1 ? "" : "s"} notified.`));
}

export async function closeRequirement(fd: FormData) {
  const u = await requireUser();
  await query(`UPDATE purchase_requirements SET status = CASE WHEN status='open' THEN 'closed' ELSE 'open' END WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/requirements");
}

export async function submitQuote(fd: FormData) {
  const u = await requireUser();
  const quoteLimit = await overLimit(u.id, "quotes");
  if (quoteLimit) redirect(withMsg("/dashboard/requirements", "error", quoteLimit));
  const reqId = id(fd, "requirement_id");
  const to = "/dashboard/requirements?tab=quotes";
  const r = await queryOne<{ user_id: string; title: string; status: string }>(`SELECT user_id, title, status FROM purchase_requirements WHERE id=$1 AND moderation='ok'`, [reqId]);
  if (!r || r.status !== "open") redirect(withMsg("/dashboard/requirements", "error", "This requirement is no longer open."));
  if (r.user_id === u.id) redirect(withMsg("/dashboard/requirements", "error", "You can't quote on your own requirement."));
  const message = s(fd, "message", 2000);
  const price = req(fd, "price", 80);
  const m = await screen(`${price}\n${message}`, "vendor quotation to a hospital", u.id, "/dashboard/requirements");
  if (m.moderation === "flagged") redirect(withMsg("/dashboard/requirements", "error", `Quotation not sent: ${m.reason}.`));
  await query(
    `INSERT INTO requirement_quotes (requirement_id, vendor_id, price, delivery, message) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (requirement_id, vendor_id) DO UPDATE SET price=EXCLUDED.price, delivery=EXCLUDED.delivery, message=EXCLUDED.message, status='submitted', created_at=now()`,
    [reqId, u.id, price, s(fd, "delivery", 120) || null, message || null],
  );
  await notify(r.user_id, "quotation", `New quotation for “${r.title}”`, `${u.organization ?? u.name} · ${price}`, "/dashboard/requirements?tab=mine");
  revalidatePath("/dashboard/requirements");
  redirect(withMsg(to, "ok", "Quotation sent to the buyer."));
}

export async function setQuoteStatus(fd: FormData) {
  const u = await requireUser();
  const status = req(fd, "status", 20);
  if (!["shortlisted", "accepted", "declined"].includes(status)) throw new Error("Bad status");
  const rows = await query<{ vendor_id: string; title: string }>(
    `UPDATE requirement_quotes q SET status=$1 FROM purchase_requirements r
     WHERE q.id=$2 AND q.requirement_id=r.id AND r.user_id=$3 RETURNING q.vendor_id, r.title`,
    [status, id(fd), u.id],
  );
  if (rows[0]) await notify(rows[0].vendor_id, "quotation_status", `Your quotation was ${status}: ${rows[0].title}`, u.organization ?? u.name, "/dashboard/requirements?tab=quotes");
  revalidatePath("/dashboard/requirements");
}

// ───────── Vendor offers & free items ─────────
export async function addOffer(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/vendor/offers";
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const m = await screen(`${title}\n${description}\n${s(fd, "discount", 60)}`, "vendor offer to hospitals", u.id, to);
  let link = s(fd, "link", 300) || null;
  if (link && !/^https?:\/\//i.test(link)) link = null;
  await query(
    `INSERT INTO vendor_offers (user_id, title, category, description, discount, valid_until, link, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [u.id, title, req(fd, "category", 60), description, s(fd, "discount", 60) || null, s(fd, "valid_until", 10) || null, link, m.moderation, m.reason],
  );
  revalidatePath("/dashboard/vendor/offers");
  revalidatePath("/dashboard/vendors");
  redirect(withMsg(to, "ok", `Offer published.${reviewNote(m)}`));
}

export async function deleteOffer(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM vendor_offers WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/vendor/offers");
}

export async function addFreeItem(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/vendor/free";
  const title = req(fd, "title", 140);
  const description = req(fd, "description", 2000);
  const m = await screen(`${title}\n${description}`, "free item offered to hospitals", u.id, to);
  await query(
    `INSERT INTO free_items (user_id, title, category, description, quantity, location, moderation, mod_reason) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [u.id, title, req(fd, "category", 60), description, Math.max(1, Math.min(10000, n(fd, "quantity", 1))), s(fd, "location", 120) || null, m.moderation, m.reason],
  );
  revalidatePath("/dashboard/vendor/free");
  revalidatePath("/dashboard/vendors");
  redirect(withMsg(to, "ok", `Free item listed.${reviewNote(m)}`));
}

export async function deleteFreeItem(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM free_items WHERE id=$1 AND user_id=$2`, [id(fd), u.id]);
  revalidatePath("/dashboard/vendor/free");
}

export async function claimFreeItem(fd: FormData) {
  const u = await requireUser();
  const itemId = id(fd);
  const item = await queryOne<{ user_id: string; title: string }>(`SELECT user_id, title FROM free_items WHERE id=$1 AND moderation='ok'`, [itemId]);
  if (!item || item.user_id === u.id) return;
  const added = await query(`INSERT INTO free_item_claims (item_id, user_id, message) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING 1`, [itemId, u.id, s(fd, "message", 500) || null]);
  if (added.length) await notify(item.user_id, "free_item_claim", `${u.organization ?? u.name} requested “${item.title}”`, s(fd, "message", 120), "/dashboard/vendor/free");
  revalidatePath("/dashboard/vendors");
}

export async function setClaimStatus(fd: FormData) {
  const u = await requireUser();
  const status = req(fd, "status", 20);
  if (!["approved", "declined"].includes(status)) throw new Error("Bad status");
  const rows = await query<{ user_id: string; title: string }>(
    `UPDATE free_item_claims c SET status=$1 FROM free_items i WHERE c.id=$2 AND c.item_id=i.id AND i.user_id=$3 RETURNING c.user_id, i.title`,
    [status, id(fd), u.id],
  );
  if (rows[0]) await notify(rows[0].user_id, "free_item_status", `Your request was ${status}: ${rows[0].title}`, u.organization ?? u.name, "/dashboard/vendors?tab=free");
  revalidatePath("/dashboard/vendor/free");
}

// ───────── Marketing AI ─────────
export async function promoteOffer(fd: FormData) {
  const u = await requireUser();
  const to = "/dashboard/vendor/marketing";
  const offerId = id(fd, "offer_id");
  const offer = await queryOne<{ id: number; title: string; discount: string | null; moderation: string }>(`SELECT id, title, discount, moderation FROM vendor_offers WHERE id=$1 AND user_id=$2`, [offerId, u.id]);
  if (!offer) redirect(withMsg(to, "error", "Choose one of your offers."));
  if (offer.moderation !== "ok") redirect(withMsg(to, "error", "This offer is still being reviewed."));
  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM vendor_promotions WHERE user_id=$1 AND created_at > now() - interval '24 hours'`, [u.id]);
  if ((recent?.n ?? 0) >= 1) redirect(withMsg(to, "error", "You can promote once every 24 hours, so hospitals aren't flooded."));
  const cats = await vendorCategories(u.id, u.vendorCategory);
  const targets = await marketingTargets(u.id, cats, 50);
  await notifyMany(targets.map((t) => t.id), "offer", `${u.organization ?? u.name}: ${offer.title}`, offer.discount ?? "New offer for hospitals", "/dashboard/vendors?tab=offers");
  await query(`INSERT INTO vendor_promotions (user_id, offer_id, reached) VALUES ($1,$2,$3)`, [u.id, offer.id, targets.length]);
  redirect(withMsg(to, "ok", `Offer sent to ${targets.length} matching hospital${targets.length === 1 ? "" : "s"}.`));
}

// ───────── Notifications ─────────
export async function markNotificationsRead() {
  const u = await requireUser();
  await query(`UPDATE notifications SET read=true WHERE user_id=$1 AND NOT read`, [u.id]);
  revalidatePath("/dashboard", "layout");
}


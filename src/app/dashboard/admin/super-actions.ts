"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { audit } from "@/lib/audit";
import { notify, notifyMany } from "@/lib/notify";
import { refund, FEATURE_KEYS } from "@/lib/payments";
import { DEFAULTS, getSettings, saveSetting, type Settings } from "@/lib/settings";
import { MEMBER_TYPES } from "@/lib/modules";
import { sendEmail } from "@/lib/outbound";

const s = (fd: FormData, k: string, max = 500) => { const v = fd.get(k); return typeof v === "string" ? v.trim().slice(0, max) : ""; };
const num = (fd: FormData, k: string) => { const v = Number(s(fd, k, 20)); return Number.isFinite(v) ? v : 0; };
const paise = (fd: FormData, k: string) => Math.max(0, Math.round(num(fd, k) * 100));
const done = (tab: string, msg: string, kind: "ok" | "error" = "ok") => {
  revalidatePath("/dashboard/admin");
  redirect(`/dashboard/admin?tab=${tab}&${kind}=${encodeURIComponent(msg)}`);
};

// ───────── Members ─────────
export async function setMemberFlag(fd: FormData) {
  const admin = await requireAdmin();
  const uid = s(fd, "userId", 64);
  const flag = s(fd, "flag", 20);
  if (!["verified", "suspended"].includes(flag)) throw new Error("Bad flag");
  const value = s(fd, "value", 5) === "true";
  const row = await queryOne<{ email: string }>(`UPDATE "user" SET ${flag}=$2 WHERE id=$1 RETURNING email`, [uid, value]);
  if (!row) return done("members", "Member not found.", "error");
  if (flag === "suspended" && value) await query(`DELETE FROM session WHERE "userId"=$1`, [uid]); // signs them out everywhere
  if (flag === "verified") await notify(uid, "verification", value ? "Your account is now verified ✓" : "Your verified badge was removed", null, "/dashboard/verification");
  await audit(admin, `${flag}:${value}`, `user:${uid}`, { email: row.email });
  done("members", `${row.email}: ${flag} ${value ? "on" : "off"}.`);
}

export async function changeMemberRole(fd: FormData) {
  const admin = await requireAdmin();
  const uid = s(fd, "userId", 64);
  const type = s(fd, "memberType", 80);
  const m = MEMBER_TYPES.find((x) => x.value === type);
  if (!m) return done("members", "Choose a category.", "error");
  await query(`UPDATE "user" SET role=$2, "memberType"=$3 WHERE id=$1`, [uid, m.role, m.value]);
  await audit(admin, "change_category", `user:${uid}`, { memberType: m.value, role: m.role });
  done("members", "Category updated.");
}

// ───────── Verification ─────────
export async function reviewVerification(fd: FormData) {
  const admin = await requireAdmin();
  const id = Number(s(fd, "id", 12)) || 0;
  const approve = s(fd, "decision", 10) === "approve";
  const note = s(fd, "note", 500) || null;
  const r = await queryOne<{ user_id: string }>(`UPDATE verification_requests SET status=$2, admin_note=$3, reviewed_at=now() WHERE id=$1 AND status='pending' RETURNING user_id`,
    [id, approve ? "approved" : "rejected", note]);
  if (!r) return done("verification", "Already reviewed.", "error");
  if (approve) await query(`UPDATE "user" SET verified=true WHERE id=$1`, [r.user_id]);
  await notify(r.user_id, "verification", approve ? "You're verified ✓" : "We couldn't verify your account", approve ? "The verified tick now shows on your profile." : note ?? "Please check the details and submit again.", "/dashboard/verification");
  await audit(admin, approve ? "verification_approved" : "verification_rejected", `user:${r.user_id}`, { request: id, note });
  done("verification", approve ? "Verified." : "Rejected.");
}

// ───────── Reports ─────────
export async function resolveReport(fd: FormData) {
  const admin = await requireAdmin();
  const id = Number(s(fd, "id", 12)) || 0;
  const action = s(fd, "action", 20);
  const r = await queryOne<{ target_type: string; target_id: string }>(`SELECT target_type, target_id FROM reports WHERE id=$1`, [id]);
  if (!r) return done("reports", "Report not found.", "error");
  if (action === "remove") {
    const table: Record<string, string> = { post: "posts", comment: "post_comments", job: "jobs", listing: "vendor_listings", event: "events", course: "trainings", service: "services" };
    if (table[r.target_type]) await query(`DELETE FROM ${table[r.target_type]} WHERE id=$1`, [Number(r.target_id) || 0]);
  }
  if (action === "suspend" && r.target_type === "user") {
    await query(`UPDATE "user" SET suspended=true WHERE id=$1`, [r.target_id]);
    await query(`DELETE FROM session WHERE "userId"=$1`, [r.target_id]);
  }
  // Close every open report about the same thing.
  await query(`UPDATE reports SET status=$3, resolved_at=now() WHERE target_type=$1 AND target_id=$2 AND status='open'`, [r.target_type, r.target_id, action === "dismiss" ? "dismissed" : "actioned"]);
  await audit(admin, `report_${action}`, `${r.target_type}:${r.target_id}`, { report: id });
  done("reports", action === "dismiss" ? "Dismissed." : "Done.");
}

// ───────── Ads ─────────
export async function reviewAd(fd: FormData) {
  const admin = await requireAdmin();
  const id = Number(s(fd, "id", 12)) || 0;
  const approve = s(fd, "decision", 10) === "approve";
  const ad = await queryOne<{ user_id: string; title: string; days: number }>(`SELECT user_id, title, days FROM ads WHERE id=$1 AND status='pending_review'`, [id]);
  if (!ad) return done("ads", "Already reviewed.", "error");
  if (approve) {
    await query(`UPDATE ads SET status='active', starts_at=now(), ends_at=now() + make_interval(days => days) WHERE id=$1`, [id]);
    await notify(ad.user_id, "payment", `Your advert is live: ${ad.title}`, `It runs for ${ad.days} days.`, "/dashboard/promote");
  } else {
    await query(`UPDATE ads SET status='rejected' WHERE id=$1`, [id]);
    const p = await queryOne<{ id: number; amount_paise: number; refunded_paise: number }>(`SELECT id, amount_paise, refunded_paise FROM payments WHERE purpose='ad' AND ref_id=$1 AND status='paid'`, [String(id)]);
    if (p) { try { await refund(p.id, p.amount_paise - p.refunded_paise, "Advert not approved"); } catch (e) { return done("ads", `Rejected, but the refund failed: ${(e as Error).message}`, "error"); } }
    await notify(ad.user_id, "payment", `Your advert wasn't approved: ${ad.title}`, s(fd, "note", 300) || (p ? "You've been refunded in full." : null), "/dashboard/promote");
  }
  await audit(admin, approve ? "ad_approved" : "ad_rejected", `ad:${id}`);
  done("ads", approve ? "Advert is live." : "Advert rejected.");
}

export async function endAd(fd: FormData) {
  const admin = await requireAdmin();
  const id = Number(s(fd, "id", 12)) || 0;
  await query(`UPDATE ads SET status='ended', ends_at=now() WHERE id=$1`, [id]);
  await audit(admin, "ad_ended", `ad:${id}`);
  done("ads", "Advert stopped.");
}

// ───────── Plans & pricing ─────────
export async function savePlan(fd: FormData) {
  const admin = await requireAdmin();
  const id = Number(s(fd, "id", 12)) || 0;
  const features = fd.getAll("features").map(String).filter((f) => f in FEATURE_KEYS);
  const vals = [s(fd, "name", 80), s(fd, "audience", 20) || "all", paise(fd, "price"), Math.max(1, num(fd, "period_days") || 30), Math.max(0, num(fd, "trial_days")),
    JSON.stringify(features), s(fd, "description", 500) || null, fd.get("recurring") === "on", fd.get("active") === "on"];
  if (!vals[0]) return done("plans", "Give the plan a name.", "error");
  if (id) {
    // A price or period change needs a new Razorpay plan for auto-renewal.
    await query(`UPDATE plans SET name=$2, audience=$3, price_paise=$4, period_days=$5, trial_days=$6, features=$7, description=$8, recurring=$9, active=$10,
                 razorpay_plan_id = CASE WHEN price_paise=$4 AND period_days=$5 THEN razorpay_plan_id END WHERE id=$1`, [id, ...vals]);
  } else {
    await query(`INSERT INTO plans (name, audience, price_paise, period_days, trial_days, features, description, recurring, active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, vals);
  }
  await audit(admin, id ? "plan_updated" : "plan_created", id ? `plan:${id}` : String(vals[0]), { price_paise: vals[2], period_days: vals[3], trial_days: vals[4], features });
  done("plans", "Plan saved.");
}

export async function savePricing(fd: FormData) {
  const admin = await requireAdmin();
  const st = await getSettings();
  const paid: Record<string, boolean> = {};
  for (const k of Object.keys(DEFAULTS.paid)) paid[k] = fd.get(`paid_${k}`) === "on";
  const prices: Record<string, number> = {};
  for (const k of Object.keys(DEFAULTS.prices)) prices[k] = paise(fd, `price_${k}`);
  const commission: Record<string, number> = {};
  for (const k of Object.keys(DEFAULTS.commission_percent)) commission[k] = Math.min(100, Math.max(0, num(fd, `commission_${k}`)));
  const limits: Record<string, number> = {};
  for (const k of Object.keys(DEFAULTS.limits)) limits[k] = Math.max(0, Math.round(num(fd, `limit_${k}`)));
  const features: Record<string, boolean> = {};
  for (const k of Object.keys(DEFAULTS.features)) features[k] = fd.get(`feature_${k}`) === "on";
  const changes: [keyof Settings, unknown][] = [
    ["paid", paid], ["prices", prices], ["commission_percent", commission], ["limits", limits], ["features", features],
    ["featured_days", Math.max(1, Math.round(num(fd, "featured_days")) || 30)], ["urgent_days", Math.max(1, Math.round(num(fd, "urgent_days")) || 14)],
    ["gst", { enabled: fd.get("gst_enabled") === "on", percent: Math.min(28, Math.max(0, num(fd, "gst_percent"))) }],
    ["referral_percent", Math.min(100, Math.max(0, num(fd, "referral_percent")))],
  ];
  for (const [k, v] of changes) await saveSetting(k, v);
  await audit(admin, "pricing_updated", "settings", { before: { paid: st.paid, prices: st.prices, commission: st.commission_percent, gst: st.gst }, after: Object.fromEntries(changes) });
  done("pricing", "Pricing and switches saved.");
}

export async function saveCompany(fd: FormData) {
  const admin = await requireAdmin();
  const company = { legal_name: s(fd, "legal_name", 160), address: s(fd, "address", 500), gstin: s(fd, "gstin", 15).toUpperCase(), state: s(fd, "state", 60), email: s(fd, "email", 120), invoice_prefix: (s(fd, "invoice_prefix", 8) || "HC").toUpperCase().replace(/[^A-Z0-9]/g, "") };
  if (company.gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(company.gstin)) return done("pricing", "GSTIN must be 15 characters.", "error");
  await saveSetting("company", company);
  const nilaa = { headline: s(fd, "nilaa_headline", 120) || DEFAULTS.nilaa_ai.headline, summary: s(fd, "nilaa_summary", 3000), features: s(fd, "nilaa_features", 3000).split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 20), demo_enabled: fd.get("nilaa_demo") === "on" };
  await saveSetting("nilaa_ai", nilaa);
  await audit(admin, "company_updated", "settings", { company, nilaa });
  done("pricing", "Company and Nilaa AI details saved.");
}

export async function saveCoupon(fd: FormData) {
  const admin = await requireAdmin();
  const code = s(fd, "code", 40).toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (!code) return done("coupons", "Enter a code.", "error");
  const pct = Math.min(100, Math.max(0, Math.round(num(fd, "percent_off"))));
  await query(`INSERT INTO coupons (code, percent_off, flat_paise, applies_to, max_uses, valid_until, active) VALUES ($1,$2,$3,$4,$5,$6,true)
               ON CONFLICT (code) DO UPDATE SET percent_off=EXCLUDED.percent_off, flat_paise=EXCLUDED.flat_paise, applies_to=EXCLUDED.applies_to, max_uses=EXCLUDED.max_uses, valid_until=EXCLUDED.valid_until, active=true`,
    [code, pct || null, pct ? null : paise(fd, "flat"), s(fd, "applies_to", 20) || "all", num(fd, "max_uses") > 0 ? Math.round(num(fd, "max_uses")) : null, s(fd, "valid_until", 10) || null]);
  await audit(admin, "coupon_saved", `coupon:${code}`, { percent: pct, flat: paise(fd, "flat") });
  done("coupons", `Coupon ${code} saved.`);
}

export async function toggleCoupon(fd: FormData) {
  const admin = await requireAdmin();
  const code = s(fd, "code", 40);
  await query(`UPDATE coupons SET active = NOT active WHERE code=$1`, [code]);
  await audit(admin, "coupon_toggled", `coupon:${code}`);
  done("coupons", "Updated.");
}

// ───────── Payments ─────────
export async function adminRefund(fd: FormData) {
  const admin = await requireAdmin();
  const id = Number(s(fd, "id", 12)) || 0;
  const amount = paise(fd, "amount");
  try {
    const done_ = await refund(id, amount, s(fd, "reason", 200) || "Refund by HealthConnect");
    await audit(admin, "refund", `payment:${id}`, { amount_paise: done_, reason: s(fd, "reason", 200) });
  } catch (e) {
    return done("payments", `Refund failed: ${(e as Error).message}`, "error");
  }
  done("payments", "Refund issued.");
}

export async function recordSettlement(fd: FormData) {
  const admin = await requireAdmin();
  const payee = s(fd, "payee", 64);
  const due = await query<{ id: number; gross: number; commission: number }>(
    `SELECT id, (base_paise - discount_paise) AS gross, commission_paise AS commission FROM payments WHERE payee_id=$1 AND status='paid' AND settlement_id IS NULL`, [payee]);
  if (!due.length) return done("payments", "Nothing due for this payee.", "error");
  const gross = due.reduce((a, b) => a + b.gross, 0), commission = due.reduce((a, b) => a + b.commission, 0);
  const st = await queryOne<{ id: number }>(`INSERT INTO settlements (payee_id, gross_paise, commission_paise, net_paise, reference, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [payee, gross, commission, gross - commission, s(fd, "reference", 120) || null, admin.email]);
  await query(`UPDATE payments SET settlement_id=$1 WHERE id = ANY($2::int[])`, [st!.id, due.map((d) => d.id)]);
  await notify(payee, "payment", `Settlement of ₹${((gross - commission) / 100).toLocaleString("en-IN")} recorded`, s(fd, "reference", 120) || null, "/dashboard/earnings");
  await audit(admin, "settlement", `user:${payee}`, { gross, commission, payments: due.length });
  done("payments", "Settlement recorded.");
}

// ───────── Broadcast ─────────
export async function broadcast(fd: FormData) {
  const admin = await requireAdmin();
  const title = s(fd, "title", 160), body = s(fd, "body", 500);
  if (!title) return done("notify", "Add a title.", "error");
  const role = s(fd, "role", 20);
  const verifiedOnly = fd.get("verified") === "on";
  const ids = await query<{ id: string; email: string; name: string; notifyEmail: boolean }>(
    `SELECT id, email, name, "notifyEmail" FROM "user" WHERE NOT suspended ${role ? "AND role=$1" : ""} ${verifiedOnly ? "AND verified" : ""} LIMIT 50000`, role ? [role] : []);
  for (let i = 0; i < ids.length; i += 200) await notifyMany(ids.slice(i, i + 200).map((x) => x.id), "broadcast", title, body || null, s(fd, "link", 200) || null);
  let emailed = 0;
  if (fd.get("email") === "on") {
    for (const u of ids.filter((x) => x.notifyEmail).slice(0, 2000)) { if (await sendEmail(u.email, title, `${body}\n\n— HealthConnect`, u.id)) emailed++; }
  }
  await audit(admin, "broadcast", role || "all", { title, recipients: ids.length, emailed });
  done("notify", `Sent to ${ids.length} member${ids.length === 1 ? "" : "s"}${emailed ? `, ${emailed} by email` : ""}.`);
}

import "server-only";
import { query, queryOne } from "./db";
import { getSettings, rupees } from "./settings";
import { notify } from "./notify";
import {
  razorpayEnabled, razorpayKeyId, createOrder, refundPayment, createPlan, createSubscription,
} from "./razorpay";

/**
 * All money flows through here. Prices are always decided on the server from the database and admin settings,
 * never taken from the browser. A payment row is created first; Razorpay confirms it (checkout signature or webhook);
 * `markPaid` then fulfils it exactly once.
 */
export type Purpose = "plan" | "featured_job" | "urgent_job" | "ad" | "enquiry" | "course" | "event" | "booking";
export const PURPOSES: Purpose[] = ["plan", "featured_job", "urgent_job", "ad", "enquiry", "course", "event", "booking"];
export const PURPOSE_LABEL: Record<Purpose, string> = {
  plan: "Membership plan", featured_job: "Featured job", urgent_job: "Urgent job", ad: "Advertisement", enquiry: "Business enquiry",
  course: "Course registration", event: "Event ticket", booking: "Consultation booking",
};
type Buyer = { id: string; name: string; role?: string | null; referredBy?: string | null };

type Quote = { description: string; basePaise: number; payeeId: string | null; free?: boolean; error?: string };

/** What the member is buying and its price before coupon / GST. Also checks they're allowed to buy it. */
async function quote(u: Buyer, purpose: Purpose, refId: string): Promise<Quote> {
  const s = await getSettings();
  const id = Number(refId) || 0;
  const no = (error: string): Quote => ({ description: "", basePaise: 0, payeeId: null, error });
  switch (purpose) {
    case "plan": {
      const p = await queryOne<{ name: string; price_paise: number; audience: string; active: boolean; period_days: number }>(`SELECT * FROM plans WHERE id=$1`, [id]);
      if (!p || !p.active) return no("This plan isn't available.");
      if (p.audience !== "all" && p.audience !== "nilaa" && p.audience !== u.role) return no("This plan isn't for your account type.");
      return { description: `${p.name} (${p.period_days} days)`, basePaise: p.price_paise, payeeId: null };
    }
    case "featured_job":
    case "urgent_job": {
      const j = await queryOne<{ title: string }>(`SELECT title FROM jobs WHERE id=$1 AND posted_by=$2`, [id, u.id]);
      if (!j) return no("Job not found.");
      const days = purpose === "featured_job" ? s.featured_days : s.urgent_days;
      const included = purpose === "featured_job" && (await hasFeature(u.id, "featured_jobs"));
      return { description: `${purpose === "featured_job" ? "Featured" : "Urgent"} job for ${days} days: ${j.title}`, basePaise: s.paid[purpose] && !included ? s.prices[purpose] : 0, payeeId: null };
    }
    case "ad": {
      const a = await queryOne<{ title: string; days: number; status: string }>(`SELECT title, days, status FROM ads WHERE id=$1 AND user_id=$2`, [id, u.id]);
      if (!a) return no("Advert not found.");
      if (a.status !== "pending_payment") return no("This advert has already been paid for.");
      return { description: `Advert for ${a.days} days: ${a.title}`, basePaise: s.paid.ads ? s.prices.ad_per_day * a.days : 0, payeeId: null };
    }
    case "enquiry": {
      const e = await queryOne<{ unlocked: boolean }>(`SELECT unlocked FROM enquiries WHERE id=$1 AND to_user_id=$2`, [id, u.id]);
      if (!e) return no("Enquiry not found.");
      if (e.unlocked) return no("You already have this enquiry's contact details.");
      const included = await hasFeature(u.id, "enquiries_included");
      return { description: "Qualified business enquiry (buyer contact details)", basePaise: s.paid.enquiry_unlock && !included ? s.prices.enquiry_unlock : 0, payeeId: null };
    }
    case "course":
    case "event": {
      const table = purpose === "course" ? "trainings" : "events";
      const type = purpose === "course" ? "training" : "event";
      const it = await queryOne<{ title: string; fee_paise: number; user_id: string | null; cap: number | null; taken: number }>(
        `SELECT t.title, t.fee_paise, t.user_id, ${purpose === "course" ? "t.seats" : "t.capacity"} AS cap,
                (SELECT count(*) FROM enrollments e WHERE e.item_type=$2 AND e.item_id=t.id AND e.status='confirmed')::int AS taken
         FROM ${table} t WHERE t.id=$1 AND t.moderation='ok'`, [id, type]);
      if (!it) return no("Not found.");
      if (it.cap && it.taken >= it.cap) return no("Sorry, this is full.");
      const done = await queryOne(`SELECT 1 FROM enrollments WHERE user_id=$1 AND item_type=$2 AND item_id=$3 AND status='confirmed'`, [u.id, type, id]);
      if (done) return no("You're already registered.");
      if (it.user_id === u.id) return no("You can't register for your own listing.");
      return { description: `${purpose === "course" ? "Course" : "Event"}: ${it.title}`, basePaise: it.fee_paise, payeeId: it.user_id };
    }
    case "booking": {
      const b = await queryOne<{ title: string; fee_paise: number; provider: string; status: string }>(
        `SELECT s.title, s.fee_paise, s.user_id AS provider, b.status FROM bookings b JOIN services s ON s.id=b.service_id WHERE b.id=$1 AND b.user_id=$2`, [id, u.id]);
      if (!b) return no("Booking not found.");
      if (b.status !== "pending_payment") return no("This booking doesn't need payment.");
      return { description: `Consultation: ${b.title}`, basePaise: b.fee_paise, payeeId: b.provider };
    }
  }
}

async function couponDiscount(code: string, purpose: Purpose, base: number): Promise<{ paise: number; code: string | null; error?: string }> {
  if (!code) return { paise: 0, code: null };
  const c = await queryOne<{ code: string; percent_off: number | null; flat_paise: number | null; applies_to: string; max_uses: number | null; used: number; valid_until: string | null; active: boolean }>(
    `SELECT * FROM coupons WHERE upper(code)=upper($1)`, [code.trim().slice(0, 40)]);
  if (!c || !c.active) return { paise: 0, code: null, error: "That coupon code isn't valid." };
  if (c.valid_until && new Date(c.valid_until) < new Date(new Date().toDateString())) return { paise: 0, code: null, error: "That coupon has expired." };
  if (c.max_uses && c.used >= c.max_uses) return { paise: 0, code: null, error: "That coupon has been fully used." };
  if (c.applies_to !== "all" && c.applies_to !== purpose) return { paise: 0, code: null, error: "That coupon doesn't apply to this purchase." };
  const off = c.percent_off ? Math.round((base * Math.min(100, c.percent_off)) / 100) : Math.min(base, c.flat_paise ?? 0);
  return { paise: Math.min(base, off), code: c.code };
}

export type Checkout =
  | { kind: "free"; paymentId: number; message: string }
  | { kind: "order"; paymentId: number; orderId: string; amount: number; keyId: string; description: string; name: string }
  | { kind: "subscription"; paymentId: number; subscriptionId: string; keyId: string; description: string; name: string }
  | { kind: "error"; error: string };

/** Starts a purchase: works out the price, records the payment and opens a Razorpay order (or completes it if free). */
export async function startCheckout(u: Buyer, purpose: Purpose, refId: string, couponCode = "", buyerGstin = ""): Promise<Checkout> {
  if (!PURPOSES.includes(purpose)) return { kind: "error", error: "Unknown purchase." };
  const s = await getSettings();
  const q = await quote(u, purpose, refId);
  if (q.error) return { kind: "error", error: q.error };

  // Free trial: first time on a plan with trial days, no payment.
  if (purpose === "plan") {
    const plan = await queryOne<{ trial_days: number; recurring: boolean; price_paise: number; period_days: number; name: string; razorpay_plan_id: string | null }>(`SELECT * FROM plans WHERE id=$1`, [Number(refId)]);
    const before = await queryOne(`SELECT 1 FROM memberships WHERE user_id=$1 AND plan_id=$2`, [u.id, Number(refId)]);
    if (plan && plan.trial_days > 0 && !before) {
      await query(`INSERT INTO memberships (user_id, plan_id, status, ends_at) VALUES ($1,$2,'trial', now() + make_interval(days => $3))`, [u.id, Number(refId), plan.trial_days]);
      await notify(u.id, "payment", `Your ${plan.trial_days}-day free trial of ${plan.name} has started`, null, "/dashboard/billing");
      return { kind: "free", paymentId: 0, message: `Your ${plan.trial_days}-day free trial has started.` };
    }
    // Auto-renewing plans use Razorpay Subscriptions (needs Subscriptions enabled on the Razorpay account).
    if (plan?.recurring && plan.price_paise > 0 && razorpayEnabled() && !couponCode) {
      try {
        let rzpPlan = plan.razorpay_plan_id;
        if (!rzpPlan) {
          const gross = plan.price_paise + (s.gst.enabled ? Math.round((plan.price_paise * s.gst.percent) / 100) : 0);
          rzpPlan = (await createPlan(`HealthConnect ${plan.name}`, gross, plan.period_days)).id;
          await query(`UPDATE plans SET razorpay_plan_id=$1 WHERE id=$2`, [rzpPlan, Number(refId)]);
        }
        const sub = await createSubscription(rzpPlan, { user_id: u.id, plan_id: refId });
        const gst = s.gst.enabled ? Math.round((plan.price_paise * s.gst.percent) / 100) : 0;
        const p = await queryOne<{ id: number }>(
          `INSERT INTO payments (user_id, purpose, ref_id, description, base_paise, gst_paise, amount_paise, razorpay_subscription_id, commission_paise, referrer_id, referral_paise, buyer_gstin)
           VALUES ($1,'plan',$2,$3,$4,$5,$6,$7,$4,$8,$9,$10) RETURNING id`,
          [u.id, refId, `${q.description} · auto-renews`, plan.price_paise, gst, plan.price_paise + gst, sub.id, ...referral(u, plan.price_paise, s), buyerGstin || null]);
        return { kind: "subscription", paymentId: p!.id, subscriptionId: sub.id, keyId: razorpayKeyId(), description: q.description, name: "HealthConnect" };
      } catch (e) {
        console.error("subscription setup failed, falling back to one-time payment", (e as Error).message);
      }
    }
  }

  const c = await couponDiscount(couponCode, purpose, q.basePaise);
  if (c.error) return { kind: "error", error: c.error };
  const net = q.basePaise - c.paise;
  const gst = s.gst.enabled && net > 0 ? Math.round((net * s.gst.percent) / 100) : 0;
  const amount = net + gst;
  const providerItem = purpose === "course" || purpose === "event" || purpose === "booking";
  const commissionOn = providerItem ? s.paid[`${purpose}_commission`] !== false : true;
  const commission = providerItem ? (commissionOn ? Math.round((net * (s.commission_percent[purpose] ?? 0)) / 100) : 0) : net;
  const [referrerId, referralPaise] = referral(u, commission, s);

  const row = await queryOne<{ id: number }>(
    `INSERT INTO payments (user_id, purpose, ref_id, description, base_paise, discount_paise, gst_paise, amount_paise, coupon_code, payee_id, commission_paise, referrer_id, referral_paise, buyer_gstin)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
    [u.id, purpose, refId, q.description, q.basePaise, c.paise, gst, amount, c.code, q.payeeId, commission, referrerId, referralPaise, buyerGstin || null]);
  const paymentId = row!.id;

  if (amount === 0) {
    await markPaid(paymentId, null);
    return { kind: "free", paymentId, message: "Done — no payment needed." };
  }
  if (!razorpayEnabled()) {
    await query(`UPDATE payments SET status='failed' WHERE id=$1`, [paymentId]);
    return { kind: "error", error: "Online payments aren't switched on yet. Please try again later." };
  }
  try {
    const order = await createOrder(amount, `hc_${paymentId}`, { payment_id: String(paymentId), purpose, ref_id: refId });
    await query(`UPDATE payments SET razorpay_order_id=$1 WHERE id=$2`, [order.id, paymentId]);
    return { kind: "order", paymentId, orderId: order.id, amount, keyId: razorpayKeyId(), description: q.description, name: "HealthConnect" };
  } catch (e) {
    await query(`UPDATE payments SET status='failed' WHERE id=$1`, [paymentId]);
    return { kind: "error", error: `Couldn't start the payment: ${(e as Error).message}` };
  }
}

function referral(u: Buyer, platformRevenue: number, s: Awaited<ReturnType<typeof getSettings>>): [string | null, number] {
  if (!u.referredBy || !s.features.referrals || platformRevenue <= 0) return [null, 0];
  return [u.referredBy, Math.round((platformRevenue * s.referral_percent) / 100)];
}

/** Marks a payment paid and fulfils it. Safe to call twice (only the first call does anything). */
export async function markPaid(paymentId: number, razorpayPaymentId: string | null) {
  const s = await getSettings();
  const year = new Date().getFullYear();
  const p = await queryOne<PaymentRow>(
    `UPDATE payments SET status='paid', paid_at=now(), razorpay_payment_id=COALESCE($2, razorpay_payment_id),
            invoice_no = CASE WHEN amount_paise > 0 THEN $3 || '-' || $4 || '-' || lpad(id::text, 6, '0') END
     WHERE id=$1 AND status='created' RETURNING *`,
    [paymentId, razorpayPaymentId, s.company.invoice_prefix || "HC", year]);
  if (!p) return null;
  if (p.coupon_code) await query(`UPDATE coupons SET used = used + 1 WHERE code=$1`, [p.coupon_code]);
  await fulfil(p);
  if (p.user_id && p.amount_paise > 0) await notify(p.user_id, "payment", `Payment received: ${rupees(p.amount_paise)}`, p.description, `/dashboard/billing`);
  return p;
}

export type PaymentRow = {
  id: number; user_id: string | null; purpose: Purpose; ref_id: string | null; description: string; base_paise: number; discount_paise: number;
  gst_paise: number; amount_paise: number; payee_id: string | null; commission_paise: number; status: string; razorpay_order_id: string | null;
  razorpay_payment_id: string | null; razorpay_subscription_id: string | null; refunded_paise: number; invoice_no: string | null; coupon_code: string | null;
  referrer_id: string | null; referral_paise: number; buyer_gstin: string | null; created_at: string; paid_at: string | null;
};

async function fulfil(p: PaymentRow) {
  const s = await getSettings();
  const id = Number(p.ref_id) || 0;
  const uid = p.user_id!;
  switch (p.purpose) {
    case "plan": {
      const plan = await queryOne<{ period_days: number; name: string }>(`SELECT period_days, name FROM plans WHERE id=$1`, [id]);
      if (!plan) return;
      const cur = await queryOne<{ id: number; ends_at: string }>(`SELECT id, ends_at FROM memberships WHERE user_id=$1 AND plan_id=$2 AND ends_at > now() AND status IN ('active','trial') ORDER BY ends_at DESC LIMIT 1`, [uid, id]);
      if (cur) await query(`UPDATE memberships SET status='active', ends_at = ends_at + make_interval(days => $2), razorpay_subscription_id=COALESCE($3, razorpay_subscription_id) WHERE id=$1`, [cur.id, plan.period_days, p.razorpay_subscription_id]);
      else await query(`INSERT INTO memberships (user_id, plan_id, status, ends_at, razorpay_subscription_id) VALUES ($1,$2,'active', now() + make_interval(days => $3), $4)`, [uid, id, plan.period_days, p.razorpay_subscription_id]);
      break;
    }
    case "featured_job":
      await query(`UPDATE jobs SET featured_until = GREATEST(COALESCE(featured_until, now()), now()) + make_interval(days => $2) WHERE id=$1`, [id, s.featured_days]);
      break;
    case "urgent_job":
      await query(`UPDATE jobs SET urgent_until = GREATEST(COALESCE(urgent_until, now()), now()) + make_interval(days => $2) WHERE id=$1`, [id, s.urgent_days]);
      break;
    case "ad":
      await query(`UPDATE ads SET status='pending_review' WHERE id=$1 AND status='pending_payment'`, [id]);
      break;
    case "enquiry":
      await query(`UPDATE enquiries SET unlocked=true WHERE id=$1`, [id]);
      break;
    case "course":
    case "event": {
      const type = p.purpose === "course" ? "training" : "event";
      await query(
        `INSERT INTO enrollments (user_id, item_type, item_id, status, payment_id) VALUES ($1,$2,$3,'confirmed',$4)
         ON CONFLICT (user_id, item_type, item_id) DO UPDATE SET status='confirmed', payment_id=EXCLUDED.payment_id`, [uid, type, id, p.id]);
      if (p.payee_id) {
        const buyer = await queryOne<{ name: string }>(`SELECT name FROM "user" WHERE id=$1`, [uid]);
        await notify(p.payee_id, "registration", `New registration: ${p.description.replace(/^(Course|Event): /, "")}`, `${buyer?.name ?? "A member"}${p.amount_paise ? ` · paid ${rupees(p.amount_paise)}` : ""}`, p.purpose === "course" ? "/dashboard/training?tab=mine" : "/dashboard/events?tab=mine");
      }
      break;
    }
    case "booking": {
      await query(`UPDATE bookings SET status='requested', payment_id=$2 WHERE id=$1 AND status='pending_payment'`, [id, p.id]);
      if (p.payee_id) await notify(p.payee_id, "booking", "New paid consultation booking", p.description, "/dashboard/services?tab=mine");
      break;
    }
  }
}

/** Refunds all or part of a paid payment through Razorpay and reverses what it bought when fully refunded. */
export async function refund(paymentId: number, amountPaise: number, reason: string) {
  const p = await queryOne<PaymentRow>(`SELECT * FROM payments WHERE id=$1`, [paymentId]);
  if (!p || !["paid", "partially_refunded"].includes(p.status)) throw new Error("Only paid payments can be refunded.");
  const left = p.amount_paise - p.refunded_paise;
  const amt = Math.min(left, Math.max(1, Math.round(amountPaise)));
  if (amt <= 0) throw new Error("Nothing left to refund.");
  if (p.razorpay_payment_id) await refundPayment(p.razorpay_payment_id, amt, { reason: reason.slice(0, 200), payment_id: String(p.id) });
  const full = p.refunded_paise + amt >= p.amount_paise;
  await query(`UPDATE payments SET refunded_paise = refunded_paise + $2, status=$3 WHERE id=$1`, [p.id, amt, full ? "refunded" : "partially_refunded"]);
  if (full) await reverse(p);
  if (p.user_id) await notify(p.user_id, "payment", `Refund of ${rupees(amt)} issued`, `${p.description}${reason ? ` · ${reason}` : ""}. It usually reaches your account in 5–7 working days.`, "/dashboard/billing");
  return amt;
}

async function reverse(p: PaymentRow) {
  const id = Number(p.ref_id) || 0;
  if (p.purpose === "course" || p.purpose === "event") await query(`UPDATE enrollments SET status='cancelled' WHERE payment_id=$1`, [p.id]);
  if (p.purpose === "booking") await query(`UPDATE bookings SET status='cancelled' WHERE id=$1`, [id]);
  if (p.purpose === "ad") await query(`UPDATE ads SET status='ended', ends_at=now() WHERE id=$1`, [id]);
  if (p.purpose === "featured_job") await query(`UPDATE jobs SET featured_until=NULL WHERE id=$1`, [id]);
  if (p.purpose === "urgent_job") await query(`UPDATE jobs SET urgent_until=NULL WHERE id=$1`, [id]);
  if (p.purpose === "plan" && p.user_id) await query(`UPDATE memberships SET status='cancelled', ends_at=now() WHERE user_id=$1 AND plan_id=$2 AND ends_at > now()`, [p.user_id, id]);
}

/** Premium features a member currently has through an active or trial plan. */
export const FEATURE_KEYS = {
  featured_profile: "Highlighted profile in search and suggestions",
  featured_jobs: "Featured job posts included",
  unlimited_job_posts: "Unlimited job posts",
  unlimited_quotes: "Unlimited quotations",
  enquiries_included: "Business enquiry contact details included",
  ad_free: "No sponsored posts in the feed",
} as const;
export type FeatureKey = keyof typeof FEATURE_KEYS;

export async function activeFeatures(userId: string): Promise<Set<string>> {
  const rows = await query<{ features: string[] }>(
    `SELECT p.features FROM memberships m JOIN plans p ON p.id=m.plan_id WHERE m.user_id=$1 AND m.ends_at > now() AND m.status IN ('active','trial','cancelled')`, [userId]);
  return new Set(rows.flatMap((r) => (Array.isArray(r.features) ? r.features : [])));
}
export async function hasFeature(userId: string, key: FeatureKey) {
  return (await activeFeatures(userId)).has(key);
}

/** Free-plan monthly limits (0 = unlimited) unless a plan lifts them. Returns an error message when over. */
export async function overLimit(userId: string, kind: "job_posts" | "quotes"): Promise<string | null> {
  const s = await getSettings();
  const limit = s.limits[`${kind}_per_month`] ?? 0;
  if (!limit) return null;
  if (await hasFeature(userId, kind === "job_posts" ? "unlimited_job_posts" : "unlimited_quotes")) return null;
  const sql = kind === "job_posts"
    ? `SELECT count(*)::int AS n FROM jobs WHERE posted_by=$1 AND created_at > date_trunc('month', now())`
    : `SELECT count(*)::int AS n FROM requirement_quotes WHERE vendor_id=$1 AND created_at > date_trunc('month', now())`;
  const r = await queryOne<{ n: number }>(sql, [userId]);
  if ((r?.n ?? 0) < limit) return null;
  return `The free plan includes ${limit} ${kind === "job_posts" ? "job posts" : "quotations"} a month. Upgrade in Plans & Billing for unlimited.`;
}

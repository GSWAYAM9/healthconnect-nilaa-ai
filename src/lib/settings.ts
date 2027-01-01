import "server-only";
import { query } from "./db";

/**
 * Everything the Super Admin can change without a developer: prices, commissions, GST, free/paid switches,
 * plan limits, referral share and company details for invoices. Stored in the settings table; these are defaults.
 * Amounts are in paise (₹1 = 100 paise).
 */
export const DEFAULTS = {
  // Each monetised feature can be free or paid. Free = it works without payment.
  paid: {
    featured_job: true, urgent_job: true, ads: true, enquiry_unlock: false, course_commission: true, event_commission: true, booking_commission: true,
  } as Record<string, boolean>,
  prices: {
    featured_job: 99900, // per posting, for featured_days
    urgent_job: 49900,
    ad_per_day: 29900,
    enquiry_unlock: 19900,
  } as Record<string, number>,
  featured_days: 30,
  urgent_days: 14,
  commission_percent: { course: 10, event: 10, booking: 15 } as Record<string, number>,
  gst: { enabled: true, percent: 18 },
  referral_percent: 10, // of the platform's revenue from a referred member's payments
  // Free-plan limits (0 = unlimited). Premium plans can lift them.
  limits: { job_posts_per_month: 0, quotes_per_month: 0 } as Record<string, number>,
  company: {
    legal_name: "Go4Guru Pvt. Ltd. (Nilaa AI)",
    address: "",
    gstin: "",
    state: "Tamil Nadu",
    email: "",
    invoice_prefix: "HC",
  },
  nilaa_ai: {
    headline: "Nilaa Healthcare AI",
    summary: "AI tools for hospitals and clinics from Nilaa AI. Request a demo and our team will show you what it can do for your hospital.",
    features: [] as string[],
    demo_enabled: true,
  },
  // Features that can be switched off platform-wide.
  features: {
    worldwide_jobs: true, worldwide_tenders: true, health_news: true, ads: true, services: true, paid_courses: true, paid_events: true, referrals: true,
  } as Record<string, boolean>,
};
export type Settings = typeof DEFAULTS;

const g = globalThis as unknown as { hcSettings?: { at: number; value: Settings } };

/** Current settings (defaults merged with admin changes), cached for 30 seconds per server instance. */
export async function getSettings(): Promise<Settings> {
  if (g.hcSettings && Date.now() - g.hcSettings.at < 30_000) return g.hcSettings.value;
  const rows = await query<{ key: string; value: unknown }>(`SELECT key, value FROM settings`).catch(() => []);
  const merged = structuredClone(DEFAULTS) as Record<string, unknown>;
  for (const r of rows) {
    const d = merged[r.key];
    merged[r.key] = d && typeof d === "object" && !Array.isArray(d) && r.value && typeof r.value === "object" && !Array.isArray(r.value)
      ? { ...(d as object), ...(r.value as object) } : r.value;
  }
  const value = merged as Settings;
  g.hcSettings = { at: Date.now(), value };
  return value;
}

export async function saveSetting(key: keyof Settings, value: unknown) {
  await query(`INSERT INTO settings (key, value, updated_at) VALUES ($1,$2,now()) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
    [key, JSON.stringify(value)]);
  g.hcSettings = undefined;
}

/** Money amount that is never shown as "Free" (reports, earnings, totals). */
export const inr = (paise: number | null | undefined) =>
  `₹${((paise ?? 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: (paise ?? 0) % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export const rupees = (paise: number | null | undefined) =>
  !paise ? "Free" : `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

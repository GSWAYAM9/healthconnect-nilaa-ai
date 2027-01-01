import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { dash } from "@better-auth/infra";
import { pool } from "./db";

const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
// Email + password sign-in is on unless DISABLE_PASSWORD_AUTH=true.
const passwordEnabled = process.env.DISABLE_PASSWORD_AUTH !== "true";

export const auth = betterAuth({
  appName: "HealthConnect",
  baseURL: process.env.BETTER_AUTH_URL?.replace(/\/+$/, ""),
  // Accept sign-ins from the custom domain and the original Vercel address.
  trustedOrigins: [
    ...new Set([
      process.env.BETTER_AUTH_URL?.replace(/\/+$/, ""),
      "https://healthconnect.nilaaai.com",
      // The project's own Vercel address, so sign-in also works there before the custom domain is connected.
      process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
    ].filter(Boolean) as string[]),
  ],
  secret: process.env.BETTER_AUTH_SECRET,
  database: pool,
  emailAndPassword: {
    enabled: passwordEnabled,
    minPasswordLength: 8,
    autoSignIn: true,
  },
  socialProviders: googleEnabled
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID as string,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
        },
      }
    : {},
  account: {
    accountLinking: { enabled: true, trustedProviders: ["google"] },
  },
  advanced: {
    // Vercel puts the visitor's real IP in these headers (used for rate limiting and dashboard locations).
    ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for", "x-forwarded-for", "x-real-ip"] },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "doctor", input: true },
      phone: { type: "string", required: false, input: true },
      country: { type: "string", required: false, input: true },
      city: { type: "string", required: false, input: true },
      designation: { type: "string", required: false, input: true },
      organization: { type: "string", required: false, input: true },
      specialty: { type: "string", required: false, input: true },
      facilityType: { type: "string", required: false, input: true },
      experienceYears: { type: "number", required: false, input: true },
      bedCount: { type: "number", required: false, input: true },
      vendorCategory: { type: "string", required: false, input: true },
      website: { type: "string", required: false, input: true },
      bio: { type: "string", required: false, input: true },
      interests: { type: "string", required: false, input: true },
      onboarded: { type: "boolean", required: false, defaultValue: false, input: true },
      memberType: { type: "string", required: false, input: true },
      // Set only by the platform (admin verification, suspension, referral code): members can't change them.
      verified: { type: "boolean", required: false, defaultValue: false, input: false },
      suspended: { type: "boolean", required: false, defaultValue: false, input: false },
      referralCode: { type: "string", required: false, input: false },
      referredBy: { type: "string", required: false, input: true },
      notifyEmail: { type: "boolean", required: false, defaultValue: true, input: true },
      notifyWhatsapp: { type: "boolean", required: false, defaultValue: false, input: true },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Every member gets a referral code; a referral code typed at sign-up is kept only if it is real.
        before: async (user) => {
          const code = `HC${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
          const ref = typeof (user as { referredBy?: unknown }).referredBy === "string" ? String((user as { referredBy?: string }).referredBy).trim().toUpperCase().slice(0, 20) : "";
          let referredBy: string | null = null;
          if (ref) {
            const r = await pool.query<{ id: string }>(`SELECT id FROM "user" WHERE "referralCode"=$1`, [ref]).catch(() => ({ rows: [] as { id: string }[] }));
            referredBy = r.rows[0]?.id ?? null;
          }
          return { data: { ...user, referralCode: code, referredBy, verified: false, suspended: false } };
        },
      },
    },
  },
  // dash() connects the Better Auth dashboard; it only activates when BETTER_AUTH_API_KEY is set.
  plugins: [...(process.env.BETTER_AUTH_API_KEY ? [dash()] : []), nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
export const isGoogleEnabled = googleEnabled;
export const isPasswordEnabled = passwordEnabled;

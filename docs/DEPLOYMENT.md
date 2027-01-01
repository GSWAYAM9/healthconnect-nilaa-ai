# Deployment guide

HealthConnect is a Next.js 15 app. Production runs on **Vercel** with a **Supabase** Postgres database.

## 1. Accounts the Client should own
Per clause 11, all of these should be under Go4Guru / Nilaa AI accounts (the Developer can be invited as a member):
- GitHub organisation holding the repository
- Vercel team and project
- Supabase organisation and project
- Razorpay account (KYC in the company name)
- Google Cloud project (OAuth client + Gemini API key with billing)
- Optional: Resend, Meta WhatsApp Business

## 2. Database (Neon or Supabase)
- **Neon**: create a project (region: AWS Asia Pacific, Singapore or Mumbai) → Connect → copy the **pooled** connection string
  (host contains `-pooler`, ends with `?sslmode=require`) → `DATABASE_URL`.
- **Supabase**: Project Settings → Database → copy the **Session pooler** connection string → `DATABASE_URL`.
- All tables (including sign-in tables) are created automatically on the first request. `npm run db:migrate` does the same from a machine.
4. The schema closes Supabase's public Data API (RLS on, anon/authenticated revoked) — the app connects as the table owner.

## 3. Vercel
1. Import the GitHub repository. Framework: Next.js (defaults).
2. Environment variables — copy every key from `.env.example`. Required:
   `DATABASE_URL`, `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `BETTER_AUTH_URL`, `CANONICAL_URL`
   (both `https://healthconnect.nilaaai.com`), `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`,
   `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NEXT_PUBLIC_CONTACT_EMAIL`.
3. Storage → create a Blob store and connect it (adds `BLOB_READ_WRITE_TOKEN`) for video uploads.
4. Domains → add `healthconnect.nilaaai.com`; at the DNS provider add the CNAME Vercel shows (usually `cname.vercel-dns.com`).

## 4. Google sign-in
Google Cloud Console → APIs & Services → Credentials → OAuth client (Web):
- Authorised JavaScript origin: `https://healthconnect.nilaaai.com`
- Authorised redirect URI: `https://healthconnect.nilaaai.com/api/auth/callback/google`

## 5. Razorpay
1. Dashboard → API Keys → generate (test keys first, live keys after KYC).
2. Settings → Webhooks → URL `https://healthconnect.nilaaai.com/api/pay/webhook`, set a secret (`RAZORPAY_WEBHOOK_SECRET`), events:
   `payment.captured, order.paid, payment.failed, refund.processed, subscription.charged, subscription.cancelled, subscription.halted`.
3. For auto-renewing plans, ask Razorpay to enable **Subscriptions**. Without it, plans are sold as one-time payments per period.
4. Website details Razorpay asks for during activation: Terms (`/terms`), Privacy (`/privacy`), Refunds (`/refunds`), Contact (`/contact`).
5. Payouts to providers are tracked in Admin → Payments and paid by bank transfer. Automatic split payouts (Razorpay Route) need separate approval.

## 6. After the first deploy
1. Sign in with an email listed in `ADMIN_EMAILS` → Admin appears under the Me menu.
2. Admin → Pricing & settings: company legal name, GSTIN, address, invoice prefix; prices, commissions, GST; Nilaa AI page text.
3. Admin → Plans: create premium plans. Admin → CME: publish official courses.
4. Make a ₹1 test purchase with test keys, then switch to live keys.

## 7. Updating
Push to `main` → Vercel builds and deploys automatically (~2–3 minutes). Schema changes in `db/schema.sql` must be followed by
regenerating `src/lib/schema-sql.ts` (command in README); they apply on the next request.

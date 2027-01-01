# Maintenance

## Routine
- **Backups**: Supabase daily backups (paid plan). Extra portable copy: `npm run db:backup` (writes `backups/<timestamp>/*.json.gz`).
  Restore into an empty database: `npm run db:migrate` then `npm run db:restore -- <folder> --confirm`.
- **Payments**: weekly, open Admin → Payments; reconcile any "started but not confirmed" orders; record provider settlements.
  Monthly, export the payments CSV for accounts/GST and match it with the Razorpay settlement report.
- **Moderation**: check Reports, Moderation and Verification queues daily (the Overview shows counts).
- **Costs**: watch Gemini usage (Google AI Studio → usage) — every live job/tender search runs 5 web searches; results are cached 6 hours.
  Switch features off in Admin → Pricing & settings if needed.

## Changing the code
1. `npm install`, `cp .env.example .env.local`, fill in a development database, `npm run dev`.
2. Schema change: edit `db/schema.sql` (always `IF NOT EXISTS` / additive), regenerate `src/lib/schema-sql.ts`, test locally.
3. `npx tsc --noEmit && npm run lint && npm run build` before pushing. Pushing to `main` deploys.

## Where things live
- Role navigation: `src/lib/nav.ts`. Member categories: `src/lib/modules.ts`.
- New paid item: add a purpose in `src/lib/payments.ts` (`quote`, `fulfil`, `reverse`) and use `<PayButton purpose=… refId=… />`.
- Prices/commissions never need code changes — Admin → Pricing & settings.

## Secrets rotation
Rotate in the provider's dashboard and update the Vercel environment variable, then redeploy: `BETTER_AUTH_SECRET` (signs everyone out),
`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (update in Razorpay webhooks too), `GEMINI_API_KEY`, `GOOGLE_CLIENT_SECRET`.

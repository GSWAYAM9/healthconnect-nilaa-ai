# Architecture & database

- **Next.js 15 App Router** (server components + server actions), TypeScript, Tailwind CSS v4.
- **Better Auth** for accounts (Google + email), sessions in Postgres. `role` = base role (doctor, professional, student, hospital,
  vendor, services); `memberType` = one of the 20 member categories. Permissions and dashboards follow the role.
- **PostgreSQL (Supabase)** via `pg`. `db/schema.sql` is the single source of truth, applied automatically (idempotent) on the first query
  of each server instance; `src/lib/schema-sql.ts` is generated from it.
- **Razorpay** REST API (`src/lib/razorpay.ts`) — no SDK. **Google Gemini** for search-grounded jobs/tenders/news and moderation.

## Key modules
| File | Responsibility |
|---|---|
| `src/lib/payments.ts` | Pricing (server-side), coupons, GST, commissions, referrals, checkout, fulfilment, refunds, plan features and limits |
| `src/lib/settings.ts` | Admin-editable settings with defaults (prices, switches, company details) |
| `src/lib/network.ts` | Connections, blocks, who may message whom |
| `src/lib/matching.ts` | Job, candidate, connection, CME and vendor matching with reasons |
| `src/lib/global-jobs.ts`, `global-tenders.ts`, `health-news.ts` | Live web search with real-link verification |
| `src/lib/moderation.ts` | Rules + AI content screening (incl. patient-privacy) |
| `src/lib/notify.ts`, `outbound.ts` | In-app notifications; optional email (Resend) and WhatsApp (Meta Cloud API) |
| `src/lib/audit.ts` | Admin audit trail |

## Tables
Members & network: `user`, `session`, `account`, `verification`, `follows`, `connections`, `blocks`, `reports`, `verification_requests`, `documents`,
`messages`, `notifications`, `profile_experience`, `profile_education`, `user_photos`.
Content: `posts`, `post_images`, `post_likes`, `post_comments`, `health_news`, `moderation_events`.
Jobs: `jobs`, `job_applications`, `ext_job_cache` (live-search cache).
Marketplace: `vendor_listings`, `enquiries` (quotes, demos, business enquiries, Nilaa demos), `purchase_requirements`, `requirement_quotes`,
`vendor_offers`, `free_items`, `free_item_claims`, `vendor_promotions`, `assistant_actions`.
Learning & services: `trainings` (courses/CME), `events`, `enrollments`, `services`, `bookings`, `reviews`.
Money: `plans`, `memberships`, `coupons`, `payments`, `settlements`, `ads`, `webhook_events`, `settings`.
Admin: `audit_log`, `outbound_messages`, `app_meta`, `ai_messages`.

Patient medical records are **not** stored (agreement clause 7); moderation holds back posts that appear to identify a patient.

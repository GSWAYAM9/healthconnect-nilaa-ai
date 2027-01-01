# HealthConnect — Global Healthcare Professional Network

**Connecting Healthcare. Empowering Better Care.**
A Nilaa AI initiative: a LinkedIn-style network, healthcare job portal, medical marketplace with live hospital tenders, and CME — for doctors, nurses, allied health professionals, hospitals and healthcare vendors.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · Better Auth (Google + optional email/password) · PostgreSQL (Supabase) · Google Gemini with Google Search grounding · Vercel Blob for video uploads

## Members

| Role | What they get |
|---|---|
| Doctors & specialists | Feed, network, Jobs That Match You, worldwide live jobs, applications, CME, conferences; can also post jobs and purchase requirements (clinic owners) |
| Nurses & allied health | Feed, network, Jobs That Match You, worldwide live jobs, applications, CME, conferences |
| Hospitals & clinics | Organisation profile, post jobs and see matching candidates, purchase requirements with vendor quotations, marketplace |
| Healthcare vendors | Company profile, products & services, offers, free items, hospital requirements and quotations, **worldwide hospital tenders (live)**, Reach Hospitals marketing, Vendor Assistant robot |

## Features

| Area | Features |
|---|---|
| Home feed | Posts, photos (up to 6), videos (upload or link), articles, likes, comments, plus **live health news** (medicine, hospitals, health policy) mixed in; Refresh button and "new posts" pill |
| Healthcare Network | Find people, follow, direct messages, Connection AI suggestions |
| Global Healthcare Jobs | Jobs posted on the network, Job Matching AI, and live worldwide vacancies (country / state / city, 5 parallel web searches per page, real links only) |
| Healthcare Marketplace | Vendor listings, quotation requests, offers, free items |
| Requirements & Tenders | Hospitals post purchase needs → matching vendors are notified and quote; vendors also search open tenders from hospitals, health departments and medical colleges worldwide |
| CME & Training | CME courses with credits, published by the admin; enrolments |
| Conferences & Events | Members and the admin host conferences, CME webinars and workshops; RSVP |

AI engines live in `src/lib/matching.ts`, `src/lib/global-jobs.ts`, `src/lib/global-tenders.ts`, `src/lib/health-news.ts` and `src/lib/moderation.ts`. Content moderation also holds back anything that appears to identify a patient.

## Run locally

```bash
npm install
cp .env.example .env.local      # fill in DATABASE_URL, BETTER_AUTH_SECRET, GEMINI_API_KEY, Google OAuth
npm run db:migrate              # creates/updates all tables (the app also does this on first use)
npm run dev                     # http://localhost:3000
```

After editing `db/schema.sql`, regenerate `src/lib/schema-sql.ts`:

```bash
python3 -c "import json; sql=open('db/schema.sql').read(); open('src/lib/schema-sql.ts','w').write('// Generated from db/schema.sql — do not edit by hand.\nexport const SCHEMA_SQL: string = '+json.dumps(sql)+';\n')"
```

## Deploy to Vercel

1. Import this repo in Vercel.
2. Add the environment variables from `.env.example` (set `BETTER_AUTH_URL` and `CANONICAL_URL` to `https://healthconnect.nilaaai.com`).
3. Connect a Vercel Blob store for video uploads.
4. In Google Cloud Console, add `https://healthconnect.nilaaai.com/api/auth/callback/google` as an authorised redirect URI.
5. Add the domain in Vercel and a `CNAME healthconnect → cname.vercel-dns.com` record at your DNS provider.

## Admin panel

Put your email in `ADMIN_EMAILS`. Admins get `/dashboard/admin` to publish CME courses and official events, see enrolments and RSVPs, moderate content and review suspicious accounts.

## Deleting all members

`npm run db:delete-users -- --confirm` removes every member and what they created.

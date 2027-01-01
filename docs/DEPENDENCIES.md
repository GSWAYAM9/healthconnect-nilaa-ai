# External dependencies and licences

All direct dependencies (from package.json). Versions are those installed from package-lock.json. All are permissive open-source licences compatible with commercial, closed-source use.

| Package | Version | Licence | Used for |
|---|---|---|---|
| @better-auth/infra | 0.4.36 | MIT | runtime |
| @google/genai | 3.11.1 | Apache-2.0 | runtime |
| @vercel/blob | 3.0.1 | Apache-2.0 | runtime |
| @vercel/functions | 4.0.4 | Apache-2.0 | runtime |
| better-auth | 1.7.30 | MIT | runtime |
| lucide-react | 1.94.0 | ISC | runtime |
| next | 15.5.31 | MIT | runtime |
| pg | 8.23.1 | MIT | runtime |
| react | 19.1.0 | MIT | runtime |
| react-dom | 19.1.0 | MIT | runtime |
| react-markdown | 10.1.0 | MIT | runtime |
| remark-gfm | 4.0.1 | MIT | runtime |
| server-only | 0.0.1 | MIT | runtime |
| zod | 4.6.7 | MIT | runtime |
| @eslint/eslintrc | 3.3.7 | MIT | development |
| @tailwindcss/postcss | 4.3.5 | MIT | development |
| @types/node | 20.19.43 | MIT | development |
| @types/pg | 8.23.1 | MIT | development |
| @types/react | 19.3.4 | MIT | development |
| @types/react-dom | 19.3.0 | MIT | development |
| eslint | 9.39.5 | MIT | development |
| eslint-config-next | 15.5.31 | MIT | development |
| tailwindcss | 4.3.5 | MIT | development |
| tsx | 4.23.16 | MIT | development |
| typescript | 5.9.3 | Apache-2.0 | development |

## Third-party services

| Service | Purpose | Cost notes |
|---|---|---|
| Vercel | Hosting (Next.js) | Commercial use needs a paid (Pro) plan |
| Supabase | PostgreSQL database | Daily backups / point-in-time recovery on paid plans |
| Razorpay | Payments, subscriptions, refunds | Per-transaction fees; Subscriptions and Route need activation |
| Google Gemini API | Live jobs / tenders / news search, moderation, writing help | Search grounding: free allowance, then billed per 1,000 searches |
| Google OAuth | Sign-in with Google | Free |
| Vercel Blob | Video uploads | Usage based |
| Resend (optional) | Notification emails | Free tier, then usage based |
| Meta WhatsApp Cloud API (optional) | WhatsApp notifications | Per-conversation pricing; template approval needed |

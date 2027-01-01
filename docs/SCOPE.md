# Agreement scope → implementation

Reference: Software Development Agreement, HealthConnect – Nilaa AI (27 Dec 2026). ✅ = built and tested. ⚙️ = built; needs an
external approval or account from the Client before it works in production.

## 3.1 Member categories — ✅
All 20 categories are selectable at sign-up (`src/lib/modules.ts → MEMBER_TYPES`), grouped under six base roles that decide dashboards
and permissions: Doctor/Dentist, Healthcare Professional, Medical Student, Hospital/Institution, Healthcare Company, Services & Training.

## 3.2 Common member features
| Requirement | Status | Where |
|---|---|---|
| Google or email registration | ✅ | `/sign-up`, `/sign-in` |
| Personal & company profiles, qualifications & experience | ✅ | Profile (experience, education, AI "About") |
| Professional & institutional verification | ✅ | `/dashboard/verification` → Admin → Verification; ✓ badge |
| Posts with text, images, videos, documents | ✅ | Feed composer (PDF/Word/PowerPoint/Excel up to 4 MB) |
| Personalised feed; like, comment, share | ✅ | Home feed; Repost and share link |
| Healthcare news | ✅ | Live health news mixed into the feed |
| Network, connection requests & acceptance | ✅ | My Network (invitations, sent, connections) |
| Private messaging after acceptance | ✅ | Messaging is open to accepted connections, plus existing business relationships (job application, quotation, booking, enquiry) |
| Notifications | ✅ | In-app; email / WhatsApp when configured |
| Global search | ✅ | `/dashboard/search` (people, jobs, courses, consultants, events, products, requirements, posts) |
| Global healthcare jobs; profile matching | ✅ | Jobs, Jobs That Match You, Worldwide (live) |
| Events & conferences; training & certification | ✅ | Events; Courses & CME |
| Report & block | ✅ | Report on profiles, posts, jobs, listings, events, courses, services; block on profiles |

## 3.3 Hospitals & institutions — ✅
Institutional profile; post/manage jobs; applications with status; AI candidate suggestions and "Invite to apply"; purchase requirements
with vendor quotations; search vendors (Marketplace) and consultants (Consultants & Services); institutional news (posts tagged
Announcement); promote events/training (host events, publish courses, ads); Nilaa Healthcare AI page with product info, demo requests
and subscription plans (Admin edits the text and plans).

## 3.4 Vendors & healthcare companies — ✅
Company profile; product/service catalogue; offers; demo requests; hospital requirements and quotations (business proposals);
business enquiries; sponsored posts and ads; premium vendor plans (shown first in the marketplace).

## 3.5 Global healthcare jobs
| Requirement | Status |
|---|---|
| Jobs by hospitals and recruiters | ✅ (recruitment agencies can post for a client hospital) |
| External listings | ✅ Live web search that links only to real adverts on the original sites. ⚠️ Formal feed integrations with job boards need agreements with those boards |
| Country / profession search; specialisation, qualification, experience, salary, employment-type filters | ✅ |
| Visa sponsorship & licensing information | ✅ fields on job posts, filter and badges |
| Application management; AI recommendations; notifications | ✅ |
| Featured & urgent (premium) postings | ✅ paid or included in a plan |

## 3.6 Training centres & consultants — ✅
Profiles; publish courses and certification programmes (with CME credits, seats, fees); publish consulting services; course registrations;
consultation bookings (request → pay → confirm → complete); online payment; commission calculation; ratings & reviews; notifications and
enquiry management.

## 3.7 Events & conferences — ✅
Conferences, exhibitions, seminars, workshops, webinars; free and paid registration; online tickets; promotion (ads); participant
management (list, attendance, cancel & refund, CSV); organiser settlement and commission tracking (Earnings / Admin → Payments).

## 4. Revenue features (all with admin free/paid switches and editable prices) — ✅
1 premium plans per member type · 2 paid, featured and urgent jobs · 3 sponsored posts & ads · 4 targeting by profession, specialty,
country · 5 vendor plans · 6 qualified business enquiry charges (unlock buyer contact) · 7 course commissions · 8 event ticket commissions ·
9 consultant booking commissions · 10 Nilaa Healthcare AI subscriptions & demo requests · 11 coupons & discounts · 12 referral /
sales-partner commission tracking (referral codes; share of platform revenue).

## 5. Payment gateway (Razorpay)
| Requirement | Status |
|---|---|
| One-time payments, verification, history | ✅ |
| Recurring payments / subscription management | ⚙️ Built on Razorpay Subscriptions (auto-renew, cancel, renewal invoices); needs Subscriptions enabled on the account. Otherwise plans are sold per period |
| Automatic invoices & receipts with GST (CGST/SGST or IGST) | ✅ `/invoice/:id` (print / save as PDF) |
| Refunds (full/partial) | ✅ Admin, and automatic on provider cancellations and rejected ads |
| Commission calculation; vendor/provider settlement tracking | ✅ Earnings page; Admin → Payments → Settlements |
| Automatic marketplace payouts | ⚙️ Tracked and recorded; automatic split payouts need Razorpay Route approval |
| HealthConnect revenue reporting; reconciliation | ✅ Admin → Revenue; "Check with Razorpay"; CSV export |
| Secure webhooks | ✅ HMAC-verified, idempotent |

## 6. Super Admin — ✅
Members, verification, content moderation, jobs, requirements, listings, courses, events, ads, plans & pricing, commissions, trials,
payments & refunds, revenue reports, analytics, feature on/off, notifications, suspension & blocking, audit logs.

## 7. Technical
| Requirement | Status |
|---|---|
| Responsive for desktop, tablet, mobile; mobile-friendly interface | ✅ (responsive web app with bottom navigation on phones; no native store app in scope) |
| Secure auth, role-based access, separate HealthConnect data | ✅ |
| Email & in-app notifications | ✅ in-app; ⚙️ email needs a Resend account and verified sending domain |
| WhatsApp notifications | ⚙️ Built for the Meta WhatsApp Cloud API; needs approved business account and template |
| Backup & recovery | ✅ `npm run db:backup` / `db:restore` + Supabase backups |
| No patient medical records | ✅ none stored; moderation holds back patient-identifying posts |

-- HealthConnect — application tables.
-- Better Auth's own tables ("user", "session", "account", "verification")
-- are created by `npm run db:migrate` before this file runs.

-- ───────────── Sign-in tables (Better Auth) ─────────────
-- Created here so a brand-new database (Neon, Supabase…) works on the first request without running a migration.
CREATE TABLE IF NOT EXISTS "user" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL,
  image TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  role TEXT, phone TEXT, country TEXT, city TEXT, designation TEXT, organization TEXT, specialty TEXT, "facilityType" TEXT,
  "experienceYears" INTEGER, "bedCount" INTEGER, "vendorCategory" TEXT, website TEXT, bio TEXT, interests TEXT, onboarded BOOLEAN
);
CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  token TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accessToken" TEXT, "refreshToken" TEXT, "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMPTZ, "refreshTokenExpiresAt" TIMESTAMPTZ,
  scope TEXT, password TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "account_userId_idx" ON account ("userId");
CREATE INDEX IF NOT EXISTS "session_userId_idx" ON session ("userId");
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification (identifier);

-- ───────────── Healthcare Network ─────────────
CREATE TABLE IF NOT EXISTS posts (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  content     TEXT NOT NULL,
  tag         TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS posts_created_idx ON posts (created_at DESC);

CREATE TABLE IF NOT EXISTS post_likes (
  post_id  INT  NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id  TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE IF NOT EXISTS follows (
  follower_id   TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  following_id  TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id           SERIAL PRIMARY KEY,
  sender_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  receiver_id  TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  body         TEXT NOT NULL,
  read         BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_pair_idx ON messages (sender_id, receiver_id, created_at);

-- ───────────── Global Healthcare Jobs ─────────────
CREATE TABLE IF NOT EXISTS jobs (
  id              SERIAL PRIMARY KEY,
  posted_by       TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  title           TEXT NOT NULL,
  category        TEXT NOT NULL,          -- doctor | nurse | allied | administrative
  subject         TEXT,
  org_name        TEXT NOT NULL,          -- hospital / clinic / employer
  country         TEXT NOT NULL,
  city            TEXT,
  specialty           TEXT,
  salary          TEXT,
  accommodation   BOOLEAN NOT NULL DEFAULT false,   -- housing provided
  experience_min  INT NOT NULL DEFAULT 0,
  description     TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS job_applications (
  id          SERIAL PRIMARY KEY,
  job_id      INT  NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  cover_note  TEXT,
  status      TEXT NOT NULL DEFAULT 'submitted',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, user_id)
);

-- ───────────── Healthcare Marketplace ─────────────
CREATE TABLE IF NOT EXISTS vendor_listings (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  company      TEXT NOT NULL,
  category     TEXT NOT NULL,   -- ERP Software | Smart Classroom | Furniture | Uniforms | Lab Equipment | ...
  title        TEXT NOT NULL,
  description  TEXT NOT NULL,
  price_range  TEXT,
  country      TEXT,
  rating       NUMERIC(2,1),            -- average of member reviews (NULL until reviewed)
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Generic enquiry table: quotations, tour bookings, admissions counselling,
-- partnership requests. item_type tells which module it belongs to.
CREATE TABLE IF NOT EXISTS enquiries (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  item_type   TEXT NOT NULL,     -- quote
  item_id     INT  NOT NULL,
  details     TEXT,
  meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
  status      TEXT NOT NULL DEFAULT 'open',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Generic enrolment table: training courses, exam registrations, event RSVPs.
CREATE TABLE IF NOT EXISTS enrollments (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  item_type   TEXT NOT NULL,     -- training | event
  item_id     INT  NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_type, item_id)
);

-- ───────────── Catalogue modules ─────────────
CREATE TABLE IF NOT EXISTS trainings (
  id             SERIAL PRIMARY KEY,
  title          TEXT NOT NULL,
  provider       TEXT NOT NULL,
  audience       TEXT NOT NULL,   -- Doctors | Nurses | Allied health | Administrators
  format         TEXT NOT NULL,   -- Online | In-person | Hybrid
  duration       TEXT NOT NULL,
  certification  BOOLEAN NOT NULL DEFAULT true,
  price          TEXT,
  description    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  title        TEXT NOT NULL,
  kind         TEXT NOT NULL,   -- Conference | Webinar | Workshop
  starts_at    TIMESTAMPTZ NOT NULL,
  location     TEXT NOT NULL,   -- city or "Online"
  organizer    TEXT NOT NULL,
  description  TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ───────────── AI usage log ─────────────
CREATE TABLE IF NOT EXISTS ai_messages (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  channel     TEXT NOT NULL,   -- jobs | tenders | marketing | assistant
  role        TEXT NOT NULL,   -- user | model
  content     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_messages_user_idx ON ai_messages (user_id, channel, created_at);

-- ───────────── Production additions ─────────────
-- Official website / registration link for admin-published listings.
ALTER TABLE trainings    ADD COLUMN IF NOT EXISTS link TEXT;
ALTER TABLE events       ADD COLUMN IF NOT EXISTS link TEXT;

-- Status for enquiries handled by the platform team.
CREATE INDEX IF NOT EXISTS enquiries_type_idx ON enquiries (item_type, created_at DESC);
CREATE INDEX IF NOT EXISTS enrollments_type_idx ON enrollments (item_type, item_id);

-- One-off data tasks that have already run.
CREATE TABLE IF NOT EXISTS app_meta (
  key         TEXT PRIMARY KEY,
  done_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Cache of live external job searches (Adzuna / Google Search), kept for a few hours.
CREATE TABLE IF NOT EXISTS ext_job_cache (
  key         TEXT PRIMARY KEY,
  data        JSONB NOT NULL,
  fetched_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ───────────── Role dashboards (doctor / hospital / professional / vendor) ─────────────
-- Content moderation status on member-created content: ok | flagged | removed
ALTER TABLE posts           ADD COLUMN IF NOT EXISTS moderation TEXT NOT NULL DEFAULT 'ok';
ALTER TABLE posts           ADD COLUMN IF NOT EXISTS mod_reason TEXT;
ALTER TABLE jobs            ADD COLUMN IF NOT EXISTS moderation TEXT NOT NULL DEFAULT 'ok';
ALTER TABLE jobs            ADD COLUMN IF NOT EXISTS mod_reason TEXT;
ALTER TABLE vendor_listings ADD COLUMN IF NOT EXISTS moderation TEXT NOT NULL DEFAULT 'ok';
ALTER TABLE vendor_listings ADD COLUMN IF NOT EXISTS mod_reason TEXT;
ALTER TABLE events          ADD COLUMN IF NOT EXISTS moderation TEXT NOT NULL DEFAULT 'ok';
ALTER TABLE events          ADD COLUMN IF NOT EXISTS mod_reason TEXT;

CREATE TABLE IF NOT EXISTS notifications (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT,
  link        TEXT,
  read        BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, read, created_at DESC);

-- Hospitals and clinics post what they need; vendors answer with quotations.
CREATE TABLE IF NOT EXISTS purchase_requirements (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL,
  description  TEXT NOT NULL,
  quantity     TEXT,
  budget       TEXT,
  needed_by    DATE,
  location     TEXT,
  status       TEXT NOT NULL DEFAULT 'open',   -- open | closed
  moderation   TEXT NOT NULL DEFAULT 'ok',
  mod_reason   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS requirement_quotes (
  id              SERIAL PRIMARY KEY,
  requirement_id  INT  NOT NULL REFERENCES purchase_requirements(id) ON DELETE CASCADE,
  vendor_id       TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  price           TEXT NOT NULL,
  delivery        TEXT,
  message         TEXT,
  status          TEXT NOT NULL DEFAULT 'submitted',  -- submitted | shortlisted | accepted | declined
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (requirement_id, vendor_id)
);

CREATE TABLE IF NOT EXISTS vendor_offers (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL,
  description  TEXT NOT NULL,
  discount     TEXT,
  valid_until  DATE,
  link         TEXT,
  moderation   TEXT NOT NULL DEFAULT 'ok',
  mod_reason   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS free_items (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL,
  description  TEXT NOT NULL,
  quantity     INT NOT NULL DEFAULT 1,
  location     TEXT,
  moderation   TEXT NOT NULL DEFAULT 'ok',
  mod_reason   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS free_item_claims (
  id          SERIAL PRIMARY KEY,
  item_id     INT  NOT NULL REFERENCES free_items(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  message     TEXT,
  status      TEXT NOT NULL DEFAULT 'requested',  -- requested | approved | declined
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (item_id, user_id)
);

-- Marketing AI: when a vendor last promoted to hospitals (rate limit).
CREATE TABLE IF NOT EXISTS vendor_promotions (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  offer_id    INT REFERENCES vendor_offers(id) ON DELETE CASCADE,
  reached     INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Content Moderation AI log: every blocked / flagged attempt, used to surface suspicious accounts.
CREATE TABLE IF NOT EXISTS moderation_events (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT REFERENCES "user"(id) ON DELETE CASCADE,
  status      TEXT NOT NULL,   -- flagged | blocked
  reason      TEXT,
  context     TEXT,
  excerpt     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS moderation_events_user_idx ON moderation_events (user_id, created_at DESC);

-- Member profiles: uploaded photo / logo (kept in Postgres, served by /api/avatar/[id]),
-- education and job experience (previous employers).
CREATE TABLE IF NOT EXISTS user_photos (
  user_id     TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  mime        TEXT NOT NULL,
  data        BYTEA NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS profile_education (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  institution TEXT NOT NULL,
  degree      TEXT,
  field       TEXT,
  start_year  INT,
  end_year    INT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS profile_education_user_idx ON profile_education (user_id);

CREATE TABLE IF NOT EXISTS profile_experience (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  school      TEXT NOT NULL,   -- employer (hospital / clinic / company)
  role        TEXT NOT NULL,
  location    TEXT,
  start_year  INT,
  end_year    INT,           -- NULL = present
  current     BOOLEAN NOT NULL DEFAULT false,
  description TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS profile_experience_user_idx ON profile_experience (user_id);

-- LinkedIn-style posts: articles (title + body), photos and videos, comments.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'post';   -- post | article
ALTER TABLE posts ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS media JSONB NOT NULL DEFAULT '[]';   -- [{type:"image"|"video", url, w?, h?}]
CREATE INDEX IF NOT EXISTS posts_user_created_idx ON posts (user_id, created_at DESC);

-- Photos attached to posts (resized in the browser, served by /api/media/[id]).
CREATE TABLE IF NOT EXISTS post_images (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  mime        TEXT NOT NULL,
  data        BYTEA NOT NULL,
  width       INT,
  height      INT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS post_comments (
  id          SERIAL PRIMARY KEY,
  post_id     INT  NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  body        TEXT NOT NULL,
  moderation  TEXT NOT NULL DEFAULT 'ok',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS post_comments_post_idx ON post_comments (post_id, created_at);

-- Vendor AI Assistant: actions it proposes wait here until the vendor confirms or cancels them.
CREATE TABLE IF NOT EXISTS assistant_actions (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  tool        TEXT NOT NULL,
  args        JSONB NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',   -- pending | done | failed | cancelled
  result      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assistant_actions_user_idx ON assistant_actions (user_id, created_at DESC);

-- Health news for the feed, found with live web search a few times a day.
CREATE TABLE IF NOT EXISTS health_news (
  id          SERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  summary     TEXT,
  source      TEXT,
  url         TEXT NOT NULL UNIQUE,
  region      TEXT,
  category    TEXT NOT NULL DEFAULT 'clinical',   -- clinical | hospitals | policy
  published   TEXT,
  fetched_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS health_news_fetched_idx ON health_news (fetched_at DESC, id DESC);

-- CME credit hours for continuing medical education courses.
ALTER TABLE trainings ADD COLUMN IF NOT EXISTS cme_credits NUMERIC(5,1);


-- ═════════════════════ Phase 1: members, trust & network ═════════════════════
-- Specific member category (e.g. "Dentists", "Diagnostic centres"); the base role lives in "user".role.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "memberType" TEXT;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS suspended BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "referralCode" TEXT;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "referredBy" TEXT;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "notifyEmail" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "notifyWhatsapp" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS user_referral_code_idx ON "user" ("referralCode");

-- Professional / institutional verification requests (registration number + supporting document).
CREATE TABLE IF NOT EXISTS verification_requests (
  id            SERIAL PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,              -- professional | institutional
  registration_no TEXT NOT NULL,
  authority     TEXT NOT NULL,              -- e.g. NMC, State Nursing Council, GST / clinical establishment licence
  document_url  TEXT,
  note          TEXT,
  status        TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | rejected
  admin_note    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS verification_requests_user_idx ON verification_requests (user_id);

-- Connection requests (LinkedIn-style). Messaging is allowed only between accepted connections.
CREATE TABLE IF NOT EXISTS connections (
  requester_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  addressee_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending',   -- pending | accepted | declined
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ,
  PRIMARY KEY (requester_id, addressee_id)
);
CREATE INDEX IF NOT EXISTS connections_addressee_idx ON connections (addressee_id, status);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id          SERIAL PRIMARY KEY,
  reporter_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  target_type TEXT NOT NULL,       -- user | post | comment | job | listing | event | course | service | message
  target_id   TEXT NOT NULL,
  reason      TEXT NOT NULL,
  details     TEXT,
  status      TEXT NOT NULL DEFAULT 'open',  -- open | actioned | dismissed
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

-- Reposts.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS shared_post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL;

-- Uploaded documents: PDFs / Office files attached to posts, and verification documents (private).
CREATE TABLE IF NOT EXISTS documents (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  purpose    TEXT NOT NULL DEFAULT 'post',     -- post | verification
  name       TEXT NOT NULL,
  mime       TEXT NOT NULL,
  size       INTEGER NOT NULL,
  data       BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═════════════════════ Phase 2: jobs, courses, services, events, enquiries ═════════════════════
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS qualification   TEXT;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS employment_type TEXT;        -- Full-time | Part-time | Contract | Locum | Internship
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS visa_sponsorship BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS licensing       TEXT;         -- licence / registration needed (e.g. DHA, MOH, NMC)
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_min      INTEGER;      -- monthly, in the listed currency
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_max      INTEGER;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS featured_until  TIMESTAMPTZ;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS urgent_until    TIMESTAMPTZ;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS status          TEXT NOT NULL DEFAULT 'open';   -- open | closed

-- Courses can now be published by training centres, hospitals and colleges (user_id) and can be paid.
ALTER TABLE trainings ADD COLUMN IF NOT EXISTS user_id     TEXT REFERENCES "user"(id) ON DELETE CASCADE;
ALTER TABLE trainings ADD COLUMN IF NOT EXISTS fee_paise   INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trainings ADD COLUMN IF NOT EXISTS seats       INTEGER;
ALTER TABLE trainings ADD COLUMN IF NOT EXISTS starts_on   DATE;
ALTER TABLE trainings ADD COLUMN IF NOT EXISTS moderation  TEXT NOT NULL DEFAULT 'ok';
ALTER TABLE trainings ADD COLUMN IF NOT EXISTS mod_reason  TEXT;
ALTER TABLE trainings ADD COLUMN IF NOT EXISTS created_at  TIMESTAMPTZ NOT NULL DEFAULT now();

-- Events: paid tickets and capacity.
ALTER TABLE events ADD COLUMN IF NOT EXISTS fee_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE events ADD COLUMN IF NOT EXISTS capacity  INTEGER;

-- Registrations for paid courses / events carry their payment; attendance for participant management.
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS status     TEXT NOT NULL DEFAULT 'confirmed';  -- pending_payment | confirmed | cancelled
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS payment_id INTEGER;
ALTER TABLE enrollments ADD COLUMN IF NOT EXISTS attended   BOOLEAN NOT NULL DEFAULT false;

-- Consulting services offered by consultants, doctors, training centres.
CREATE TABLE IF NOT EXISTS services (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL,
  description  TEXT NOT NULL,
  mode         TEXT NOT NULL DEFAULT 'Online',   -- Online | In-person | Either
  duration_min INTEGER NOT NULL DEFAULT 30,
  fee_paise    INTEGER NOT NULL DEFAULT 0,
  active       BOOLEAN NOT NULL DEFAULT true,
  moderation   TEXT NOT NULL DEFAULT 'ok',
  mod_reason   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id          SERIAL PRIMARY KEY,
  service_id  INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  slot        TIMESTAMPTZ NOT NULL,
  message     TEXT,
  status      TEXT NOT NULL DEFAULT 'requested',  -- pending_payment | requested | confirmed | completed | cancelled
  payment_id  INTEGER,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reviews (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL,      -- course | service | event | vendor
  target_id   TEXT NOT NULL,
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, target_type, target_id)
);

ALTER TABLE vendor_listings ALTER COLUMN rating DROP DEFAULT;

-- Business enquiries and demo requests to vendors (and Nilaa Healthcare AI demo requests, item_id 0).
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS to_user_id TEXT REFERENCES "user"(id) ON DELETE CASCADE;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS unlocked   BOOLEAN NOT NULL DEFAULT true;

-- ═════════════════════ Phase 3: payments & monetisation ═════════════════════
-- Key/value settings the Super Admin edits (prices, commissions, GST, feature switches, company details).
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plans (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  audience     TEXT NOT NULL,              -- doctor | professional | student | hospital | vendor | services | all
  price_paise  INTEGER NOT NULL DEFAULT 0,
  period_days  INTEGER NOT NULL DEFAULT 30,
  trial_days   INTEGER NOT NULL DEFAULT 0,
  features     JSONB NOT NULL DEFAULT '[]',   -- list of feature keys the plan unlocks
  description  TEXT,
  recurring    BOOLEAN NOT NULL DEFAULT false,
  razorpay_plan_id TEXT,
  active       BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS memberships (
  id          SERIAL PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  plan_id     INTEGER NOT NULL REFERENCES plans(id),
  status      TEXT NOT NULL DEFAULT 'active',   -- trial | active | cancelled | expired | pending
  starts_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at     TIMESTAMPTZ NOT NULL,
  razorpay_subscription_id TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS memberships_user_idx ON memberships (user_id, ends_at DESC);

CREATE TABLE IF NOT EXISTS coupons (
  code         TEXT PRIMARY KEY,
  percent_off  INTEGER,
  flat_paise   INTEGER,
  applies_to   TEXT NOT NULL DEFAULT 'all',   -- all | plan | featured_job | urgent_job | ad | course | event | booking | enquiry
  max_uses     INTEGER,
  used         INTEGER NOT NULL DEFAULT 0,
  valid_until  DATE,
  active       BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
  id                  SERIAL PRIMARY KEY,
  user_id             TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  purpose             TEXT NOT NULL,   -- plan | featured_job | urgent_job | ad | enquiry | course | event | booking
  ref_id              TEXT,            -- id of the plan / job / ad / enquiry / course / event / booking
  description         TEXT NOT NULL,
  base_paise          INTEGER NOT NULL,   -- price before discount and GST
  discount_paise      INTEGER NOT NULL DEFAULT 0,
  gst_paise           INTEGER NOT NULL DEFAULT 0,
  amount_paise        INTEGER NOT NULL,   -- charged total
  currency            TEXT NOT NULL DEFAULT 'INR',
  coupon_code         TEXT,
  payee_id            TEXT REFERENCES "user"(id) ON DELETE SET NULL,  -- provider who earns from it (course, event, booking)
  commission_paise    INTEGER NOT NULL DEFAULT 0,                     -- platform's share of a provider payment
  referrer_id         TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  referral_paise      INTEGER NOT NULL DEFAULT 0,
  status              TEXT NOT NULL DEFAULT 'created',  -- created | paid | failed | refunded | partially_refunded
  razorpay_order_id   TEXT UNIQUE,
  razorpay_payment_id TEXT,
  razorpay_subscription_id TEXT,
  refunded_paise      INTEGER NOT NULL DEFAULT 0,
  invoice_no          TEXT UNIQUE,
  buyer_gstin         TEXT,
  settlement_id       INTEGER,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at             TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS payments_user_idx ON payments (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_payee_idx ON payments (payee_id);

-- Payouts to course providers, event organisers and consultants (tracked; paid outside or via Razorpay Route).
CREATE TABLE IF NOT EXISTS settlements (
  id          SERIAL PRIMARY KEY,
  payee_id    TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  gross_paise INTEGER NOT NULL,
  commission_paise INTEGER NOT NULL,
  net_paise   INTEGER NOT NULL,
  reference   TEXT,
  status      TEXT NOT NULL DEFAULT 'paid',
  created_by  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sponsored posts and banner ads with targeting.
CREATE TABLE IF NOT EXISTS ads (
  id           SERIAL PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL DEFAULT 'sponsored',   -- sponsored (in feed) | banner (sidebar)
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  image_url    TEXT,
  link         TEXT,
  target_roles TEXT[] NOT NULL DEFAULT '{}',
  target_specialties TEXT[] NOT NULL DEFAULT '{}',
  target_countries TEXT[] NOT NULL DEFAULT '{}',
  days         INTEGER NOT NULL DEFAULT 7,
  starts_at    TIMESTAMPTZ,
  ends_at      TIMESTAMPTZ,
  status       TEXT NOT NULL DEFAULT 'pending_payment',  -- pending_payment | pending_review | active | rejected | ended
  impressions  INTEGER NOT NULL DEFAULT 0,
  clicks       INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id          TEXT PRIMARY KEY,   -- Razorpay event id (x-razorpay-event-id), for idempotency
  event       TEXT NOT NULL,
  payload     JSONB NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═════════════════════ Phase 4: administration ═════════════════════
CREATE TABLE IF NOT EXISTS audit_log (
  id         SERIAL PRIMARY KEY,
  admin_id   TEXT,
  admin_email TEXT,
  action     TEXT NOT NULL,
  target     TEXT,
  details    JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log (created_at DESC);

CREATE TABLE IF NOT EXISTS outbound_messages (
  id         SERIAL PRIMARY KEY,
  user_id    TEXT,
  channel    TEXT NOT NULL,        -- email | whatsapp
  subject    TEXT,
  status     TEXT NOT NULL,        -- sent | failed | skipped
  error      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ───────────── Security: close Supabase's public Data API ─────────────
-- The app talks to Postgres directly as the table owner, which Row-Level Security does not restrict.
-- Supabase also exposes every table in "public" through its REST/GraphQL API to the anon and authenticated
-- roles. With RLS enabled and no policies those roles can read and change nothing; revoking their
-- privileges closes the path completely, including for tables added later (Better Auth's included).
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity LOOP
    BEGIN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'could not enable RLS on %', t.relname;
    END;
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
  END IF;
END $$;

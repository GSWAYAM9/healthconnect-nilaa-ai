-- HealthConnect — application tables.
-- Better Auth's own tables ("user", "session", "account", "verification")
-- are created by `npm run db:migrate` before this file runs.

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
  rating       NUMERIC(2,1) DEFAULT 4.5,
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

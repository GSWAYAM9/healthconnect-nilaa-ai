import "server-only";
import { query } from "./db";

/**
 * Matching AI for jobs, candidates, connections, CME and vendors.
 * Transparent scoring: every match comes with the reasons it was chosen, so members can trust it.
 */

export type Member = {
  id: string; name?: string | null; role?: string | null; designation?: string | null; organization?: string | null;
  specialty?: string | null; country?: string | null; city?: string | null; experienceYears?: number | null;
  bio?: string | null; interests?: string | null; vendorCategory?: string | null; facilityType?: string | null; memberType?: string | null;
};
export type Scored<T> = T & { score: number; reasons: string[] };

/** Specialties and departments, as they appear in profiles and adverts. */
const SPECIALTY_WORDS: [string, RegExp][] = [
  ["cardiology", /\bcardi(ology|ac|ologist)\b/], ["neurology", /\bneuro(logy|logist|surgery|surgeon)?\b/], ["orthopaedics", /\borthop(a)?edic(s)?\b/],
  ["obstetrics & gynaecology", /\b(obstetric|gyn(a)?ecolog|ob\s*\/?\s*gyn|maternity|midwi)/], ["paediatrics", /\bp(a)?ediatric|neonat|nicu\b/],
  ["oncology", /\boncolog/], ["radiology", /\bradiolog|radiograph|\bmri\b|\bct\b|imaging\b|sonograph/], ["pathology", /\bpatholog|laborator|\blab\b/],
  ["anaesthesiology", /\ban(a)?esthe/], ["emergency medicine", /\bemergency|casualty|\ber\b|trauma\b/], ["critical care", /\bicu\b|critical care|intensiv/],
  ["general surgery", /\bsurg(ery|eon|ical)\b/], ["general medicine", /\b(general|internal) medicine|physician\b|\bgp\b|general practi/],
  ["dermatology", /\bdermatolog/], ["psychiatry", /\bpsychiatr|mental health/], ["ophthalmology", /\bophthalm|optometr/], ["ent", /\bent\b|otolaryng/],
  ["nephrology", /\bnephrolog|dialysis/], ["gastroenterology", /\bgastro/], ["pulmonology", /\bpulmon|respiratory/], ["dentistry", /\bdent(al|ist)/],
  ["physiotherapy", /\bphysio/], ["pharmacy", /\bpharmac/], ["nursing", /\bnurs(e|ing)\b|\brn\b|\bgnm\b/], ["hospital administration", /\badministrat|operations|front office|billing|coding/],
];
const lc = (s: unknown) => (typeof s === "string" ? s.toLowerCase() : "");
export const specialtiesIn = (...texts: unknown[]) => {
  const t = texts.map(lc).join(" ");
  return SPECIALTY_WORDS.filter(([, re]) => re.test(t)).map(([k]) => k);
};
const sameText = (a?: string | null, b?: string | null) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
const interestList = (m: Member) => (m.interests ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const isProvider = (role?: string | null) => role === "doctor" || role === "hospital";
const ALLIED = /pharmac|technician|technologist|radiograph|physio|dietit|therap|paramedic|optometr|lab\b|laborator|coder/i;
/** The job categories a member looks for. */
export function jobCategoriesFor(m: Member): string[] {
  if (m.role === "doctor") return ["doctor"];
  if (m.role === "student") return /nurs/i.test(`${m.memberType ?? ""} ${m.designation ?? ""}`) ? ["nurse"] : /pharm|physio|allied/i.test(m.designation ?? "") ? ["allied"] : ["doctor", "nurse", "allied"];
  if (m.role === "professional") return ALLIED.test(m.designation ?? "") ? ["allied"] : /coder|administ/i.test(m.designation ?? "") ? ["administrative"] : ["nurse", "allied"];
  return [];
}

// ───────────── Job Matching AI ─────────────
type JobRow = {
  id: number; title: string; category: string; subject: string | null; org_name: string; country: string; city: string | null;
  specialty: string | null; salary: string | null; accommodation: boolean; experience_min: number; description: string; created_at: string;
  posted_by: string | null;
};

export function scoreJobForMember(job: JobRow, m: Member): Scored<JobRow> {
  const reasons: string[] = [];
  let score = 0;
  const wants = jobCategoriesFor(m);
  if (wants[0] === job.category) { score += 30; reasons.push(job.category === "doctor" ? "Doctor role" : job.category === "nurse" ? "Nursing role" : job.category === "allied" ? "Allied health role" : "Administration role"); }
  else if (wants.includes(job.category)) { score += 20; reasons.push("Fits your profession"); }
  else return { ...job, score: 0, reasons: [] };

  const mine = specialtiesIn(m.specialty, m.designation, m.bio, m.interests);
  const theirs = specialtiesIn(job.subject, job.specialty, job.title, job.description);
  const common = mine.filter((s) => theirs.includes(s));
  if (common.length) { score += 25; reasons.push(`Your specialty: ${common[0]}`); }
  else if (job.category === "doctor" && mine.length && theirs.length) score -= 15;

  if (sameText(job.city, m.city)) { score += 15; reasons.push(`In ${job.city}`); }
  else if (sameText(job.country, m.country)) { score += 8; reasons.push(`In ${job.country}`); }

  const exp = m.experienceYears ?? null;
  if (exp !== null) {
    if (exp >= job.experience_min) { score += 15; if (job.experience_min) reasons.push(`Your ${exp} yrs meets ${job.experience_min}+`); }
    else score -= 20;
  }
  if (job.accommodation && !sameText(job.city, m.city)) reasons.push("Housing provided");
  return { ...job, score: Math.max(0, Math.min(100, score)), reasons };
}

export async function jobsMatchingMember(m: Member, limit = 20) {
  const jobs = await query<JobRow>(
    `SELECT j.* FROM jobs j WHERE j.moderation='ok' AND j.status='open' AND (j.posted_by IS NULL OR j.posted_by <> $1)
       AND NOT EXISTS (SELECT 1 FROM job_applications a WHERE a.job_id=j.id AND a.user_id=$1)
     ORDER BY j.created_at DESC LIMIT 400`,
    [m.id],
  );
  // Featured jobs get a small boost so paid promotion shows, without overriding fit.
  return jobs.map((j) => { const r = scoreJobForMember(j, m); const f = (j as { featured_until?: string | null }).featured_until; return f && new Date(f) > new Date() && r.score > 0 ? { ...r, score: Math.min(100, r.score + 5) } : r; })
    .filter((j) => j.score >= 30).sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Members who would be a good fit for a job (for the hospital that posted it). */
export async function candidatesForJob(job: JobRow, limit = 10) {
  const roles = job.category === "doctor" ? ["doctor", "student"] : ["professional", "student"];
  const members = await query<Member>(
    `SELECT id, name, role, designation, organization, specialty, country, city, "experienceYears", bio, interests
     FROM "user" WHERE role = ANY($1::text[]) AND id <> COALESCE($2,'') LIMIT 2000`,
    [roles, job.posted_by],
  );
  return members
    .map((m) => ({ member: m, ...scoreJobForMember(job, m) }))
    .filter((r) => r.score >= 40)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => ({ ...r.member, score: r.score, reasons: r.reasons }));
}

// ───────────── Connection AI ─────────────
export async function suggestConnections(m: Member, limit = 12) {
  const rows = await query<Member & { mutual: number; image: string | null }>(
    `SELECT u.id, u.name, u.image, u.role, u.designation, u.organization, u.specialty, u.country, u.city, u."experienceYears", u.interests, u."vendorCategory",
            (SELECT count(*) FROM connections a JOIN connections b ON b.status='accepted' AND a.status='accepted'
               AND (CASE WHEN a.requester_id=$1 THEN a.addressee_id ELSE a.requester_id END) = (CASE WHEN b.requester_id=u.id THEN b.addressee_id ELSE b.requester_id END)
              WHERE (a.requester_id=$1 OR a.addressee_id=$1) AND (b.requester_id=u.id OR b.addressee_id=u.id))::int AS mutual
     FROM "user" u
     WHERE u.id <> $1 AND u.onboarded AND NOT u.suspended
       AND NOT EXISTS (SELECT 1 FROM connections c WHERE (c.requester_id=$1 AND c.addressee_id=u.id) OR (c.requester_id=u.id AND c.addressee_id=$1 AND c.status IN ('accepted','pending')))
       AND u.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id=$1 UNION SELECT blocker_id FROM blocks WHERE blocked_id=$1)
     ORDER BY u."createdAt" DESC LIMIT 1500`,
    [m.id],
  );
  const myInterests = interestList(m);
  const mySpecialties = specialtiesIn(m.specialty, m.designation, m.interests);
  const scored = rows.map((u) => {
    const reasons: string[] = [];
    let score = 0;
    if (u.mutual > 0) { score += Math.min(30, u.mutual * 10); reasons.push(`${u.mutual} mutual connection${u.mutual > 1 ? "s" : ""}`); }
    if (sameText(u.city, m.city)) { score += 20; reasons.push(`Also in ${u.city}`); }
    else if (sameText(u.country, m.country)) score += 6;
    const common = specialtiesIn(u.specialty, u.designation, u.interests).filter((s) => mySpecialties.includes(s));
    if (common.length && u.role !== "vendor") { score += 12; reasons.push(`Also in ${common[0]}`); }
    // Role pairs that work together.
    const pair = `${m.role}>${u.role}`;
    if (pair === "doctor>doctor") { score += 15; reasons.push("Fellow doctor"); }
    if (["doctor>hospital", "professional>hospital"].includes(pair)) { score += 12; reasons.push("Hospital / clinic"); }
    if (["hospital>doctor"].includes(pair)) { score += 12; reasons.push("Doctor"); }
    if (["hospital>professional", "doctor>professional", "professional>doctor"].includes(pair)) { score += 8; reasons.push(u.role === "doctor" ? "Doctor" : "Nurse / allied health"); }
    if (pair === "professional>professional") { score += 8; reasons.push("Fellow healthcare professional"); }
    if (pair === "hospital>hospital") { score += 6; reasons.push("Fellow hospital"); }
    if (isProvider(m.role) && u.role === "vendor" && myInterests.includes("vendors")) { score += 10; reasons.push(`${u.vendorCategory ?? "Healthcare"} supplier`); }
    if (m.role === "vendor" && isProvider(u.role)) { score += 15; reasons.push(u.role === "hospital" ? "Hospital buyer" : "Doctor / clinic owner"); }
    const shared = interestList(u).filter((i) => myInterests.includes(i));
    if (shared.length) { score += Math.min(12, shared.length * 4); reasons.push("Shared interests"); }
    return { ...u, score, reasons: reasons.slice(0, 3) };
  });
  return scored.filter((s) => s.score >= 10).sort((a, b) => b.score - a.score).slice(0, limit);
}

// ───────────── CME AI ─────────────
const AUDIENCE: Record<string, string> = { doctor: "Doctors", professional: "Nurses", hospital: "Administrators", student: "Students" };
export async function cmeFor(m: Member) {
  const audience = m.role === "professional" && ALLIED.test(m.designation ?? "") ? "Allied health" : AUDIENCE[m.role ?? ""] ?? null;
  const mySpecialties = specialtiesIn(m.specialty, m.designation, m.bio, m.interests);
  const trainings = await query<{ id: number; title: string; provider: string; audience: string; format: string; duration: string; price: string | null; description: string; cme_credits: string | null; enrolled: boolean }>(
    `SELECT t.*, EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id=$1 AND e.item_type='training' AND e.item_id=t.id) AS enrolled FROM trainings t LIMIT 300`,
    [m.id],
  );
  const courses = trainings
    .filter((t) => !t.enrolled)
    .map((t) => {
      const reasons: string[] = [];
      let score = 0;
      if (audience && t.audience === audience) { score += 40; reasons.push(`For ${audience.toLowerCase()}`); }
      const common = specialtiesIn(t.title, t.description).filter((s) => mySpecialties.includes(s));
      if (common.length) { score += 30; reasons.push(`Matches ${common[0]}`); }
      if (t.cme_credits) { score += 5; reasons.push(`${t.cme_credits} CME credits`); }
      if (/free/i.test(t.price ?? "")) { score += 5; reasons.push("Free"); }
      return { ...t, score, reasons };
    })
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const events = await query<{ id: number; title: string; kind: string; starts_at: string; location: string; organizer: string }>(
    `SELECT id, title, kind, starts_at, location, organizer FROM events
     WHERE starts_at >= now() AND moderation='ok'
       AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id=$1 AND e.item_type='event' AND e.item_id=events.id)
     ORDER BY (location ILIKE $2 OR location ILIKE 'online') DESC, starts_at LIMIT 5`,
    [m.id, `%${m.city ?? "~"}%`],
  );
  return { courses, events };
}

// ───────────── Vendor Matching AI ─────────────
export async function vendorsForRequirement(req: { title: string; category: string; description: string; location?: string | null; user_id: string }, limit = 10) {
  const listings = await query<{ id: number; user_id: string | null; company: string; category: string; title: string; description: string; price_range: string | null; country: string | null; rating: string | null }>(
    `SELECT id, user_id, company, category, title, description, price_range, country, rating FROM vendor_listings WHERE moderation='ok' LIMIT 2000`,
  );
  const words = new Set(`${req.title} ${req.description}`.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  const scored = listings.map((l) => {
    const reasons: string[] = [];
    let score = 0;
    if (l.category === req.category) { score += 50; reasons.push(`${l.category} supplier`); }
    const lw = new Set(`${l.title} ${l.description}`.toLowerCase().match(/[a-z]{4,}/g) ?? []);
    const overlap = [...words].filter((w) => lw.has(w)).length;
    if (overlap) { score += Math.min(30, overlap * 6); reasons.push("Matches your description"); }
    if (req.location && l.country && req.location.toLowerCase().includes(l.country.toLowerCase())) { score += 10; reasons.push(`Serves ${l.country}`); }
    if (l.rating) score += Number(l.rating);
    return { ...l, score, reasons };
  });
  // One best listing per vendor.
  const best = new Map<string, (typeof scored)[number]>();
  for (const s of scored.filter((x) => x.score >= 30 && x.user_id !== req.user_id)) {
    const k = s.user_id ?? `listing-${s.id}`;
    if (!best.has(k) || best.get(k)!.score < s.score) best.set(k, s);
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Categories a vendor sells in: their profile category plus their listings. */
export async function vendorCategories(vendorId: string, profileCategory?: string | null) {
  const rows = await query<{ category: string }>(`SELECT DISTINCT category FROM vendor_listings WHERE user_id=$1`, [vendorId]);
  return [...new Set([profileCategory, ...rows.map((r) => r.category)].filter(Boolean) as string[])];
}

// ───────────── Marketing AI ─────────────
/** Hospitals and clinics a vendor should reach: open requirements in their categories first, then buyers interested in vendors. */
export async function marketingTargets(vendorId: string, categories: string[], limit = 50) {
  const rows = await query<{ id: string; name: string; organization: string | null; city: string | null; country: string | null; specialty: string | null; bedCount: number | null; open_reqs: number; interested: boolean }>(
    `SELECT u.id, u.name, u.organization, u.city, u.country, u.specialty, u."bedCount",
            (SELECT count(*) FROM purchase_requirements r WHERE r.user_id=u.id AND r.status='open' AND r.category = ANY($2::text[]))::int AS open_reqs,
            (COALESCE(u.interests,'') ILIKE '%vendors%') AS interested
     FROM "user" u WHERE u.role IN ('hospital','doctor') AND u.id <> $1 LIMIT 3000`,
    [vendorId, categories],
  );
  return rows
    .map((r) => {
      const reasons: string[] = [];
      let score = 0;
      if (r.open_reqs) { score += 60; reasons.push(`${r.open_reqs} open requirement${r.open_reqs > 1 ? "s" : ""} in your category`); }
      if (r.interested) { score += 25; reasons.push("Interested in vendors"); }
      if ((r.bedCount ?? 0) >= 100) { score += 10; reasons.push(`${r.bedCount} beds`); }
      return { ...r, score, reasons };
    })
    .filter((r) => r.score >= 25)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

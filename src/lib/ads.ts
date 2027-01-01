import "server-only";
import { query } from "./db";
import { activeFeatures } from "./payments";
import { getSettings } from "./settings";

export type Ad = { id: number; kind: string; title: string; body: string; link: string | null; advertiser: string; image: string | null };

/** Live adverts targeted at this member (role, specialty, country). Counts an impression for each one returned. */
export async function adsFor(u: { id: string; role?: string | null; specialty?: string | null; country?: string | null }, kind: "sponsored" | "banner", limit = 3): Promise<Ad[]> {
  const st = await getSettings();
  if (!st.features.ads) return [];
  if ((await activeFeatures(u.id)).has("ad_free")) return [];
  const rows = await query<Ad>(
    `SELECT a.id, a.kind, a.title, a.body, a.link, COALESCE(x.organization, x.name) AS advertiser, x.image FROM ads a JOIN "user" x ON x.id=a.user_id
     WHERE a.status='active' AND a.kind=$1 AND a.starts_at <= now() AND a.ends_at > now() AND a.user_id <> $2
       AND (cardinality(a.target_roles)=0 OR $3 = ANY(a.target_roles))
       AND (cardinality(a.target_specialties)=0 OR $4 = ANY(a.target_specialties))
       AND (cardinality(a.target_countries)=0 OR $5 = ANY(a.target_countries))
     ORDER BY random() LIMIT $6`, [kind, u.id, u.role ?? "", u.specialty ?? "", u.country ?? "", limit]).catch(() => []);
  if (rows.length) await query(`UPDATE ads SET impressions = impressions + 1 WHERE id = ANY($1::int[])`, [rows.map((r) => r.id)]).catch(() => {});
  return rows;
}

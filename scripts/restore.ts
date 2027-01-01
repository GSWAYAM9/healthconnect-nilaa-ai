/**
 * Restores tables from a backup folder made by scripts/backup.ts into an EMPTY database (run db:migrate first).
 *   npm run db:restore -- ./backups/<timestamp> [--confirm]
 * Without --confirm it only shows what it would insert.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

// Parents before children so foreign keys are satisfied.
const FIRST = ["user", "account", "session", "verification", "plans", "posts", "jobs", "vendor_listings", "trainings", "events", "services", "purchase_requirements", "ads", "payments"];

async function main() {
  for (const f of [".env.local", ".env"]) { try { process.loadEnvFile(join(process.cwd(), f)); } catch { /* not present */ } }
  const dir = process.argv[2];
  if (!dir) throw new Error("Usage: npm run db:restore -- <backup folder> [--confirm]");
  const confirm = process.argv.includes("--confirm");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json.gz")).map((f) => f.replace(/\.json\.gz$/, ""));
  const order = [...FIRST.filter((t) => files.includes(t)), ...files.filter((t) => !FIRST.includes(t)).sort()];
  const { pool } = await import("../src/lib/db");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET session_replication_role = replica"); // skip FK checks during bulk load
    for (const t of order) {
      const rows = JSON.parse(gunzipSync(readFileSync(join(dir, `${t}.json.gz`))).toString(), (_k, v) => (v && typeof v === "object" && "$b64" in v ? Buffer.from(v.$b64, "base64") : v)) as Record<string, unknown>[];
      console.log(`  ${t}: ${rows.length}${confirm ? "" : " (dry run)"}`);
      if (!confirm) continue;
      for (const r of rows) {
        const cols = Object.keys(r);
        const vals = cols.map((c) => (r[c] !== null && typeof r[c] === "object" && !(r[c] instanceof Buffer) && !(r[c] instanceof Date) ? JSON.stringify(r[c]) : r[c]));
        await client.query(`INSERT INTO "${t}" (${cols.map((c) => `"${c}"`).join(",")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(",")}) ON CONFLICT DO NOTHING`, vals);
      }
    }
    await client.query("SET session_replication_role = DEFAULT");
    if (confirm) {
      // Move id sequences past the restored rows.
      await client.query(`DO $$ DECLARE r record; BEGIN FOR r IN SELECT c.relname AS t, a.attname AS col, pg_get_serial_sequence(quote_ident(c.relname), a.attname) AS seq
        FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind='r' AND pg_get_serial_sequence(quote_ident(c.relname), a.attname) IS NOT NULL LOOP
        EXECUTE format('SELECT setval(%L, COALESCE((SELECT max(%I) FROM %I), 0) + 1, false)', r.seq, r.col, r.t); END LOOP; END $$`);
    }
    await client.query(confirm ? "COMMIT" : "ROLLBACK");
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); await pool.end(); }
  console.log(confirm ? "✓ Restored" : "Dry run only. Add --confirm to restore.");
}
main().catch((e) => { console.error(e); process.exit(1); });

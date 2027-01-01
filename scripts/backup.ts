/**
 * Exports every HealthConnect table to a timestamped folder of JSON files (gzip), for backups and migrations.
 *   npm run db:backup                 → ./backups/<timestamp>/
 *   npm run db:backup -- --out /path
 * Restore a table with scripts/restore.ts. Supabase also keeps daily backups on paid plans (and point-in-time
 * recovery as an add-on); this script is an extra, portable copy you control.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

async function main() {
  for (const f of [".env.local", ".env"]) { try { process.loadEnvFile(join(process.cwd(), f)); } catch { /* not present */ } }
  const { pool } = await import("../src/lib/db");
  const i = process.argv.indexOf("--out");
  const dir = join(i > -1 ? process.argv[i + 1] : join(process.cwd(), "backups"), new Date().toISOString().replace(/[:.]/g, "-"));
  mkdirSync(dir, { recursive: true });
  const tables = (await pool.query<{ tablename: string }>(`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`)).rows.map((r) => r.tablename);
  const manifest: Record<string, number> = {};
  for (const t of tables) {
    const rows = (await pool.query(`SELECT * FROM "${t}"`)).rows;
    // BYTEA columns (photos, documents) are stored as base64.
    const json = JSON.stringify(rows, (_k, v) => (v && typeof v === "object" && v.type === "Buffer" && Array.isArray(v.data) ? { $b64: Buffer.from(v.data).toString("base64") } : v));
    writeFileSync(join(dir, `${t}.json.gz`), gzipSync(json));
    manifest[t] = rows.length;
    console.log(`  ${t}: ${rows.length}`);
  }
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ created: new Date().toISOString(), tables: manifest }, null, 2));
  await pool.end();
  console.log(`✓ Backup written to ${dir}`);
}
main().catch((e) => { console.error(e); process.exit(1); });

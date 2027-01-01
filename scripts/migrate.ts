/**
 * Creates/updates every table the app needs.
 *   npm run db:migrate
 * Safe to run more than once. (The app also applies the schema by itself on first use.)
 */
import { join } from "node:path";
import { getMigrations } from "better-auth/db/migration";

async function main() {
  for (const f of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(join(process.cwd(), f));
    } catch {
      /* file not present */
    }
  }

  const { auth } = await import("../src/lib/auth");
  const { pool } = await import("../src/lib/db");

  console.log("→ Better Auth tables…");
  const { runMigrations, toBeCreated, toBeAdded } = await getMigrations(auth.options);
  if (toBeCreated.length || toBeAdded.length) {
    await runMigrations();
    console.log(`  created ${toBeCreated.length} table(s), altered ${toBeAdded.length}`);
  } else {
    console.log("  already up to date");
  }

  console.log("→ App tables…");
  const { SCHEMA_SQL } = await import("../src/lib/schema-sql");
  await pool.query(SCHEMA_SQL);

  await pool.end();
  console.log("✓ Database ready");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

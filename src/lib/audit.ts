import "server-only";
import { query } from "./db";

/** Records an administrative action (who, what, on which record). Never throws. */
export async function audit(admin: { id: string; email: string }, action: string, target: string | null, details?: Record<string, unknown>) {
  await query(`INSERT INTO audit_log (admin_id, admin_email, action, target, details) VALUES ($1,$2,$3,$4,$5)`,
    [admin.id, admin.email, action, target, details ? JSON.stringify(details) : null]).catch((e) => console.error("audit failed", (e as Error).message));
}

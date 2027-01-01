import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isAdminEmail } from "@/lib/admin";
import { queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Serves a document to signed-in members. Verification documents are only for their owner and admins. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(id)) return new Response("Not found", { status: 404 });
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Please sign in", { status: 401 });
  const row = await queryOne<{ user_id: string; purpose: string; name: string; mime: string; data: Buffer }>(
    `SELECT user_id, purpose, name, mime, data FROM documents WHERE id=$1`, [id]);
  if (!row) return new Response("Not found", { status: 404 });
  if (row.purpose === "verification" && row.user_id !== session.user.id && !isAdminEmail(session.user.email)) return new Response("Not found", { status: 404 });
  const inline = row.mime === "application/pdf" || row.mime.startsWith("image/");
  return new Response(new Uint8Array(row.data), {
    headers: {
      "content-type": row.mime,
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${row.name.replace(/"/g, "")}"`,
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; plugin-types application/pdf",
    },
  });
}

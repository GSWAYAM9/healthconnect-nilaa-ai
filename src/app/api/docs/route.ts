import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { randomBytes } from "node:crypto";
import { auth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

// Vercel functions accept request bodies up to 4.5 MB.
const MAX_BYTES = 4 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
};

/** Checks the file's first bytes so a renamed file can't pass as a PDF or Office document. */
function sniffOk(buf: Buffer, ext: string) {
  if (ext === "pdf") return buf.subarray(0, 5).toString("ascii") === "%PDF-";
  if (["docx", "pptx", "xlsx"].includes(ext)) return buf[0] === 0x50 && buf[1] === 0x4b; // zip container
  if (ext === "png") return buf[0] === 0x89 && buf[1] === 0x50;
  if (ext === "jpg" || ext === "jpeg") return buf[0] === 0xff && buf[1] === 0xd8;
  return false;
}

/** Uploads a document. multipart/form-data: file, purpose = post | verification. */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM documents WHERE user_id=$1 AND created_at > now() - interval '1 hour'`, [session.user.id]);
  if ((recent?.n ?? 0) >= 30) return NextResponse.json({ error: "You've uploaded a lot of files this hour. Please try again later." }, { status: 429 });
  const fd = await req.formData().catch(() => null);
  const file = fd?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  const purpose = fd?.get("purpose") === "verification" ? "verification" : "post";
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const allowed = purpose === "verification" ? ["pdf", "jpg", "jpeg", "png"] : ["pdf", "docx", "pptx", "xlsx"];
  if (!allowed.includes(ext)) return NextResponse.json({ error: `Upload a ${allowed.map((x) => x.toUpperCase()).join(", ")} file.` }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Files can be up to 4 MB." }, { status: 413 });
  const buf = Buffer.from(await file.arrayBuffer());
  if (!sniffOk(buf, ext)) return NextResponse.json({ error: "That file doesn't look like a valid document." }, { status: 400 });
  const id = randomBytes(12).toString("base64url");
  const name = file.name.replace(/[^\w .()-]/g, "_").slice(0, 120) || `document.${ext}`;
  await query(`INSERT INTO documents (id, user_id, purpose, name, mime, size, data) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [id, session.user.id, purpose, name, TYPES[ext], buf.length, buf]);
  return NextResponse.json({ type: "document", url: `/api/docs/${id}`, name, size: buf.length });
}

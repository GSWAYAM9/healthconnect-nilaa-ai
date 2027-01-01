"use server";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";

const s = (fd: FormData, k: string, max = 200) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};
const back = (kind: "ok" | "error", msg: string) => redirect(`/dashboard/verification?${kind}=${encodeURIComponent(msg)}`);

/** A member asks to be verified: registration / licence number, issuing authority and a supporting document. */
export async function requestVerification(fd: FormData) {
  const u = await requireUser();
  if ((u as { verified?: boolean }).verified) back("ok", "Your account is already verified.");
  const open = await queryOne(`SELECT 1 FROM verification_requests WHERE user_id=$1 AND status='pending'`, [u.id]);
  if (open) back("error", "You already have a request waiting for review.");
  const regNo = s(fd, "registration_no", 80);
  const authority = s(fd, "authority", 120);
  if (!regNo || !authority) back("error", "Enter your registration or licence number and who issued it.");
  let docUrl: string | null = null;
  const file = fd.get("document");
  if (file instanceof File && file.size > 0) {
    const ext = (file.name.split(".").pop() ?? "").toLowerCase();
    if (!["pdf", "jpg", "jpeg", "png"].includes(ext)) back("error", "Upload the document as a PDF, JPG or PNG.");
    if (file.size > 4 * 1024 * 1024) back("error", "The document can be up to 4 MB.");
    const buf = Buffer.from(await file.arrayBuffer());
    const ok = ext === "pdf" ? buf.subarray(0, 5).toString("ascii") === "%PDF-" : ext === "png" ? buf[0] === 0x89 : buf[0] === 0xff && buf[1] === 0xd8;
    if (!ok) back("error", "That file doesn't look like a valid PDF or image.");
    const id = randomBytes(12).toString("base64url");
    const mime = ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : "image/jpeg";
    await query(`INSERT INTO documents (id, user_id, purpose, name, mime, size, data) VALUES ($1,$2,'verification',$3,$4,$5,$6)`,
      [id, u.id, file.name.replace(/[^\w .()-]/g, "_").slice(0, 120), mime, buf.length, buf]);
    docUrl = `/api/docs/${id}`;
  } else {
    back("error", "Attach a copy of your registration certificate or licence.");
  }
  const kind = ["hospital", "vendor", "services"].includes(u.role ?? "") ? "institutional" : "professional";
  await query(`INSERT INTO verification_requests (user_id, kind, registration_no, authority, document_url, note) VALUES ($1,$2,$3,$4,$5,$6)`,
    [u.id, kind, regNo, authority, docUrl, s(fd, "note", 500) || null]);
  revalidatePath("/dashboard/verification");
  back("ok", "Submitted. You'll get a notification once our team has reviewed it.");
}

"use server";
import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { notifyMany } from "@/lib/notify";

const s = (fd: FormData, k: string, max = 300) => { const v = fd.get(k); return typeof v === "string" ? v.trim().slice(0, max) : ""; };

/** Demo request for Nilaa Healthcare AI: saved as an enquiry and sent to the admins. */
export async function requestNilaaDemo(fd: FormData) {
  const u = await requireUser();
  const meta = { org: s(fd, "org", 160), phone: s(fd, "phone", 40), size: s(fd, "size", 60), when: s(fd, "when", 120) };
  await query(`INSERT INTO enquiries (user_id, item_type, item_id, details, meta) VALUES ($1,'nilaa_demo',0,$2,$3)`, [u.id, s(fd, "details", 1500) || null, JSON.stringify(meta)]);
  const emails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (emails.length) {
    const admins = await query<{ id: string }>(`SELECT id FROM "user" WHERE lower(email) = ANY($1::text[])`, [emails]);
    await notifyMany(admins.map((a) => a.id), "enquiry", `Nilaa Healthcare AI demo request: ${meta.org || u.name}`, `${u.name} · ${meta.phone}`, "/dashboard/admin?tab=enquiries");
  }
  redirect("/dashboard/nilaa-ai?ok=" + encodeURIComponent("Demo request sent."));
}

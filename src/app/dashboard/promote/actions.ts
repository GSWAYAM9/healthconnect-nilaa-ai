"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { moderate } from "@/lib/moderation";

const s = (fd: FormData, k: string, max = 300) => { const v = fd.get(k); return typeof v === "string" ? v.trim().slice(0, max) : ""; };
const list = (fd: FormData, k: string) => fd.getAll(k).map(String).map((x) => x.trim()).filter(Boolean).slice(0, 30);

export async function createAd(fd: FormData) {
  const u = await requireUser();
  const title = s(fd, "title", 100), body = s(fd, "body", 500);
  if (!title || !body) redirect(`/dashboard/promote?error=${encodeURIComponent("Add a headline and text.")}`);
  let link = s(fd, "link", 400);
  if (link) { try { const x = new URL(link); if (!["https:", "http:"].includes(x.protocol)) link = ""; } catch { link = ""; } }
  const m = await moderate(`${title}\n${body}`, "advertisement", u.id);
  if (m.status !== "ok") redirect(`/dashboard/promote?error=${encodeURIComponent(`This advert can't run: ${m.reason ?? "please edit it"}.`)}`);
  const days = Math.min(90, Math.max(1, Number(s(fd, "days", 3)) || 7));
  const countries = s(fd, "countries", 300).split(",").map((x) => x.trim()).filter(Boolean).slice(0, 20);
  await query(`INSERT INTO ads (user_id, kind, title, body, link, target_roles, target_specialties, target_countries, days) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [u.id, s(fd, "kind", 20) === "banner" ? "banner" : "sponsored", title, body, link || null, list(fd, "roles"), list(fd, "specialties"), countries, days]);
  revalidatePath("/dashboard/promote");
  redirect(`/dashboard/promote?ok=${encodeURIComponent("Advert saved. Pay to send it for review; it goes live once approved.")}`);
}

export async function deleteAd(fd: FormData) {
  const u = await requireUser();
  await query(`DELETE FROM ads WHERE id=$1 AND user_id=$2 AND status IN ('pending_payment','rejected','ended')`, [Number(fd.get("id")) || 0, u.id]);
  revalidatePath("/dashboard/promote");
}

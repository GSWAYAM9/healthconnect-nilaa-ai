"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query, queryOne } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { notify } from "@/lib/notify";
import { relation } from "@/lib/network";

const str = (fd: FormData, k: string, max = 500) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};
function refresh() {
  for (const p of ["/dashboard", "/dashboard/connections", "/dashboard/network"]) revalidatePath(p);
  revalidatePath("/dashboard/people/[id]", "page");
}

/** Sends a connection request (and follows the member, so their posts show in the network feed). */
export async function requestConnection(fd: FormData) {
  const u = await requireUser();
  const target = str(fd, "userId", 64);
  if (!target || target === u.id) return;
  const rel = await relation(u.id, target);
  if (rel.blockedByMe || rel.blockedMe || rel.connected || rel.pendingOut) return refresh();
  if (rel.pendingIn) {
    // They already asked me: connecting back accepts.
    await query(`UPDATE connections SET status='accepted', responded_at=now() WHERE requester_id=$1 AND addressee_id=$2`, [target, u.id]);
    await notify(target, "follow", `${u.name} accepted your connection request`, u.organization ?? null, `/dashboard/people/${u.id}`);
    return refresh();
  }
  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM connections WHERE requester_id=$1 AND created_at > now() - interval '1 day'`, [u.id]);
  if ((recent?.n ?? 0) >= 100) redirect(`/dashboard/connections?error=${encodeURIComponent("You've sent 100 requests today. Please try again tomorrow.")}`);
  const exists = await queryOne(`SELECT 1 FROM "user" WHERE id=$1`, [target]);
  if (!exists) return;
  await query(
    `INSERT INTO connections (requester_id, addressee_id, note) VALUES ($1,$2,$3)
     ON CONFLICT (requester_id, addressee_id) DO UPDATE SET status='pending', note=EXCLUDED.note, created_at=now(), responded_at=NULL`,
    [u.id, target, str(fd, "note", 300) || null],
  );
  await query(`INSERT INTO follows (follower_id, following_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [u.id, target]);
  await notify(target, "follow", `${u.name} wants to connect`, [u.designation, u.organization].filter(Boolean).join(" · ") || null, "/dashboard/connections?tab=invitations");
  refresh();
}

export async function respondConnection(fd: FormData) {
  const u = await requireUser();
  const from = str(fd, "userId", 64);
  const accept = str(fd, "decision", 10) === "accept";
  const rows = await query(`UPDATE connections SET status=$1, responded_at=now() WHERE requester_id=$2 AND addressee_id=$3 AND status='pending' RETURNING 1`,
    [accept ? "accepted" : "declined", from, u.id]);
  if (rows.length && accept) {
    await query(`INSERT INTO follows (follower_id, following_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [u.id, from]);
    await notify(from, "follow", `${u.name} accepted your connection request`, "You can now message each other.", `/dashboard/network?tab=messages&with=${u.id}`);
  }
  refresh();
}

/** Withdraws my pending request or removes an accepted connection. */
export async function removeConnection(fd: FormData) {
  const u = await requireUser();
  const other = str(fd, "userId", 64);
  await query(`DELETE FROM connections WHERE (requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1 AND status='accepted')`, [u.id, other]);
  refresh();
}

export async function toggleBlock(fd: FormData) {
  const u = await requireUser();
  const other = str(fd, "userId", 64);
  if (!other || other === u.id) return;
  const del = await query(`DELETE FROM blocks WHERE blocker_id=$1 AND blocked_id=$2 RETURNING 1`, [u.id, other]);
  if (!del.length) {
    await query(`INSERT INTO blocks (blocker_id, blocked_id) SELECT $1, id FROM "user" WHERE id=$2 ON CONFLICT DO NOTHING`, [u.id, other]);
    // A block ends the connection and follows both ways.
    await query(`DELETE FROM connections WHERE (requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1)`, [u.id, other]);
    await query(`DELETE FROM follows WHERE (follower_id=$1 AND following_id=$2) OR (follower_id=$2 AND following_id=$1)`, [u.id, other]);
  }
  refresh();
  revalidatePath("/dashboard/settings");
}

const REPORT_TYPES = ["user", "post", "comment", "job", "listing", "event", "course", "service", "message"];

/** Report a member or content to the Super Admin. Returns to the page it came from. */
export async function reportContent(fd: FormData) {
  const u = await requireUser();
  const type = str(fd, "target_type", 20);
  const id = str(fd, "target_id", 64);
  const reason = str(fd, "reason", 80);
  if (!REPORT_TYPES.includes(type) || !id || !reason) throw new Error("Bad report");
  const dup = await queryOne(`SELECT 1 FROM reports WHERE reporter_id=$1 AND target_type=$2 AND target_id=$3 AND status='open'`, [u.id, type, id]);
  if (!dup) await query(`INSERT INTO reports (reporter_id, target_type, target_id, reason, details) VALUES ($1,$2,$3,$4,$5)`, [u.id, type, id, reason, str(fd, "details", 1000) || null]);
  if (str(fd, "block", 5) === "on" && type === "user") {
    await query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [u.id, id]);
  }
  const back = str(fd, "back", 300);
  redirect(`${back.startsWith("/dashboard") ? back : "/dashboard"}${back.includes("?") ? "&" : "?"}ok=${encodeURIComponent("Thanks — our team will review your report.")}`);
}

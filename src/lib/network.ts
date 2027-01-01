import "server-only";
import { query, queryOne } from "./db";

export type Relation = {
  connected: boolean; pendingOut: boolean; pendingIn: boolean; following: boolean; blockedByMe: boolean; blockedMe: boolean;
};

/** How I stand with another member: connection state, follow, blocks. */
export async function relation(me: string, other: string): Promise<Relation> {
  const r = await queryOne<Relation>(
    `SELECT EXISTS (SELECT 1 FROM connections WHERE status='accepted' AND ((requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1))) AS connected,
            EXISTS (SELECT 1 FROM connections WHERE status='pending' AND requester_id=$1 AND addressee_id=$2) AS "pendingOut",
            EXISTS (SELECT 1 FROM connections WHERE status='pending' AND requester_id=$2 AND addressee_id=$1) AS "pendingIn",
            EXISTS (SELECT 1 FROM follows WHERE follower_id=$1 AND following_id=$2) AS following,
            EXISTS (SELECT 1 FROM blocks WHERE blocker_id=$1 AND blocked_id=$2) AS "blockedByMe",
            EXISTS (SELECT 1 FROM blocks WHERE blocker_id=$2 AND blocked_id=$1) AS "blockedMe"`,
    [me, other],
  );
  return r ?? { connected: false, pendingOut: false, pendingIn: false, following: false, blockedByMe: false, blockedMe: false };
}

/** SQL fragment: ids hidden from `$n` because of a block in either direction. */
export const hiddenIdsSql = (p: string) =>
  `(SELECT blocked_id FROM blocks WHERE blocker_id=${p} UNION SELECT blocker_id FROM blocks WHERE blocked_id=${p})`;

/**
 * Private messages are for accepted connections. A business relationship also opens a conversation:
 * a job application, a quotation, a booking, an enquiry or a course / event registration between the two.
 */
export async function canMessage(me: string, other: string): Promise<{ ok: boolean; reason?: string }> {
  const rel = await relation(me, other);
  if (rel.blockedByMe) return { ok: false, reason: "You blocked this member. Unblock them to send messages." };
  if (rel.blockedMe) return { ok: false, reason: "You can't message this member." };
  if (rel.connected) return { ok: true };
  const biz = await queryOne(
    `SELECT 1 WHERE
       EXISTS (SELECT 1 FROM job_applications a JOIN jobs j ON j.id=a.job_id WHERE (a.user_id=$1 AND j.posted_by=$2) OR (a.user_id=$2 AND j.posted_by=$1))
    OR EXISTS (SELECT 1 FROM requirement_quotes q JOIN purchase_requirements r ON r.id=q.requirement_id WHERE (q.vendor_id=$1 AND r.user_id=$2) OR (q.vendor_id=$2 AND r.user_id=$1))
    OR EXISTS (SELECT 1 FROM bookings b JOIN services s ON s.id=b.service_id WHERE (b.user_id=$1 AND s.user_id=$2) OR (b.user_id=$2 AND s.user_id=$1))
    OR EXISTS (SELECT 1 FROM enquiries e WHERE (e.user_id=$1 AND e.to_user_id=$2) OR (e.user_id=$2 AND e.to_user_id=$1))
    OR EXISTS (SELECT 1 FROM messages m WHERE m.sender_id=$2 AND m.receiver_id=$1)`,
    [me, other],
  );
  if (biz) return { ok: true };
  return { ok: false, reason: rel.pendingOut ? "Your connection request is pending. You can message once it's accepted." : "Connect first: messaging opens once your connection request is accepted." };
}

export async function connectionCount(userId: string) {
  const r = await queryOne<{ n: number }>(
    `SELECT count(*)::int AS n FROM connections WHERE status='accepted' AND (requester_id=$1 OR addressee_id=$1)`, [userId]);
  return r?.n ?? 0;
}

export async function pendingInvites(userId: string) {
  return query<{ id: string; name: string; image: string | null; designation: string | null; organization: string | null; note: string | null; created_at: string; verified: boolean }>(
    `SELECT u.id, u.name, u.image, u.designation, u.organization, u.verified, c.note, c.created_at
     FROM connections c JOIN "user" u ON u.id=c.requester_id
     WHERE c.addressee_id=$1 AND c.status='pending' ORDER BY c.created_at DESC`, [userId]);
}

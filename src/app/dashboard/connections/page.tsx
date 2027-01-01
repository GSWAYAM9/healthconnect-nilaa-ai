import Link from "next/link";
import { Users } from "lucide-react";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { suggestConnections } from "@/lib/matching";
import { relation, type Relation } from "@/lib/network";
import { Avatar, Empty, PageHeader, Tabs, fmtDate } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { ConnectButton } from "@/components/network/ConnectButton";
import { VerifiedBadge } from "@/components/network/VerifiedBadge";
import { toggleFollow } from "../actions";
import { removeConnection, toggleBlock } from "../network-actions";

export const metadata = { title: "My Network – HealthConnect" };

type Person = { id: string; name: string; image: string | null; role: string | null; designation: string | null; organization: string | null; city: string | null; country: string | null; verified?: boolean; memberType?: string | null };
const NONE: Relation = { connected: false, pendingOut: false, pendingIn: false, following: false, blockedByMe: false, blockedMe: false };

function PersonCard({ p, rel, reasons, score, extra }: { p: Person; rel: Relation; reasons?: string[]; score?: number; extra?: React.ReactNode }) {
  return (
    <div className="card flex flex-col p-5">
      <div className="flex items-center gap-3">
        <Link href={`/dashboard/people/${p.id}`}><Avatar name={p.name} image={p.image} size={46} /></Link>
        <div className="min-w-0">
          <Link href={`/dashboard/people/${p.id}`} className="flex items-center gap-1 truncate font-semibold hover:underline">{p.name} {p.verified && <VerifiedBadge size={14} />}</Link>
          <p className="truncate text-xs text-ink-900/55">{[p.designation, p.organization].filter(Boolean).join(" · ") || p.memberType || "Member"}</p>
          <p className="truncate text-xs text-ink-900/45">{[p.city, p.country].filter(Boolean).join(", ")}</p>
        </div>
      </div>
      {reasons && reasons.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{reasons.map((r) => <span key={r} className="chip">{r}</span>)}</div>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <ConnectButton userId={p.id} rel={rel} showMessage />
        {extra}
        {score !== undefined && <span className="ml-auto text-xs font-semibold text-ink-900/45">{Math.min(99, score)}% fit</span>}
      </div>
    </div>
  );
}

const TABS = ["suggested", "invitations", "connections", "sent", "following", "followers", "blocked"] as const;
type Tab = (typeof TABS)[number];

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<{ tab?: string; ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "suggested";
  const u = await requireUser();
  const [c] = await query<Record<string, number>>(
    `SELECT (SELECT count(*) FROM connections WHERE status='accepted' AND (requester_id=$1 OR addressee_id=$1))::int AS connections,
            (SELECT count(*) FROM connections WHERE status='pending' AND addressee_id=$1)::int AS invitations,
            (SELECT count(*) FROM connections WHERE status='pending' AND requester_id=$1)::int AS sent,
            (SELECT count(*) FROM follows WHERE follower_id=$1)::int AS following,
            (SELECT count(*) FROM follows WHERE following_id=$1)::int AS followers,
            (SELECT count(*) FROM blocks WHERE blocker_id=$1)::int AS blocked`, [u.id]);

  return (
    <>
      <PageHeader icon={Users} accent="bg-sky-500" title="My Network"
        subtitle="Send connection requests, accept invitations, and message people once you're connected. Connection AI suggests people you should know." />
      <Tabs base="/dashboard/connections" current={tab} tabs={[
        { id: "suggested", label: "✨ Suggested" },
        { id: "invitations", label: `Invitations${c.invitations ? ` (${c.invitations})` : ""}` },
        { id: "connections", label: `Connections (${c.connections})` },
        { id: "sent", label: `Sent (${c.sent})` },
        { id: "following", label: `Following (${c.following})` },
        { id: "followers", label: `Followers (${c.followers})` },
        { id: "blocked", label: `Blocked (${c.blocked})` },
      ]} />
      {tab === "suggested" && <Suggested me={u} />}
      {tab !== "suggested" && <List userId={u.id} tab={tab} />}
    </>
  );
}

async function Suggested({ me }: { me: Parameters<typeof suggestConnections>[0] }) {
  const people = await suggestConnections(me, 18);
  if (!people.length) return <Empty title="No suggestions yet" hint="As more doctors, nurses, hospitals and vendors join, recommendations will appear here." />;
  const rels = await Promise.all(people.map((p) => relation(me.id, p.id)));
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {people.map((p, i) => <PersonCard key={p.id} p={p as unknown as Person} rel={rels[i]} reasons={p.reasons} score={p.score} />)}
    </div>
  );
}

const COLS = `u.id, u.name, u.image, u.role, u.designation, u.organization, u.city, u.country, u.verified, u."memberType"`;

async function List({ userId, tab }: { userId: string; tab: Exclude<Tab, "suggested"> }) {
  const sql: Record<typeof tab, string> = {
    invitations: `SELECT ${COLS}, c.note, c.created_at FROM connections c JOIN "user" u ON u.id=c.requester_id WHERE c.addressee_id=$1 AND c.status='pending' ORDER BY c.created_at DESC`,
    connections: `SELECT ${COLS}, NULL AS note, COALESCE(c.responded_at, c.created_at) AS created_at FROM connections c JOIN "user" u ON u.id = CASE WHEN c.requester_id=$1 THEN c.addressee_id ELSE c.requester_id END
                  WHERE c.status='accepted' AND (c.requester_id=$1 OR c.addressee_id=$1) ORDER BY created_at DESC`,
    sent: `SELECT ${COLS}, c.note, c.created_at FROM connections c JOIN "user" u ON u.id=c.addressee_id WHERE c.requester_id=$1 AND c.status='pending' ORDER BY c.created_at DESC`,
    following: `SELECT ${COLS}, NULL AS note, f.created_at FROM follows f JOIN "user" u ON u.id=f.following_id WHERE f.follower_id=$1 ORDER BY f.created_at DESC`,
    followers: `SELECT ${COLS}, NULL AS note, f.created_at FROM follows f JOIN "user" u ON u.id=f.follower_id WHERE f.following_id=$1 ORDER BY f.created_at DESC`,
    blocked: `SELECT ${COLS}, NULL AS note, b.created_at FROM blocks b JOIN "user" u ON u.id=b.blocked_id WHERE b.blocker_id=$1 ORDER BY b.created_at DESC`,
  };
  const rows = await query<Person & { note: string | null; created_at: string }>(sql[tab], [userId]);
  const empty: Record<typeof tab, [string, string]> = {
    invitations: ["No pending invitations", "When someone asks to connect, you'll see it here and get a notification."],
    connections: ["No connections yet", "Send requests from the Suggested tab. Messaging opens once a request is accepted."],
    sent: ["No pending requests", "Requests you send wait here until they're accepted."],
    following: ["You're not following anyone yet", "Follow people to see their posts in your feed without connecting."],
    followers: ["No followers yet", "Share posts and connect with people to grow your network."],
    blocked: ["You haven't blocked anyone", "Blocked members can't message you or see you in suggestions, and their posts are hidden from you."],
  };
  if (!rows.length) return <Empty title={empty[tab][0]} hint={empty[tab][1]} />;
  const rels = tab === "blocked" ? rows.map(() => ({ ...NONE, blockedByMe: true })) : await Promise.all(rows.map((p) => relation(userId, p.id)));
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((p, i) => (
        <PersonCard key={p.id} p={p} rel={rels[i]}
          reasons={[p.note && `“${p.note}”`, tab === "invitations" || tab === "sent" ? `Sent ${fmtDate(p.created_at)}` : null].filter(Boolean) as string[]}
          extra={
            tab === "blocked" ? (
              <form action={toggleBlock}><input type="hidden" name="userId" value={p.id} /><SubmitButton className="btn-ghost btn-sm">Unblock</SubmitButton></form>
            ) : tab === "connections" ? (
              <form action={removeConnection}><input type="hidden" name="userId" value={p.id} /><SubmitButton className="btn-ghost btn-sm">Remove</SubmitButton></form>
            ) : tab === "following" ? (
              <form action={toggleFollow}><input type="hidden" name="userId" value={p.id} /><SubmitButton className="btn-ghost btn-sm">Unfollow</SubmitButton></form>
            ) : null
          } />
      ))}
    </div>
  );
}

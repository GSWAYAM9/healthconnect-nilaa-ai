import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { moderate } from "@/lib/moderation";
import { VIDEO_HOST, youtubeId, type Media } from "@/lib/posts";

const TAGS = ["Clinical case", "Research", "Technology", "Wellbeing", "Careers", "Events", "Question", "Hiring", "Products", "Announcement"];

async function me() {
  const s = await auth.api.getSession({ headers: await headers() });
  return s?.user ?? null;
}

/** Creates a post or article. Body: { kind, title?, content, tag?, media: Media[] } */
export async function POST(req: Request) {
  const u = await me();
  if (!u) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { kind?: string; title?: string; content?: string; tag?: string; media?: Media[]; shareOf?: number };
  const kind = b.kind === "article" ? "article" : "post";
  const title = kind === "article" ? String(b.title ?? "").replace(/\s+/g, " ").trim().slice(0, 150) : null;
  const content = String(b.content ?? "").replace(/\r/g, "").replace(/\n{4,}/g, "\n\n\n").trim().slice(0, kind === "article" ? 20000 : 3000);
  const tag = TAGS.includes(String(b.tag)) ? String(b.tag) : null;

  // Media: up to 6 photos uploaded by this member, or one video (uploaded to Blob, or a YouTube link).
  const media: Media[] = [];
  const raw = Array.isArray(b.media) ? b.media.slice(0, 6) : [];
  const imageIds = raw.filter((m) => m?.type === "image").map((m) => String(m.url).match(/^\/api\/media\/([A-Za-z0-9_-]{10,40})$/)?.[1]).filter(Boolean) as string[];
  if (imageIds.length) {
    const own = await query<{ id: string; width: number | null; height: number | null }>(`SELECT id, width, height FROM post_images WHERE user_id=$1 AND id = ANY($2::text[])`, [u.id, imageIds]);
    for (const id of imageIds) { const r = own.find((x) => x.id === id); if (r) media.push({ type: "image", url: `/api/media/${id}`, w: r.width ?? undefined, h: r.height ?? undefined }); }
  }
  // Documents (PDF / Office) uploaded by this member: up to 3, alongside text.
  const docIds = raw.filter((m) => m?.type === "document").map((m) => String(m.url).match(/^\/api\/docs\/([A-Za-z0-9_-]{10,40})$/)?.[1]).filter(Boolean) as string[];
  if (docIds.length) {
    const own = await query<{ id: string; name: string; size: number }>(`SELECT id, name, size FROM documents WHERE user_id=$1 AND purpose='post' AND id = ANY($2::text[])`, [u.id, docIds.slice(0, 3)]);
    for (const d of own) media.push({ type: "document", url: `/api/docs/${d.id}`, name: d.name, size: d.size });
  }
  const video = raw.find((m) => m?.type === "video" && typeof m.url === "string" && VIDEO_HOST.test(m.url));
  const visual = () => media.some((m) => m.type !== "document");
  if (video && !visual()) media.push({ type: "video", url: video.url });
  const yt = !visual() ? youtubeId(content) : null;
  if (yt) media.push({ type: "youtube", url: yt });

  if (kind === "article" && (!title || content.length < 20)) return NextResponse.json({ error: "An article needs a headline and some text." }, { status: 400 });
  // Reposts: share another member's visible post, optionally with your own words.
  const shareOf = Number(b.shareOf) || 0;
  let sharedId: number | null = null;
  if (shareOf) {
    const orig = await queryOne<{ id: number; shared_post_id: number | null }>(`SELECT id, shared_post_id FROM posts WHERE id=$1 AND moderation='ok'`, [shareOf]);
    if (!orig) return NextResponse.json({ error: "That post isn't available to share." }, { status: 404 });
    sharedId = orig.shared_post_id ?? orig.id; // share the original, not a repost of a repost
  }
  if (!content && !media.length && !sharedId) return NextResponse.json({ error: "Write something or add a photo, video or document." }, { status: 400 });

  const recent = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM posts WHERE user_id=$1 AND created_at > now() - interval '1 hour'`, [u.id]);
  if ((recent?.n ?? 0) >= 20) return NextResponse.json({ error: "You've posted a lot in the last hour. Please try again later." }, { status: 429 });

  const text = [title, content].filter(Boolean).join("\n");
  const v = text ? await moderate(text, kind === "article" ? "article" : "network post", u.id) : { status: "ok" as const, reason: null };
  if (v.status === "blocked") return NextResponse.json({ error: `This can't be posted: ${v.reason}.` }, { status: 400 });
  const row = await queryOne<{ id: number }>(
    `INSERT INTO posts (user_id, kind, title, content, tag, media, moderation, mod_reason, shared_post_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [u.id, kind, title, content, tag, JSON.stringify(media), v.status === "flagged" ? "flagged" : "ok", v.reason, sharedId]);
  return NextResponse.json({ id: row!.id, underReview: v.status === "flagged", reason: v.reason });
}

/** Deletes your own post: DELETE /api/posts?id=123 */
export async function DELETE(req: Request) {
  const u = await me();
  if (!u) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get("id")) || 0;
  await query(`DELETE FROM posts WHERE id=$1 AND user_id=$2`, [id, u.id]);
  return NextResponse.json({ ok: true });
}

import { Star } from "lucide-react";
import { query, queryOne } from "@/lib/db";
import { SubmitButton } from "@/components/SubmitButton";
import { saveReview } from "@/app/dashboard/review-actions";

export async function ratingFor(type: string, id: string | number) {
  return queryOne<{ avg: number | null; n: number }>(`SELECT round(avg(rating)::numeric, 1)::float AS avg, count(*)::int AS n FROM reviews WHERE target_type=$1 AND target_id=$2`, [type, String(id)]);
}

export function Stars({ value, size = 13 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex text-amber-500" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} fill={i <= Math.round(value) ? "currentColor" : "none"} />)}
    </span>
  );
}

/** Ratings & reviews for a course, service, event or vendor. Only members who used it can review (canReview). */
export async function Reviews({ type, id, me, canReview, back }: { type: string; id: string | number; me: string; canReview: boolean; back: string }) {
  const [list, mine, r] = await Promise.all([
    query<{ name: string; rating: number; comment: string | null; created_at: string }>(
      `SELECT u.name, v.rating, v.comment, v.created_at FROM reviews v JOIN "user" u ON u.id=v.user_id WHERE v.target_type=$1 AND v.target_id=$2 ORDER BY v.created_at DESC LIMIT 20`, [type, String(id)]),
    queryOne<{ rating: number; comment: string | null }>(`SELECT rating, comment FROM reviews WHERE target_type=$1 AND target_id=$2 AND user_id=$3`, [type, String(id), me]),
    ratingFor(type, id),
  ]);
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer list-none font-semibold text-ink-700 hover:underline">
        {r?.n ? <><Stars value={r.avg ?? 0} /> {r.avg} · {r.n} review{r.n === 1 ? "" : "s"}</> : "No reviews yet"}{canReview ? (mine ? " · edit your review" : " · write a review") : ""}
      </summary>
      <div className="mt-3 space-y-3 rounded-xl bg-paper p-4">
        {canReview && (
          <form action={saveReview} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={String(id)} /><input type="hidden" name="back" value={back} />
            <select name="rating" defaultValue={mine?.rating ?? 5} className="input w-auto py-1.5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} {n}</option>)}</select>
            <input name="comment" defaultValue={mine?.comment ?? ""} maxLength={600} placeholder="What was it like? (optional)" className="input min-w-48 flex-1 py-1.5" />
            <SubmitButton className="btn-primary btn-sm">{mine ? "Update" : "Post review"}</SubmitButton>
          </form>
        )}
        {list.length === 0 ? <p className="text-ink-900/55">Be the first to review.</p> : list.map((v, i) => (
          <div key={i}><p><Stars value={v.rating} /> <b>{v.name}</b></p>{v.comment && <p className="text-ink-900/75">{v.comment}</p>}</div>
        ))}
      </div>
    </details>
  );
}

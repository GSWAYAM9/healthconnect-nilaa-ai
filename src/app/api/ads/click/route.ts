import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db";

/** Counts an advert click and forwards to the advertiser's link (only links stored on the advert). */
export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id")) || 0;
  const ad = await queryOne<{ link: string | null }>(`UPDATE ads SET clicks = clicks + 1 WHERE id=$1 AND status='active' RETURNING link`, [id]);
  return NextResponse.redirect(ad?.link || new URL("/dashboard", req.url), 302);
}

import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { requireUser } from "@/lib/server/authz";

export const runtime = "nodejs";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const result = await db.query(
    `select c.id, c.body, c.created_at, u.nickname, t.name as title
     from public.marker_comments c
     join public.users u on u.id = c.author_id
     left join public.titles t on t.id = u.selected_title_id
     where c.marker_id = $1
     order by c.created_at asc
     limit 100`,
    [id],
  );
  return NextResponse.json({ comments: result.rows });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json() as { body?: string };
  const comment = body.body?.trim();
  if (!comment || comment.length > 500) return NextResponse.json({ error: "INVALID_COMMENT" }, { status: 422 });

  await db.query(
    `insert into public.users (id, nickname)
     values ($1, $2)
     on conflict (id) do nothing`,
    [user.id, user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? null],
  );
  const result = await db.query(
    `insert into public.marker_comments (marker_id, author_id, body)
     values ($1, $2, $3)
     returning id, body, created_at`,
    [id, user.id, comment],
  );
  const profile = await db.query("select selected_title_id from public.users where id = $1", [user.id]);
  const title = profile.rows[0]?.selected_title_id
    ? await db.query("select name from public.titles where id = $1", [profile.rows[0].selected_title_id])
    : null;
  return NextResponse.json({ comment: { ...result.rows[0], nickname: user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "사용자", title: title?.rows[0]?.name ?? null } }, { status: 201 });
}

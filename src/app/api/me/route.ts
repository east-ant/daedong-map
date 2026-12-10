import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getMarkerPhotoUrl } from "@/lib/server/storage";

export const runtime = "nodejs";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ authenticated: false, user: null });

  await db.query(
    `insert into public.users (id)
     values ($1)
     on conflict (id) do nothing`,
    [user.id],
  );

  const profile = await db.query(
    `select u.nickname, u.avatar_path, u.experience_points, u.selected_title_id, u.role, t.name as selected_title_name
     from public.users u left join public.titles t on t.id = u.selected_title_id
     where u.id = $1`,
    [user.id],
  );
  const row = profile.rows[0];

  return NextResponse.json({
    authenticated: true,
    user: {
      id: user.id,
      email: user.email ?? null,
      nickname: row?.nickname ?? null,
      avatar_url: getMarkerPhotoUrl(row?.avatar_path ?? null),
      experience_points: row?.experience_points ?? 0,
      selected_title_id: row?.selected_title_id ?? null,
      selected_title_name: row?.selected_title_name ?? null,
      role: row?.role ?? "user",
      profile_complete: Boolean(row?.nickname),
    },
  });
}

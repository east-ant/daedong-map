import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { getMarkerPhotoUrl } from "@/lib/server/storage";
import { requireUser } from "@/lib/server/authz";

export const runtime = "nodejs";

const nicknamePattern = /^[A-Za-z0-9가-힣]{2,10}$/;

export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const result = await db.query(
    `select t.id, t.category_code, t.required_confirmed_count, t.name, ut.acquired_at,
            (ut.user_id is not null) as owned,
            (u.selected_title_id = t.id) as selected
     from public.titles t
     left join public.user_titles ut on ut.title_id = t.id and ut.user_id = $1
     join public.users u on u.id = $1
     where t.is_active
     order by t.category_code asc, t.required_confirmed_count asc, t.created_at asc`,
    [user.id],
  );
  return NextResponse.json({ titles: result.rows });
}

export async function PATCH(request: Request) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const body = await request.json() as { nickname?: string; avatarPath?: string | null; selectedTitleId?: string | null };
  const nickname = body.nickname?.trim() ?? "";
  if (!nicknamePattern.test(nickname)) {
    return NextResponse.json({ error: "INVALID_NICKNAME", message: "닉네임은 한글·영문·숫자 2~10자만 사용할 수 있습니다." }, { status: 422 });
  }
  if (body.avatarPath && !body.avatarPath.startsWith(`${user.id}/`)) {
    return NextResponse.json({ error: "INVALID_AVATAR" }, { status: 422 });
  }
  if (body.selectedTitleId) {
    const title = await db.query("select 1 from public.user_titles where user_id = $1 and title_id = $2", [user.id, body.selectedTitleId]);
    if (!title.rowCount) return NextResponse.json({ error: "TITLE_NOT_OWNED" }, { status: 422 });
  }

  try {
    const result = await db.query(
      `insert into public.users (id, nickname, avatar_path, selected_title_id)
       values ($1, $2, $3, $4)
       on conflict (id) do update set
         nickname = excluded.nickname,
         avatar_path = coalesce(excluded.avatar_path, public.users.avatar_path),
         selected_title_id = excluded.selected_title_id
       returning nickname, avatar_path, selected_title_id`,
      [user.id, nickname, body.avatarPath ?? null, body.selectedTitleId ?? null],
    );
    return NextResponse.json({ profile: { ...result.rows[0], avatar_url: getMarkerPhotoUrl(result.rows[0].avatar_path) } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return NextResponse.json({ error: "NICKNAME_TAKEN", message: "이미 사용 중인 닉네임입니다." }, { status: 409 });
    }
    return NextResponse.json({ error: "PROFILE_UPDATE_FAILED" }, { status: 500 });
  }
}

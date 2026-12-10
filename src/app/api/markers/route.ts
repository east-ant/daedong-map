import { NextRequest, NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { consumeRateLimit } from "@/lib/server/abuse";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getMarkerPhotoUrl } from "@/lib/server/storage";

export const runtime = "nodejs";

function parseBbox(value: string | null) {
  const numbers = value?.split(",").map(Number) ?? [];

  if (numbers.length !== 4 || numbers.some((number) => !Number.isFinite(number))) {
    return null;
  }

  const [minLng, minLat, maxLng, maxLat] = numbers;
  if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90 || minLng >= maxLng || minLat >= maxLat) {
    return null;
  }

  return { minLng, minLat, maxLng, maxLat };
}

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const params = request.nextUrl.searchParams;
  const bbox = parseBbox(params.get("bbox"));
  const categoryCodes = params.get("categories")?.split(",").filter(Boolean) ?? [];

  if (!bbox) {
    return NextResponse.json(
      { error: "INVALID_BBOX", message: "bbox must be minLng,minLat,maxLng,maxLat." },
      { status: 422 },
    );
  }

  const values: unknown[] = [bbox.minLng, bbox.minLat, bbox.maxLng, bbox.maxLat, user?.id ?? null];
  let categoryFilter = "";

  if (categoryCodes.length > 0) {
    values.push(categoryCodes);
    categoryFilter = "and c.code = any($6::text[])";
  }

  const result = await db.query(
    `select
       m.id,
       c.code as category_code,
       c.name as category_name,
       c.color as category_color,
       c.icon as category_icon,
       m.status,
       m.description,
       m.photo_path,
       m.is_content_hidden,
       case when $5::uuid is not null and m.created_by = $5::uuid then true else false end as is_owner,
       u.nickname as creator_nickname,
       t.name as creator_title,
       (select count(*)::int from public.marker_comments mc where mc.marker_id = m.id) as comment_count,
       m.yes_count,
       m.no_count,
       m.recent_yes_ratio,
       m.last_feedback_at,
       m.created_at,
       st_y(m.location::geometry) as lat,
       st_x(m.location::geometry) as lng
     from public.markers m
     join public.categories c on c.id = m.category_id
     left join public.users u on u.id = m.created_by
     left join public.titles t on t.id = u.selected_title_id
     where m.status in ('pending', 'confirmed')
       and st_intersects(
         m.location::geometry,
         st_makeenvelope($1, $2, $3, $4, 4326)
       )
       ${categoryFilter}
     order by m.created_at desc
     limit 500`,
    values,
  );

  const countResult = await db.query(
    `select c.code, count(*)::int as count
     from public.markers m
     join public.categories c on c.id = m.category_id
     where m.status in ('pending', 'confirmed')
       and st_intersects(m.location::geometry, st_makeenvelope($1, $2, $3, $4, 4326))
     group by c.code`,
    [bbox.minLng, bbox.minLat, bbox.maxLng, bbox.maxLat],
  );

  return NextResponse.json({
    markers: result.rows.map((marker) => ({
      ...marker,
      photo_url: getMarkerPhotoUrl(marker.photo_path),
    })),
    counts: Object.fromEntries(countResult.rows.map((row) => [row.code, row.count])),
  });
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const role = await db.query("select role from public.users where id = $1", [user.id]);
  const isAdmin = role.rows[0]?.role === "admin";
  if (!isAdmin && !await consumeRateLimit(`u:${user.id}:register`, 10, 86400)) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const body = await request.json() as {
    categoryCode?: string;
    lat?: number;
    lng?: number;
    userLat?: number;
    userLng?: number;
    accuracy?: number;
    description?: string;
    photoPath?: string | null;
  };

  const values = [body.lat, body.lng, body.userLat, body.userLng, body.accuracy];
  if (values.some((value) => typeof value !== "number" || !Number.isFinite(value)) || !body.categoryCode) {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 422 });
  }

  const userDistance = await db.query(
    `select st_distance(
       st_setsrid(st_makepoint($1, $2), 4326)::geography,
       st_setsrid(st_makepoint($3, $4), 4326)::geography
     ) as distance_m`,
    [body.lng, body.lat, body.userLng, body.userLat],
  );
  if (Number(userDistance.rows[0].distance_m) > 100) {
    return NextResponse.json({ error: "TOO_FAR" }, { status: 422 });
  }
  if (Number(body.accuracy) > 100) {
    return NextResponse.json({ error: "LOW_ACCURACY" }, { status: 422 });
  }

  await db.query(
    `insert into public.users (id, nickname)
     values ($1, $2)
     on conflict (id) do nothing`,
    [user.id, user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? null],
  );

  const result = await db.query(
    `insert into public.markers (category_id, location, description, photo_path, created_by)
     select c.id,
            st_setsrid(st_makepoint($2, $3), 4326)::geography,
            nullif(left($4, 100), ''),
            $5,
            $6
     from public.categories c
     where c.code = $1 and c.is_active
     returning id, status, created_at`,
    [body.categoryCode, body.lng, body.lat, body.description ?? "", body.photoPath ?? null, user.id],
  );

  if (result.rowCount === 0) {
    return NextResponse.json({ error: "INVALID_CATEGORY" }, { status: 422 });
  }
  await db.query("update public.users set experience_points = experience_points + 100 where id = $1", [user.id]);
  return NextResponse.json({ marker: result.rows[0] }, { status: 201 });
}

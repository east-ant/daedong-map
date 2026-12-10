import { NextRequest, NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { consumeRateLimit } from "@/lib/server/abuse";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const role = await db.query("select role from public.users where id = $1", [user.id]);
  if (role.rows[0]?.role !== "admin" && !await consumeRateLimit(`u:${user.id}:duplicates`, 60, 60)) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const params = request.nextUrl.searchParams;
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  const category = params.get("category");
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !category) {
    return NextResponse.json({ error: "INVALID_LOCATION" }, { status: 422 });
  }

  const result = await db.query(
    `select m.id, c.name as category_name, m.status,
            st_y(m.location::geometry) as lat, st_x(m.location::geometry) as lng
     from public.markers m
     join public.categories c on c.id = m.category_id
     where c.code = $1
       and m.status <> 'removed'
       and st_dwithin(m.location, st_setsrid(st_makepoint($2, $3), 4326)::geography, 20)
     order by st_distance(m.location, st_setsrid(st_makepoint($2, $3), 4326)::geography)
     limit 5`,
    [category, lng, lat],
  );

  return NextResponse.json({ markers: result.rows });
}

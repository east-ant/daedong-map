import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { requireUser } from "@/lib/server/authz";

export const runtime = "nodejs";

export async function GET() {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const result = await db.query(
    `select m.id, m.status, m.description, m.yes_count, m.no_count,
            m.created_at, m.last_feedback_at,
            c.code as category_code, c.name as category_name, c.color as category_color,
            st_y(m.location::geometry) as lat, st_x(m.location::geometry) as lng
     from public.markers m
     join public.categories c on c.id = m.category_id
     where m.created_by = $1
     order by m.created_at desc`,
    [user.id],
  );
  return NextResponse.json({ markers: result.rows });
}

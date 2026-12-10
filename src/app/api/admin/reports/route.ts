import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/authz";

export const runtime = "nodejs";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const result = await db.query(
    `select r.id, r.marker_id, r.reason, r.memo, r.status, r.created_at,
            c.name as category_name, m.status as marker_status
     from public.reports r
     join public.markers m on m.id = r.marker_id
     join public.categories c on c.id = m.category_id
     order by r.created_at desc
     limit 200`,
  );
  return NextResponse.json({ reports: result.rows });
}

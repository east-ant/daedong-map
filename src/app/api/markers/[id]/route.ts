import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { requireUser } from "@/lib/server/authz";

export const runtime = "nodejs";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  const result = await db.query(
    `update public.markers
     set status = 'removed', removed_at = now(), removed_reason = 'owner', updated_at = now()
     where id = $1 and created_by = $2 and status = 'pending'
     returning id, status`,
    [id, user.id],
  );
  if (!result.rowCount) return NextResponse.json({ error: "PENDING_MARKER_NOT_FOUND" }, { status: 404 });
  await db.query(
    `insert into public.marker_status_logs (marker_id, from_status, to_status, reason, yes_count, no_count)
     select id, 'pending', 'removed', 'owner', yes_count, no_count from public.markers where id = $1`,
    [id],
  );
  return NextResponse.json({ marker: result.rows[0] });
}

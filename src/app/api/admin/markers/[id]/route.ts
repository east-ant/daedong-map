import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { requireAdmin } from "@/lib/server/authz";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const { id } = await context.params;
  const body = await request.json() as { action?: "remove" | "restore" };
  if (body.action !== "remove" && body.action !== "restore") {
    return NextResponse.json({ error: "INVALID_ACTION" }, { status: 422 });
  }

  const result = await db.query(
    `update public.markers
     set status = $2::public.marker_status,
         removed_at = case when $2 = 'removed' then now() else null end,
         removed_reason = case when $2 = 'removed' then 'admin'::public.marker_removed_reason else null end,
         updated_at = now()
     where id = $1
     returning id, status`,
    [id, body.action === "remove" ? "removed" : "pending"],
  );
  if (!result.rowCount) return NextResponse.json({ error: "MARKER_NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ marker: result.rows[0] });
}

import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { requireUser } from "@/lib/server/authz";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json() as { reason?: string; memo?: string };
  const allowedReasons = new Set(["not_exist", "duplicate", "inappropriate", "other"]);
  if (!body.reason || !allowedReasons.has(body.reason)) {
    return NextResponse.json({ error: "INVALID_REASON" }, { status: 422 });
  }

  try {
    const result = await db.query(
      `insert into public.reports (marker_id, reporter_id, reason, memo)
       values ($1, $2, $3::public.report_reason, left($4, 500))
       returning id`,
      [id, user.id, body.reason, body.memo ?? null],
    );
    const reportCount = await db.query(
      `select count(*)::int as count from public.reports
       where marker_id = $1 and status = 'open'`,
      [id],
    );
    if (Number(reportCount.rows[0].count) >= 3) {
      await db.query("update public.markers set is_content_hidden = true, updated_at = now() where id = $1", [id]);
    }
    return NextResponse.json({ reportId: result.rows[0].id, contentHidden: Number(reportCount.rows[0].count) >= 3 }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "REPORT_FAILED" }, { status: 500 });
  }
}

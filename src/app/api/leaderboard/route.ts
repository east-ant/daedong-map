import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";

export const runtime = "nodejs";

export async function GET() {
  const result = await db.query(
    `select nickname, experience_points
     from public.users
     where nickname is not null
     order by experience_points desc, created_at asc
     limit 1000`,
  );
  return NextResponse.json({ users: result.rows });
}

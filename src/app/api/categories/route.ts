import { NextResponse } from "next/server";

import { db } from "@/lib/server/db";

export const runtime = "nodejs";

export async function GET() {
  const result = await db.query(
    `select code, name, color, icon, sort_order
     from public.categories
     where is_active = true
     order by sort_order asc`,
  );

  return NextResponse.json({ categories: result.rows });
}

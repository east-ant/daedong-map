import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { consumeRateLimit } from "@/lib/server/abuse";
import { db } from "@/lib/server/db";

export const runtime = "nodejs";

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const role = await db.query("select role from public.users where id = $1", [user.id]);
  const isAdmin = role.rows[0]?.role === "admin";
  if (!isAdmin && !await consumeRateLimit(`u:${user.id}:upload`, 10, 86400)) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const body = await request.json() as { fileName?: string; contentType?: string; kind?: "marker" | "avatar" };
  if (!body.fileName || !body.contentType || !allowedTypes.has(body.contentType)) {
    return NextResponse.json({ error: "INVALID_FILE" }, { status: 422 });
  }

  const extension = body.fileName.split(".").pop()?.toLowerCase() ?? "jpg";
  const path = `${user.id}/${body.kind === "avatar" ? "avatar-" : ""}${crypto.randomUUID()}.${extension}`;
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage.from("marker-photos").createSignedUploadUrl(path);

  if (error || !data) {
    return NextResponse.json({ error: "UPLOAD_SIGN_FAILED" }, { status: 500 });
  }

  return NextResponse.json({ path, token: data.token });
}

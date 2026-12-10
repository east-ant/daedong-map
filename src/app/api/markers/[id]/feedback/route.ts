import { NextRequest, NextResponse } from "next/server";

import { db } from "@/lib/server/db";
import { createGuestId, GUEST_ID_COOKIE, GUEST_SIGNATURE_COOKIE, signGuestId, verifyGuestId } from "@/lib/guest-token";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { consumeRateLimit, getClientIp, hashIp } from "@/lib/server/abuse";

export const runtime = "nodejs";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: 60 * 60 * 24 * 365,
  path: "/",
};

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await request.json() as { exists?: boolean; lat?: number; lng?: number; accuracy?: number };
  if (typeof body.exists !== "boolean" || !Number.isFinite(body.lat) || !Number.isFinite(body.lng) || !Number.isFinite(body.accuracy)) {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 422 });
  }
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const role = user ? await db.query("select role from public.users where id = $1", [user.id]) : null;
  const isAdmin = role?.rows[0]?.role === "admin";
  if (!isAdmin && Number(body.accuracy) > 100) return NextResponse.json({ error: "LOW_ACCURACY" }, { status: 422 });

  let voterKey = user ? (isAdmin ? `u:${user.id}:admin:${crypto.randomUUID()}` : `u:${user.id}`) : null;
  let guestId = request.cookies.get(GUEST_ID_COOKIE)?.value;
  const guestSignature = request.cookies.get(GUEST_SIGNATURE_COOKIE)?.value;
  if (!voterKey) {
    if (!guestId || !guestSignature || !verifyGuestId(guestId, guestSignature)) guestId = createGuestId();
    voterKey = `g:${guestId}`;
  }

  const marker = await db.query(
    `select st_distance(
       location,
       st_setsrid(st_makepoint($2, $3), 4326)::geography
     ) as distance_m
     from public.markers
     where id = $1`,
    [id, body.lng, body.lat],
  );
  if (marker.rowCount === 0) return NextResponse.json({ error: "MARKER_NOT_FOUND" }, { status: 404 });
  const distance = Number(marker.rows[0].distance_m);
  const visitRadius = await db.query("select value::numeric as meters from public.app_settings where key = 'VISIT_RADIUS'");
  if (!isAdmin && distance > Number(visitRadius.rows[0]?.meters ?? 50)) return NextResponse.json({ error: "TOO_FAR" }, { status: 422 });
  const ipHash = hashIp(getClientIp(request));
  if (!isAdmin && !await consumeRateLimit(`ip:${ipHash}:feedback:${id}`, 3, 86400)) {
    return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  try {
    const result = await db.query(
      `select marker_status as status, yes_count as "yesCount", no_count as "noCount", changed
       from public.${isAdmin ? "submit_admin_feedback" : "submit_feedback"}($1, $2, $3, $4, $5, $6, $7)`,
      [id, voterKey, body.exists, Boolean(user), distance, body.accuracy, ipHash],
    );
    const response = NextResponse.json(result.rows[0]);
    if (!user && guestId && (!guestSignature || !verifyGuestId(guestId, guestSignature))) {
      response.cookies.set(GUEST_ID_COOKIE, guestId, cookieOptions);
      response.cookies.set(GUEST_SIGNATURE_COOKIE, signGuestId(guestId), cookieOptions);
    }
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "FEEDBACK_FAILED";
    const knownErrors: Record<string, { status: number; error: string }> = {
      ALREADY_VOTED: { status: 409, error: "ALREADY_VOTED" },
      OWN_MARKER: { status: 403, error: "OWN_MARKER" },
      MARKER_REMOVED: { status: 410, error: "MARKER_REMOVED" },
    };
    const mapped = knownErrors[message];
    if (mapped) return NextResponse.json({ error: mapped.error }, { status: mapped.status });
    return NextResponse.json({ error: "FEEDBACK_FAILED" }, { status: 500 });
  }
}

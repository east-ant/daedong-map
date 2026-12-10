import { NextRequest, NextResponse } from "next/server";

import {
  createGuestId,
  GUEST_ID_COOKIE,
  GUEST_SIGNATURE_COOKIE,
  signGuestId,
  verifyGuestId,
} from "@/lib/guest-token";

export const runtime = "nodejs";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: 60 * 60 * 24 * 365,
  path: "/",
};

export async function POST(request: NextRequest) {
  const guestId = request.cookies.get(GUEST_ID_COOKIE)?.value;
  const signature = request.cookies.get(GUEST_SIGNATURE_COOKIE)?.value;

  if (guestId && signature && verifyGuestId(guestId, signature)) {
    return NextResponse.json({ guest: true, existing: true });
  }

  const nextGuestId = createGuestId();
  const response = NextResponse.json({ guest: true, existing: false });
  response.cookies.set(GUEST_ID_COOKIE, nextGuestId, cookieOptions);
  response.cookies.set(GUEST_SIGNATURE_COOKIE, signGuestId(nextGuestId), cookieOptions);
  return response;
}

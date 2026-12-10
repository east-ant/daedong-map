import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const GUEST_ID_COOKIE = "our_map_guest_id";
export const GUEST_SIGNATURE_COOKIE = "our_map_guest_sig";

function getSecret() {
  const secret = process.env.GUEST_TOKEN_SECRET;
  if (!secret) throw new Error("GUEST_TOKEN_SECRET is required.");
  return secret;
}

export function signGuestId(guestId: string) {
  return createHmac("sha256", getSecret()).update(guestId).digest("base64url");
}

export function verifyGuestId(guestId: string, signature: string) {
  const expected = Buffer.from(signGuestId(guestId));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export function createGuestId() {
  return randomUUID();
}

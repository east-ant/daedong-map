import { createHmac } from "node:crypto";

import { db } from "@/lib/server/db";

function getSalt() {
  const salt = process.env.IP_HASH_SALT;
  if (!salt) throw new Error("IP_HASH_SALT is required.");
  return salt;
}

export function getClientIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? request.headers.get("x-real-ip")
    ?? "unknown";
}

export function hashIp(ip: string) {
  return createHmac("sha256", getSalt()).update(ip).digest("hex");
}

export async function consumeRateLimit(key: string, limit: number, windowSeconds: number) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = new Date(Math.floor(now / windowSeconds) * windowSeconds * 1000);
  const result = await db.query(
    `insert into public.rate_limits (key, window_start, count)
     values ($1, $2, 1)
     on conflict (key, window_start)
     do update set count = public.rate_limits.count + 1
     returning count`,
    [key, windowStart],
  );
  return Number(result.rows[0].count) <= limit;
}

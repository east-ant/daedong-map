import { db } from "@/lib/server/db";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function requireUser() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (!user) return null;
  const result = await db.query("select id from public.users where id = $1 and role = 'admin' and not is_banned", [user.id]);
  return result.rowCount ? user : null;
}

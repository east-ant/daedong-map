import "dotenv/config";
import pg from "pg";

if (!process.env.SUPABASE_DB_URL) {
  throw new Error("SUPABASE_DB_URL is required to expire pending markers.");
}

const client = new pg.Client({
  connectionString: process.env.SUPABASE_DB_URL,
  family: 4,
  ssl: { rejectUnauthorized: false },
});

try {
  await client.connect();
  const result = await client.query("select public.expire_pending_markers() as expired");
  console.log(`Expired ${result.rows[0].expired} pending marker(s).`);
} finally {
  await client.end();
}

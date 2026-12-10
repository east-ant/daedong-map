import { Pool } from "pg";

const databaseUrl = process.env.SUPABASE_DB_URL;

if (!databaseUrl) {
  throw new Error("SUPABASE_DB_URL is required for database access.");
}

const globalForDb = globalThis as typeof globalThis & {
  ourMapPool?: Pool;
};

export const db =
  globalForDb.ourMapPool ??
  new Pool({
    connectionString: databaseUrl,
    max: 5,
    ssl: { rejectUnauthorized: false },
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.ourMapPool = db;
}

import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";

const { Client } = pg;
const databaseUrl = process.env.SUPABASE_DB_URL;

if (!databaseUrl) {
  throw new Error("SUPABASE_DB_URL is required to run migrations.");
}

const client = new Client({
  connectionString: databaseUrl,
  family: 4,
  ssl: { rejectUnauthorized: false },
});

try {
  await client.connect();
  await client.query(`
    create table if not exists public.schema_migrations (
      version text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const migrationFiles = (await readdir(resolve("supabase/migrations")))
    .filter((file) => file.endsWith(".sql"))
    .sort();

  // Bootstrap the first migration that was applied before version tracking existed.
  await client.query(`
    insert into public.schema_migrations (version)
    select $1
    where to_regclass('public.categories') is not null
      and not exists (select 1 from public.schema_migrations where version = $1)
  `, [migrationFiles[0]?.replace(/\.sql$/, "")]);

  for (const file of migrationFiles) {
    const version = file.replace(/\.sql$/, "");
    const applied = await client.query(
      "select 1 from public.schema_migrations where version = $1",
      [version],
    );

    if (applied.rowCount) continue;

    const migration = await readFile(resolve("supabase/migrations", file), "utf8");
    await client.query("begin");
    await client.query(migration);
    await client.query("insert into public.schema_migrations (version) values ($1)", [version]);
    await client.query("commit");
    console.log(`Applied ${version}.`);
  }
} catch (error) {
  await client.query("rollback").catch(() => undefined);
  throw error;
} finally {
  await client.end();
}

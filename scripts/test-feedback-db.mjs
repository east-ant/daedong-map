import "dotenv/config";
import assert from "node:assert/strict";
import pg from "pg";

if (!process.env.SUPABASE_DB_URL) {
  throw new Error("SUPABASE_DB_URL is required to run database tests.");
}

const client = new pg.Client({
  connectionString: process.env.SUPABASE_DB_URL,
  family: 4,
  ssl: { rejectUnauthorized: false },
});

const userId = crypto.randomUUID();

async function createMarker(status = "pending", createdAt = new Date()) {
  const result = await client.query(
    `insert into public.markers (category_id, location, status, created_by, created_at)
     values (1, st_geogfromtext('POINT(126.978 37.5665)'), $1::public.marker_status, $2, $3)
     returning id`,
    [status, userId, createdAt],
  );
  return result.rows[0].id;
}

async function addFeedback(markerId, voterKey, exists) {
  await client.query(
    `insert into public.feedbacks
      (marker_id, voter_key, is_member, "exists", distance_m, accuracy_m)
     values ($1, $2, false, $3, 1, 5)`,
    [markerId, voterKey, exists],
  );
}

async function submit(markerId, voterKey, exists) {
  const result = await client.query(
    `select * from public.submit_feedback($1, $2, $3, false, 1, 5, null)`,
    [markerId, voterKey, exists],
  );
  return result.rows[0];
}

async function countFeedback(markerId) {
  const result = await client.query(
    "select count(*)::int as count from public.feedbacks where marker_id = $1",
    [markerId],
  );
  return result.rows[0].count;
}

try {
  await client.connect();
  await client.query("begin");

  await client.query(
    `insert into auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values ($1, 'authenticated', 'authenticated', $2, now(), '{}'::jsonb, '{}'::jsonb, now(), now())`,
    [userId, `${userId}@example.test`],
  );
  await client.query("insert into public.users (id, nickname) values ($1, 'DB test user')", [userId]);

  const nineOfTen = await createMarker();
  for (let i = 0; i < 6; i += 1) await addFeedback(nineOfTen, `g:nine-yes-${i}`, true);
  for (let i = 0; i < 3; i += 1) await addFeedback(nineOfTen, `g:nine-no-${i}`, false);
  assert.equal(await countFeedback(nineOfTen), 9);
  const tenth = await submit(nineOfTen, "g:nine-final", true);
  assert.equal(tenth.marker_status, "confirmed");
  assert.equal(tenth.changed, true);

  const sixtyNine = await createMarker();
  for (let i = 0; i < 6; i += 1) await addFeedback(sixtyNine, `g:sixty-nine-yes-${i}`, true);
  for (let i = 0; i < 3; i += 1) await addFeedback(sixtyNine, `g:sixty-nine-no-${i}`, false);
  const belowConfirm = await submit(sixtyNine, "g:sixty-nine-final", false);
  assert.equal(belowConfirm.marker_status, "removed");

  const seventy = await createMarker();
  for (let i = 0; i < 6; i += 1) await addFeedback(seventy, `g:seventy-yes-${i}`, true);
  for (let i = 0; i < 3; i += 1) await addFeedback(seventy, `g:seventy-no-${i}`, false);
  const atConfirm = await submit(seventy, "g:seventy-final", true);
  assert.equal(atConfirm.marker_status, "confirmed");

  const belowRemove = await createMarker("confirmed");
  for (let i = 0; i < 3; i += 1) await addFeedback(belowRemove, `g:remove-yes-${i}`, true);
  for (let i = 0; i < 6; i += 1) await addFeedback(belowRemove, `g:remove-no-${i}`, false);
  const belowRemoveResult = await submit(belowRemove, "g:remove-final", false);
  assert.equal(belowRemoveResult.marker_status, "removed");

  const atRemove = await createMarker("confirmed");
  for (let i = 0; i < 4; i += 1) await addFeedback(atRemove, `g:keep-yes-${i}`, true);
  for (let i = 0; i < 5; i += 1) await addFeedback(atRemove, `g:keep-no-${i}`, false);
  const atRemoveResult = await submit(atRemove, "g:keep-final", false);
  assert.equal(atRemoveResult.marker_status, "confirmed");

  await createMarker("pending", new Date(Date.now() - 91 * 24 * 60 * 60 * 1000));
  const expired = await client.query("select public.expire_pending_markers() as count");
  assert.equal(Number(expired.rows[0].count), 1);

  await client.query("rollback");
  console.log("Feedback state transition tests passed.");
} catch (error) {
  await client.query("rollback").catch(() => undefined);
  throw error;
} finally {
  await client.end();
}

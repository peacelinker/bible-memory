import { test, expect, beforeAll, afterAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
const db = new PGlite();
const id = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const state = {
  plan: { type: "free" },
  progress: { "1:1": { level: 4 } },
  attempts: [{ at: Date.now(), seconds: 45, accuracy: 99, verseId: "1:1" }],
  errors: [],
  notes: { "1:1": "secret" },
  settings: {},
};
beforeAll(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb,encrypted_password text);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  for (const f of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
  await db.exec(
    `insert into auth.users values ('${id}','a','{"login":"Alice","nickname":"A"}','x'),('${other}','b','{"login":"sdm_04A","bootstrap":true}','y');`,
  );
}, 30000);
afterAll(() => db.close());
test("provisioning is case insensitive and duplicate insert cannot promote a member", async () => {
  await expect(
    db.exec(
      `insert into auth.users values (gen_random_uuid(),'c','{"login":"ALICE","bootstrap":true}','x')`,
    ),
  ).rejects.toThrow();
  expect(
    (await db.query("select role from user_roles order by user_id")).rows,
  ).toEqual([{ role: "user" }, { role: "super_admin" }]);
});
test("atomic version, projection privacy and stale saves", async () => {
  await db.exec("set role service_role");
  try {
    const save = async () =>
      (
        await db.query("select save_state($1,$2,$3) as version", [
          id,
          0,
          JSON.stringify(state),
        ])
      ).rows;
    expect(await save()).toEqual([{ version: 1 }]);
    expect(await save()).toEqual([{ version: null }]);
    expect(
      (await db.query("select load_state($1) as data", [id])).rows,
    ).toEqual([{ data: { version: 1, state } }]);
    const rows = await db.query("select * from member_metrics where id=$1", [
      id,
    ]);
    expect(rows.rows[0]).toMatchObject({
      lv4: 1,
      studied: 1,
      goal_count: 404,
      goal_complete: 1,
    });
    expect(
      (await db.query("select overview() as stats")).rows[0],
    ).toMatchObject({
      stats: {
        studiedToday: 1,
        members: 1,
        lv4: 1,
        quarters: { 1: { lv4: 1 } },
      },
    });
    expect(
      (await db.query("select member_detail($1) as detail", [id])).rows[0],
    ).toMatchObject({ detail: { chapters: { 1: 1 } } });
    expect(JSON.stringify(rows.rows)).not.toContain("secret");
  } finally {
    await db.exec("reset role");
  }
});
test("anonymous and authenticated clients cannot access private data, assign roles or call privileged RPC", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role};set request.jwt.claim.sub='${other}'`);
    try {
      for (const sql of [
        "select * from profiles",
        "select * from study_sessions",
        "select * from admin_audit_logs",
        "update user_roles set role='super_admin'",
        `select load_state('${id}')`,
      ])
        await expect(db.exec(sql)).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
  }
});
test("rate limits, password rotation and suspension revoke sessions", async () => {
  for (const ok of [true, false])
    expect((await db.query("select allowed('foo',1) as ok")).rows).toEqual([
      { ok },
    ]);
  for (const update of [
    `update auth.users set encrypted_password='xx' where id='${id}'`,
    `update profiles set suspended=true where id='${id}'`,
  ]) {
    await db.exec(
      `insert into gateway_sessions(token_hash,user_id,expires_at,session_epoch) select 'test',id,now(),session_epoch from profiles where id='${id}';${update}`,
    );
    expect(
      (await db.query("select * from gateway_sessions")).rows,
    ).toHaveLength(0);
  }
});

test("Auth can attach metadata after insert, cannot promote later, and deletes cascade", async () => {
  const user = "00000000-0000-4000-8000-000000000003";
  await db.exec(`insert into auth.users values('${user}','c','{}','z');
 update auth.users set raw_app_meta_data='{"login":"charlie"}' where id='${user}';
 update auth.users set raw_app_meta_data='{"login":"charlie","bootstrap":true}' where id='${user}'`);
  expect(
    (await db.query("select role from user_roles where user_id=$1", [user]))
      .rows,
  ).toEqual([{ role: "user" }]);
  await db.query("select save_state($1,0,$2)", [user, JSON.stringify(state)]);
  await db.query("delete from auth.users where id=$1", [user]);
  for (const table of [
    "user_roles",
    "learning_plans",
    "verse_progress",
    "verse_notes",
    "memorization_attempts",
    "error_records",
    "user_settings",
    "study_sessions",
  ]) {
    expect(
      (await db.query("select * from " + table + " where user_id=$1", [user]))
        .rows,
    ).toEqual([]);
  }
});
test("RLS denies direct reads and writes even if table grants drift", async () => {
  await db.exec(
    `grant select,update on user_roles to authenticated; set role authenticated; set request.jwt.claim.sub='${id}'`,
  );
  try {
    expect((await db.query("select * from user_roles")).rows).toEqual([]);
    expect(
      (
        await db.query(
          "update user_roles set role='super_admin' returning user_id",
        )
      ).rows,
    ).toEqual([]);
  } finally {
    await db.exec(
      "reset role;revoke select,update on user_roles from authenticated",
    );
  }
});
test("reset does not permit stale cached writes to restore erased data", async () => {
  const user = "00000000-0000-4000-8000-000000000004";
  await db.exec(
    `insert into auth.users values('${user}','d','{"login":"delta"}','z')`,
  );
  await db.query("select save_state($1,0,$2)", [user, JSON.stringify(state)]);
  await db.query("select save_state($1,1,null)", [user]);
  expect(
    (
      await db.query("select save_state($1,1,$2) as v", [
        user,
        JSON.stringify(state),
      ])
    ).rows,
  ).toEqual([{ v: null }]);
  expect((await db.query("select load_state($1) as x", [user])).rows).toEqual([
    { x: { version: 2, state: null } },
  ]);
});

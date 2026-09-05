import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, expect, it } from "vitest";

const db = new PGlite();
const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const owner = "33333333-3333-4333-8333-333333333333";
beforeAll(async () => {
  // PostgreSQL réel embarqué ; seules les tables gérées par Supabase sont amorcées.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    grant usage on schema public, auth, storage to anon, authenticated, service_role;
    create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant all on storage.objects to anon, authenticated;
    alter default privileges in schema public grant all on tables to authenticated;
  `);
  for (const file of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
  await db.exec(
    `insert into auth.users values ('${alice}', '{"full_name":"Alice Martin","plan":"pro"}'), ('${bob}', '{}');`,
  );
}, 30000);
afterAll(async () => {
  await db.close();
});

it("un compte peut modifier son nom et sa photo, jamais son plan ni le profil d'un autre", async () => {
  await db.exec(
    `set role authenticated; set request.jwt.claim.sub = '${alice}';`,
  );
  const initial = await db.query<{ plan: string; full_name: string }>(
    "select plan, full_name from public.profiles",
  );
  expect(initial.rows).toEqual([{ plan: "free", full_name: "Alice Martin" }]);
  await db.exec(
    `update public.profiles set full_name = 'Alice Dupont', avatar_path = '${alice}/avatar.jpg' where id = '${alice}';`,
  );
  await expect(
    db.exec("update public.profiles set plan = 'pro'"),
  ).rejects.toThrow(/permission denied/);
  await expect(
    db.exec(`update public.profiles set avatar_path = '${bob}/avatar.jpg'`),
  ).rejects.toThrow(/profiles_avatar_owned/);
  const other = await db.query(
    `update public.profiles set full_name = 'Intrus' where id = '${bob}' returning id`,
  );
  expect(other.rows).toHaveLength(0);
  await db.exec("reset role");
});

it("les écritures du bucket sont isolées même avec une ancienne policy trop large", async () => {
  await db.exec(
    "create policy legacy_storage on storage.objects for all to authenticated using (true) with check (true)",
  );
  await db.exec(
    `set role authenticated; set request.jwt.claim.sub = '${alice}';`,
  );
  await db.exec(
    `insert into storage.objects(bucket_id,name) values('profilepic','${alice}/avatar.jpg')`,
  );
  await expect(
    db.exec(
      `insert into storage.objects(bucket_id,name) values('profilepic','${bob}/avatar.jpg')`,
    ),
  ).rejects.toThrow(/row-level security/);
  await expect(
    db.exec(
      `insert into storage.objects(bucket_id,name) values('profilepic','${alice}/other.jpg')`,
    ),
  ).rejects.toThrow(/row-level security/);
  await db.exec("reset role");
});

it("l'offre gratuite accorde 2 traductions au total et aucun historique", async () => {
  await db.exec(
    `set role authenticated; set request.jwt.claim.sub = '${alice}';`,
  );
  expect((await db.query("select * from public.consume_quota()")).rows).toEqual([
    {
      allowed: true,
      used: 1,
      quota: 2,
      period: "lifetime",
      history_enabled: false,
      explanations_enabled: false,
    },
  ]);
  expect((await db.query("select * from public.consume_quota()")).rows).toEqual([
    {
      allowed: true,
      used: 2,
      quota: 2,
      period: "lifetime",
      history_enabled: false,
      explanations_enabled: false,
    },
  ]);
  expect((await db.query("select * from public.consume_quota()")).rows).toEqual([
    {
      allowed: false,
      used: 2,
      quota: 2,
      period: "lifetime",
      history_enabled: false,
      explanations_enabled: false,
    },
  ]);
  await expect(
    db.exec(
      `insert into public.translations(user_id,mode,locale_hint,input_text,result)
       values('${alice}','decode','auto','wsh','{}')`,
    ),
  ).rejects.toThrow(/row-level security/);

  await db.exec("reset role");
  await db.exec(
    `insert into public.translations(user_id,mode,locale_hint,input_text,result)
     values('${alice}','decode','auto','ancien','{}')`,
  );
  await db.exec("set role authenticated");
  expect((await db.query("select id from public.translations")).rows).toEqual([]);
  await db.exec("reset role");
});

it("seul le serveur synchronise l'abonnement, et l'expiration retire le quota payant", async () => {
  await db.exec(
    `set role authenticated; set request.jwt.claim.sub = '${alice}';`,
  );
  await expect(
    db.exec(`select public.acquire_billing_lock('${alice}','${owner}')`),
  ).rejects.toThrow(/permission denied/);
  await expect(
    db.exec(
      `insert into public.subscriptions(user_id,stripe_customer_id,paid_plan) values('${alice}','cus_a','pro')`,
    ),
  ).rejects.toThrow(/permission denied/);
  await db.exec("reset role; set role service_role");
  await db.exec(
    `insert into public.subscriptions(user_id,stripe_customer_id) values('${alice}','cus_a')`,
  );
  expect(
    (
      await db.query(
        `select public.acquire_billing_lock('${alice}','${owner}') as ok`,
      )
    ).rows,
  ).toEqual([{ ok: true }]);
  expect(
    (
      await db.query(
        `select public.acquire_billing_lock('${alice}','${bob}') as ok`,
      )
    ).rows,
  ).toEqual([{ ok: false }]);
  expect(
    (
      await db.query(
        `select public.renew_billing_lock('${alice}','${bob}') as ok`,
      )
    ).rows,
  ).toEqual([{ ok: false }]);
  expect(
    (
      await db.query(
        `select public.renew_billing_lock('${alice}','${owner}') as ok`,
      )
    ).rows,
  ).toEqual([{ ok: true }]);
  await db.exec(
    `select public.sync_subscription('${alice}','${owner}','cus_a','sub_a','active','basic',now()+interval '30 days',true)`,
  );
  await db.exec(
    `reset role; set role authenticated; set request.jwt.claim.sub = '${alice}'`,
  );
  for (let used = 1; used <= 15; used += 1) {
    expect((await db.query("select * from public.consume_quota()")).rows).toEqual([
      {
        allowed: true,
        used,
        quota: 15,
        period: "week",
        history_enabled: true,
        explanations_enabled: true,
      },
    ]);
  }
  expect((await db.query("select * from public.consume_quota()")).rows).toEqual([
    {
      allowed: false,
      used: 15,
      quota: 15,
      period: "week",
      history_enabled: true,
      explanations_enabled: true,
    },
  ]);
  await db.exec(
    `insert into public.translations(user_id,mode,locale_hint,input_text,result)
     values('${alice}','decode','auto','nouveau','{}')`,
  );
  expect((await db.query("select input_text from public.translations order by input_text")).rows).toEqual([
    { input_text: "ancien" },
    { input_text: "nouveau" },
  ]);
  await db.exec(
    "reset role; update public.subscriptions set current_period_end = now()-interval '1 second'; set role authenticated",
  );
  expect((await db.query("select * from public.quota_status()")).rows).toEqual([
    {
      used: 2,
      quota: 2,
      period: "lifetime",
      history_enabled: false,
      explanations_enabled: false,
    },
  ]);
  await db.exec("reset role; set role service_role");
  await db.exec(
    `select public.sync_subscription('${alice}','${owner}','cus_a','sub_a','past_due','basic',now()+interval '30 days',false)`,
  );
  await db.exec("reset role; set role authenticated");
  expect((await db.query("select plan from public.profiles")).rows).toEqual([
    { plan: "free" },
  ]);
  await db.exec("reset role; set role service_role");
  await db.exec(
    `select public.sync_subscription('${alice}','${owner}','cus_a','sub_a','active','pro',now()+interval '30 days',false)`,
  );
  await db.exec("reset role; set role authenticated");
  expect((await db.query("select * from public.consume_quota()")).rows).toEqual([
    {
      allowed: true,
      used: 1,
      quota: null,
      period: "none",
      history_enabled: true,
      explanations_enabled: true,
    },
  ]);
  await db.exec("reset role");
});

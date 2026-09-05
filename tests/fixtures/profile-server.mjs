/**
 * Backend de test LOCAL uniquement. Auth/Storage HTTP sont simulés ; les
 * migrations, contraintes et RLS s'exécutent dans un vrai PostgreSQL (PGlite).
 * Ne remplace pas la recette sur le projet Supabase distant.
 * Lancer avec `node tests/fixtures/profile-server.mjs`, puis voir docs/subscriptions.md.
 */
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const uid = "11111111-1111-4111-8111-111111111111";
const issued = Math.floor(Date.now() / 1000);
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: uid, aud: "authenticated", role: "authenticated", exp: issued + 86400, iat: issued })}`;
const token = `${unsigned}.${createHmac("sha256", "local-fixture-only").update(unsigned).digest("base64url")}`;
let user = {
  id: uid,
  aud: "authenticated",
  role: "authenticated",
  email: "lea@example.test",
  email_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const session = () => ({
  access_token: token,
  token_type: "bearer",
  expires_in: 86400,
  expires_at: issued + 86400,
  refresh_token: "local-fixture-refresh",
  user,
});
let avatar;
let failUpload = false;

await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema storage;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique(bucket_id,name));
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
  alter default privileges in schema public grant all on tables to authenticated;
`);
for (const file of readdirSync("supabase/migrations")
  .filter((name) => name.endsWith(".sql"))
  .sort())
  await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));

async function asUser(run) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [
      uid,
    ]);
    return run(tx);
  });
}

createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1:54329");
  const send = (data, status = 200) => {
    response.writeHead(status, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "http://localhost:3006",
      "Access-Control-Allow-Headers":
        "authorization,apikey,content-type,x-client-info,x-supabase-api-version",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    });
    response.end(JSON.stringify(data));
  };
  const bytes = [];
  for await (const chunk of request) bytes.push(chunk);
  const body = Buffer.concat(bytes);
  const json = () => (body.length ? JSON.parse(body.toString()) : {});
  try {
    if (request.method === "OPTIONS") return send({});
    if (url.pathname === "/auth/v1/settings")
      return send({ external: { email: true, google: false } });
    if (
      url.pathname === "/auth/v1/signup" ||
      url.pathname === "/auth/v1/token"
    ) {
      const input = json();
      if (url.pathname.endsWith("signup")) {
        user = { ...user, email: input.email, user_metadata: input.data ?? {} };
        await db.query(
          "insert into auth.users(id, raw_user_meta_data) values($1,$2) on conflict(id) do nothing",
          [uid, user.user_metadata],
        );
      }
      return send(session());
    }
    if (url.pathname === "/auth/v1/logout") return send({});
    if (
      url.pathname.startsWith("/storage/v1/object/public/profilepic/") &&
      request.method === "GET"
    ) {
      if (!avatar) return send({ error: "missing" }, 404);
      response.writeHead(200, {
        "Content-Type": "image/jpeg",
        "Cache-Control": "no-store",
      });
      return response.end(avatar);
    }
    if (
      url.pathname === "/__fixture/fail-upload" &&
      request.method === "POST"
    ) {
      failUpload = true;
      return send({ ok: true });
    }
    if (url.pathname === "/__fixture/state")
      return send({
        profiles: (await db.query("select * from public.profiles")).rows,
        avatarBytes: avatar?.length ?? 0,
      });
    if (request.headers.authorization !== `Bearer ${token}`)
      return send({ message: "Unauthorized" }, 401);
    if (url.pathname === "/auth/v1/user") return send(user);
    if (url.pathname === "/rest/v1/profiles") {
      const rows = await asUser(async (tx) => {
        if (request.method === "PATCH") {
          const data = json();
          return (
            await tx.query(
              "update public.profiles set full_name=$1, avatar_path=coalesce($2,avatar_path), avatar_updated_at=coalesce($3,avatar_updated_at) where id=$4 returning *",
              [
                data.full_name,
                data.avatar_path ?? null,
                data.avatar_updated_at ?? null,
                uid,
              ],
            )
          ).rows;
        }
        return (await tx.query("select * from public.profiles")).rows;
      });
      return send(
        request.headers.accept?.includes("vnd.pgrst.object") ? rows[0] : rows,
      );
    }
    if (url.pathname === "/rest/v1/subscriptions")
      return send(
        (await asUser((tx) => tx.query("select * from public.subscriptions")))
          .rows,
      );
    if (url.pathname === "/rest/v1/translations") return send([]);
    if (url.pathname === "/rest/v1/rpc/quota_status")
      return send(
        (await asUser((tx) => tx.query("select * from public.quota_status()")))
          .rows,
      );
    if (
      url.pathname.startsWith("/storage/v1/object/profilepic/") &&
      request.method === "POST"
    ) {
      if (failUpload) {
        failUpload = false;
        return send(
          {
            statusCode: "503",
            error: "Unavailable",
            message: "Fixture upload failure",
          },
          503,
        );
      }
      const name = decodeURIComponent(
        url.pathname.slice("/storage/v1/object/profilepic/".length),
      );
      await asUser((tx) =>
        tx.query(
          "insert into storage.objects(bucket_id,name) values('profilepic',$1) on conflict(bucket_id,name) do update set name=excluded.name",
          [name],
        ),
      );
      avatar = body;
      return send({ Key: `profilepic/${name}`, Id: uid });
    }
    send({ error: "Unhandled fixture route", path: url.pathname }, 404);
  } catch (error) {
    console.error("Fixture error:", error.message);
    send({ message: error.message }, 500);
  }
}).listen(54329, "127.0.0.1", () =>
  console.log(
    "Supabase fixture ready at http://127.0.0.1:54329 — no remote service used",
  ),
);

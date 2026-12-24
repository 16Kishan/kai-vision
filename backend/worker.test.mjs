import { test } from "node:test";
import assert from "node:assert/strict";
import { getPlatformProxy } from "wrangler";
import { readFileSync } from "node:fs";
import worker, { backup } from "./worker.mjs";
test("D1 isolation and version checks", async (t) => {
  const mf = await getPlatformProxy({ persist: false });
  t.after(() => mf.dispose());
  const db = mf.env.DB;
  for (const sql of readFileSync("migrations/0001.sql", "utf8")
    .split(";")
    .filter((x) => x.trim()))
    await db.prepare(sql).run();
  for (const id of ["a", "b"])
    await db
      .prepare("insert into user values(?,?,?,1,null,0,0)")
      .bind(id, id, id + "@example.org")
      .run();
  const body = JSON.stringify({
    format: 1,
    name: "A",
    docs: [
      {
        name: "Doc",
        subject: "Math",
        pages: ["notes"],
        history: [],
        misses: {},
        due: {},
      },
    ],
  });
  const send = (id, method = "GET", rev, origin = "https://app.test") =>
    backup(
      new Request("https://app.test/api/backup?download", {
        method,
        headers: {
          origin,
          "content-type": "application/json",
          "content-length": String(body.length),
          ...(rev ? { "if-match": rev } : {}),
        },
        body: method === "PUT" ? body : undefined,
      }),
      db,
      id,
    );
  assert.equal(
    (await send("a", "PUT", "new", "https://other.test")).status,
    403,
  );
  assert.equal((await send("a", "PUT", "new")).status, 200);
  assert.equal(await (await send("b")).json(), null);
  const row = await (await send("a")).json();
  assert.equal(row.payload.name, "A");
  assert.equal((await send("b", "DELETE", row.revision)).status, 409);
  assert.equal((await send("a", "PUT", row.revision)).status, 200);
  assert.equal((await send("a", "PUT", row.revision)).status, 409);
});
test("auth boundary and Google redirect", async (t) => {
  const proxy = await getPlatformProxy({ persist: false });
  t.after(() => proxy.dispose());
  const origin = "https://kai.example.com";
  const env = {
    DB: proxy.env.DB,
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
    GOOGLE_CLIENT_ID: " test ",
    GOOGLE_CLIENT_SECRET: "test",
  };
  for (const sql of readFileSync("migrations/0001.sql", "utf8")
    .split(";")
    .filter((x) => x.trim()))
    await env.DB.prepare(sql).run();
  const anon = await worker.fetch(new Request(origin + "/api/backup"), env);
  assert.equal(anon.status, 401);
  const login = await worker.fetch(
    new Request(origin + "/api/auth/sign-in/social", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "/desk.html#profile",
      }),
    }),
    env,
  );
  const redirect = new URL((await login.json()).url);
  assert.equal(redirect.hostname, "accounts.google.com");
  assert.equal(redirect.searchParams.get("client_id"), "test");
  const cookie = login.headers.get("set-cookie");
  assert.ok(cookie);
  assert.match(cookie, /Max-Age=600/i);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=Lax/i);
  const state = redirect.searchParams.get("state");
  const callback = (value, withCookie) => worker.fetch(
    new Request(origin + "/api/auth/callback/google?error=access_denied&state=" + encodeURIComponent(value), {
      headers: withCookie ? { cookie: cookie.split(";")[0] } : {},
    }), env);
  // A missing cookie must not be allowed through state validation.
  const missing = await callback(state, false);
  assert.match(missing.headers.get("location"), /error=state_mismatch/);
  // The valid browser state reaches the provider's cancellation result.
  const valid = await callback(state, true);
  assert.match(valid.headers.get("location"), /error=access_denied/);
  assert.match(valid.headers.get("location"), /#profile/);
  // Replaying the consumed state must fail.
  const replay = await callback(state, true);
  assert.match(replay.headers.get("location"), /error=state_mismatch/);
  assert.equal(
    redirect.searchParams.get("redirect_uri"),
    origin + "/api/auth/callback/google",
  );
});

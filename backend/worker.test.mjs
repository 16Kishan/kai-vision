import { test } from "node:test";
import assert from "node:assert/strict";
import { getPlatformProxy } from "wrangler";
import { readFileSync } from "node:fs";
import worker, { backup, handwriting } from "./worker.mjs";
test("D1 isolation and version checks", async (t) => {
  const mf = await getPlatformProxy({ persist: false, remoteBindings: false });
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
  const bodyInk=JSON.stringify({image:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="});
  const fake={DB:db,AI:{run:async(model,input)=>{
    assert.equal(input.messages[1].content[1].image_url.url,JSON.parse(bodyInk).image);
    return {choices:[{message:{content:"Lecture notes"}}]};
  }}};
  const readInk=(origin)=>handwriting(new Request("https://example.org/api/handwriting",{method:"POST",body:bodyInk,headers:{origin,"content-type":"application/json","content-length":String(bodyInk.length)}}),fake);
  assert.equal((await readInk("https://other.org")).status,403);
  assert.equal((await (await readInk("https://example.org")).json()).text,"Lecture notes");
  await db.prepare("UPDATE ink_budget SET calls=20").run();
  assert.equal((await readInk("https://example.org")).status,429);
  const notebook=(id,method="GET",revision,content,owner=id)=>backup(new Request("https://example.org/api/notepad?download",{
    method,headers:{"origin":"https://example.org","content-type":"application/json","x-kai-sync-owner":owner,...(revision?{"if-match":revision}:{})},
    body:JSON.stringify(content)
  }),db,id);
  const pages={list:[{title:"Class",text:"Math",lines:[{color:"#112233",erase:false,points:[[1,2,0.5]]}],log:[]}]};
  assert.equal((await notebook("a","PUT","new",{})).status,400);
  assert.equal((await notebook("a","PUT","new",pages)).status,200);
  assert.equal((await notebook("a","PUT","new",pages)).status,409);
  assert.equal((await notebook("b","GET",undefined,undefined,"a")).status,403);
  assert.equal(await (await notebook("b")).json(),null);
  assert.deepEqual((await (await notebook("a")).json()).payload,pages);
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
  // Content-Length is only a hint; validate actual streamed UTF-8 bytes.
  const maliciousLength = await backup(new Request("https://app.test/api/backup",{
    method:"PUT",headers:{origin:"https://app.test","content-type":"application/json","content-length":"1","if-match":"new"},
    body:JSON.stringify({...JSON.parse(body),name:"é".repeat(760000)})
  }),db,"a");
  assert.equal(maliciousLength.status,413);
  assert.equal(maliciousLength.headers.get("x-content-type-options"),"nosniff");
  assert.equal(maliciousLength.headers.get("cache-control"),"private, no-store");
  assert.equal(await (await send("a")).json(),null);
  const noLength=await backup(new Request("https://app.test/api/backup",{
    method:"PUT",headers:{origin:"https://app.test","content-type":"application/json","if-match":"new"},body
  }),db,"a");
  assert.equal(noLength.status,200);

  assert.equal(await (await send("b")).json(), null);
  const row = await (await send("a")).json();
  assert.equal(row.payload.name, "A");
  assert.equal((await send("b", "DELETE", row.revision)).status, 409);
  assert.equal((await send("a", "PUT", row.revision)).status, 200);
  assert.equal((await send("a", "PUT", row.revision)).status, 409);
});
test("auth boundary and Google redirect", async (t) => {
  const proxy = await getPlatformProxy({ persist: false, remoteBindings: false });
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

test("authenticated cloud backup and restore round trip", async (t) => {
  // Privileged fixture helpers exist only in this isolated test instance.
  const { betterAuth } = await import("better-auth");
  const { testUtils } = await import("better-auth/plugins");
  const proxy = await getPlatformProxy({ persist: false, remoteBindings: false });
  t.after(() => proxy.dispose());
  const origin = "https://kai.example.com";
  const env = {
    DB: proxy.env.DB,
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: crypto.randomUUID() + crypto.randomUUID(),
    GOOGLE_CLIENT_ID: "local-fixture",
    GOOGLE_CLIENT_SECRET: "local-fixture",
  };
  for (const sql of readFileSync("migrations/0001.sql", "utf8")
    .split(";").filter((x) => x.trim()))
    await env.DB.prepare(sql).run();
  const fixture = betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: origin,
    plugins: [testUtils()],
  });
  const helpers = (await fixture.$context).test;
  const a = await helpers.saveUser(helpers.createUser({email: "a@example.test", name: "Fixture A"}));
  const b = await helpers.saveUser(helpers.createUser({email: "b@example.test", name: "Fixture B"}));
  const headersA = (await helpers.login({ userId: a.id })).headers;
  const headersB = (await helpers.login({ userId: b.id })).headers;
  const sample = {
    format: 1, name: "Sample",
    examPlan:{name:"OS",date:"2027-01-15",start:"2026-12-30",time:"18:00",minutes:30,topics:["Paging"]},
    docs: [{ name: "Sample notes", subject: "Operating systems",
      pages: ["A process is a running program."],
      history: [{date: "2026-12-24", score: 2, total: 3}],
      misses: {process: 1}, due: {process: {days: 1, next: 1800000000000}}, reviewDaily:{"2026-12-24":[0,1,2,0]} }],
  };
  const send = (headers, path = "/api/backup", method = "GET", revision, data, expectedOwner) => {
    const h = new Headers(headers);
    h.set("origin", origin);
    if (revision) h.set("if-match", revision);
    if (expectedOwner) h.set("x-kai-sync-owner", expectedOwner);
    const body = data === undefined ? undefined : JSON.stringify(data);
    if (body !== undefined) {
      h.set("content-type", "application/json");
      h.set("content-length", String(Buffer.byteLength(body)));
    }
    return worker.fetch(new Request(origin + path, { method, headers: h, body }), env);
  };
  assert.equal(await (await send(headersA)).json(), null);
  assert.equal((await send(headersB, "/api/backup", "PUT", "new", sample, a.id)).status, 403);
  const committed=await send(headersA, "/api/backup", "PUT", "new", sample, a.id);
  assert.equal(committed.status,200);
  const committedRevision=(await committed.json()).revision;
  assert.ok(committedRevision);
  const meta = await (await send(headersA)).json();
  assert.equal(meta.revision,committedRevision);
  assert.ok(meta.saved);
  assert.equal(meta.payload, undefined);
  const restored = await (await send(headersA, "/api/backup?download", "GET", meta.revision)).json();
  assert.deepEqual(restored.payload, sample);
  assert.equal(await (await send(headersB, "/api/backup?download")).json(), null);
  assert.equal((await send(headersB, "/api/backup", "DELETE", meta.revision)).status, 409);
  assert.equal((await send(headersA, "/api/backup", "PUT", "new", sample)).status, 409);
  assert.equal((await send(headersA, "/api/backup", "PUT", meta.revision, {...sample, name: "Updated"})).status, 200);
  assert.equal((await send(headersA, "/api/backup?download", "GET", meta.revision)).status, 409);
  const current = await (await send(headersA, "/api/backup?download")).json();
  assert.equal(current.payload.name, "Updated");
  assert.equal((await send(headersA, "/api/backup", "DELETE", current.revision)).status, 200);
  assert.equal(await (await send(headersA)).json(), null);
  const signout = await send(headersA, "/api/auth/sign-out", "POST", undefined, {});
  assert.equal(signout.status, 200);
  assert.equal((await send(headersA)).status, 401);
});

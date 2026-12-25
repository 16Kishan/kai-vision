import { betterAuth } from "better-auth";
import { validate } from "../backup.mjs";
const json = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" },
  });
export async function backup(req, db, user) {
  const url = new URL(req.url);
  const revision = req.headers.get("if-match");
  const expectedOwner = req.headers.get("x-kai-sync-owner");
  if (expectedOwner !== null && expectedOwner !== user) return json({error:"Account changed."}, 403);
  const conflict = () =>
    json({ error: "Refresh your profile before retrying." }, 409);
  if (req.method === "GET") {
    const fields = url.searchParams.has("download")
      ? "saved,revision,payload"
      : "saved,revision";
    const row = await db
      .prepare("SELECT " + fields + " FROM backups WHERE owner=?")
      .bind(user)
      .first();
    if (revision && row?.revision !== revision) return conflict();
    if (row?.payload) row.payload = JSON.parse(row.payload);
    return json(row);
  }
  if (req.headers.get("origin") !== url.origin) return json(null, 403);
  if (req.method === "DELETE" && revision) {
    const result = await db
      .prepare("DELETE FROM backups WHERE owner=? AND revision=?")
      .bind(user, revision)
      .run();
    return result.meta.changes ? json(true) : conflict();
  }
  if (req.method !== "PUT" || !revision) return json(null, 405);
  if (req.headers.get("content-type") !== "application/json")
    return json(null, 415);
  const limit = 1500000;
  const size = Number(req.headers.get("content-length") ?? 0);
  if (size > limit) return json(null, 413);
  let data;
  try {
    if(!req.body)return json(null,400);
    const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
    let bytes=0,raw="";
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        bytes+=value.byteLength;
        if(bytes>limit){await reader.cancel();return json(null,413)}
        raw+=decoder.decode(value,{stream:true});
      }
      raw+=decoder.decode();
    }finally{reader.releaseLock()}
    data = JSON.stringify(validate(JSON.parse(raw)));
    // Canonical serialization can be longer than the incoming encoding.
    if(new TextEncoder().encode(data).byteLength>limit)return json(null,413);
  } catch {
    return json(null, 400);
  }
  const args = [crypto.randomUUID(), Date.now(), data, user];
  const query =
    revision === "new"
      ? db
          .prepare(
            "INSERT INTO backups(revision,saved,payload,owner) VALUES (?,?,?,?) ON CONFLICT(owner) DO NOTHING",
          )
          .bind(...args)
      : db
          .prepare(
            "UPDATE backups SET revision=?,saved=?,payload=? WHERE owner=? AND revision=?",
          )
          .bind(...args, revision);
  return (await query.run()).meta.changes ? json({revision:args[0],saved:args[1]}) : conflict();
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/")
      return env.ASSETS.fetch(new URL("/index.html", url));
    if (
      !env.GOOGLE_CLIENT_ID ||
      !env.GOOGLE_CLIENT_SECRET ||
      !env.BETTER_AUTH_SECRET ||
      url.origin !== env.BETTER_AUTH_URL
    )
      return json({configured:false}, 503);
    const auth = betterAuth({
      // Keep the signed state cookie alive for the full verification lifetime.
      // State validation remains mandatory.
      advanced: { cookies: { state: { attributes: { maxAge: 600 } } } },
      onAPIError: { errorURL: url.origin + "/desk.html#profile" },
      baseURL: env.BETTER_AUTH_URL,
      secret: env.BETTER_AUTH_SECRET,
      database: env.DB,
      socialProviders: {
        google: {
          clientId: env.GOOGLE_CLIENT_ID.trim(),
          clientSecret: env.GOOGLE_CLIENT_SECRET.trim(),
        },
      },
    });
    if (url.pathname.startsWith("/api/auth/")) return auth.handler(req);
    if (url.pathname !== "/api/backup") return json(null, 404);
    const session = await auth.api.getSession({ headers: req.headers });
    if (!session) return json(null, 401);
    return backup(req, env.DB, session.user.id);
  },
};

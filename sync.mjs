// Keep a revision and content digest for the last agreed snapshot. Never
// infer permission to overwrite from a newer timestamp or a missing row.
export const SYNC_KEY = "kaiVisionSyncV1";
export const MAX_SYNC_BYTES = 1_500_000;
export async function digest(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,"0")).join("");
}
export function syncDecision(baseline, localDigest, remoteRevision) {
  if (baseline.revision !== remoteRevision) {
    if (!remoteRevision) return "deleted";
    return baseline.digest === localDigest ? "pull" : "conflict";
  }
  return baseline.digest === localDigest ? "current" : "push";
}
export function parseSync(raw) {
  try {
    const state = JSON.parse(raw);
    if (typeof state?.owner === "string" && state.owner &&
        typeof state.revision === "string" && state.revision &&
        /^[0-9a-f]{64}$/.test(state.digest)) return state;
  } catch {}
  return null;
}
export function snapshotFits(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength <= MAX_SYNC_BYTES;
}
// Dependency injection keeps the account, revision and conflict checks testable.
export async function syncOnce({ state, snapshot, getSession, getRemote, put, stillEnabled, setBaseline }) {
  if (!state || !stillEnabled(state)) return "disabled";
  if ((await getSession())?.user?.id !== state.owner) return "account";
  if (!stillEnabled(state)) return "disabled";
  const local = await snapshot();
  const localDigest = await digest(local);
  const remote = await getRemote(state.owner);
  if (!stillEnabled(state)) return "disabled";
  const decision = syncDecision(state, localDigest, remote?.revision ?? null);
  if (decision !== "push") return decision;
  if (!snapshotFits(local)) return "too-large";
  // CAS against the last agreed revision, NOT the newest remote revision.
  const result = await put(state.owner, state.revision, local);
  if (!result?.revision) throw new Error("Missing sync revision.");
  if (stillEnabled(state)) setBaseline({...state,revision:result.revision,digest:localDigest});
  return "current";
}

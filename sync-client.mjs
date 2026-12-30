import {validate, snapshotWithExam, EXAM_PLAN_KEY} from "./backup.mjs";
import {SYNC_KEY, parseSync, digest, snapshotFits, syncOnce} from "./sync.mjs";

const messages = {
  disabled:"Automatic sync is off.",
  current:"Synced · saved changes are up to date.",
  pull:"Cloud changes available. Open Profile to use the cloud copy.",
  conflict:"Sync paused · both copies changed. Open Profile to choose which copy to keep.",
  deleted:"Sync paused · cloud copy was deleted. Open Profile to resolve.",
  account:"Sync turned off · sign-in changed. Enable it again for your account.",
  "too-large":"Sync paused · library exceeds 1.5 MB. Export a JSON backup.",
  offline:"Offline · changes are saved on this device.",
  working:"Checking cloud sync…",
  error:"Sync paused · could not check cloud. Your local copy is unchanged."
};
let pending = null, timer, controller, lastStatus = "disabled";
export const state = () => parseSync(localStorage.getItem(SYNC_KEY));
const rawState = () => localStorage.getItem(SYNC_KEY);
function publish(status) {
  lastStatus = status;
  const footer = document.querySelector("#sync-status");
  if (footer) {
    footer.hidden = !state() && status !== "account";
    footer.textContent = messages[status] || messages.error;
  }
  const panel = document.querySelector("#automatic-sync-status");
  if (panel) panel.textContent = messages[status] || messages.error;
}
export function syncStatus() { return messages[lastStatus] || messages.error; }

export async function cloudRequest(path, method = "GET", body, revision, owner, signal) {
  const headers = { "Content-Type":"application/json" };
  if (revision) headers["If-Match"] = revision;
  if (owner) headers["X-KAI-Sync-Owner"] = owner;
  const response = await fetch("/api/"+path,{method,headers,body:JSON.stringify(body),cache:"no-store",credentials:"same-origin",signal});
  if (!response.ok) {
    const err = new Error("Cloud request failed ("+response.status+").");
    err.status = response.status;
    throw err;
  }
  return response.json();
}
function savedSnapshot(includeExam) {
  const raw=localStorage.getItem("kaiVisionV1");
  if (!raw) throw new Error("No saved library.");
  return snapshotWithExam({format:1,name:localStorage.kaiName||"",docs:JSON.parse(raw)},localStorage,includeExam);
}
function setState(value) {
  localStorage.setItem(SYNC_KEY,JSON.stringify(value));
}
export async function stopSync() {
  localStorage.removeItem(SYNC_KEY);
  clearTimeout(timer);
  controller?.abort();
  if(pending) await pending.catch(()=>{});
  publish("disabled");
}
function exclusive(fn) {
  return navigator.locks ? navigator.locks.request("kai-vision-cloud-sync",fn) : fn();
}
// Only the explicit enable action creates or adopts a baseline.
export async function enableSync(owner, snapshot) {
  await stopSync();
  return exclusive(async()=>{
    if ((await cloudRequest("auth/get-session"))?.user?.id !== owner) throw new Error("Your sign-in changed.");
    const local=validate(snapshot);
    if(!snapshotFits(local)) throw new Error("Library exceeds 1.5 MB. Use Export JSON.");
    const localDigest=await digest(local);
    let baselineDigest=localDigest;
    const row=await cloudRequest("backup?download","GET",undefined,undefined,owner);
    let revision=row?.revision;
    if(row) {
      const remote=validate(row.payload);
      baselineDigest=await digest(remote);
      // A legacy backup has no opinion about an exam plan. Compare the library
      // independently and let the next revision-checked sync add the timetable.
      const {examPlan,...legacyLocal}=local;
      if(baselineDigest!==localDigest &&
         (Object.hasOwn(remote,"examPlan")||await digest(legacyLocal)!==baselineDigest))
        throw new Error("Cloud and device copies differ. Restore the cloud copy or manually replace it before enabling sync.");
    } else {
      const result=await cloudRequest("backup","PUT",local,"new",owner);
      revision=result.revision;
    }
    if(!revision)throw new Error("Cloud revision missing. Try again.");
    // Do not silently enable if another tab signed out or changed accounts.
    if ((await cloudRequest("auth/get-session"))?.user?.id !== owner) throw new Error("Your sign-in changed.");
    setState({owner,revision,digest:baselineDigest,examSync:true});
    publish("current");
  });
}
// Upgrade existing opt-in separately; preserve the last agreed revision/digest.
export async function enableExamSync(owner) {
  return exclusive(async()=>{
    const baseline=state(), raw=rawState();
    if(!baseline||baseline.owner!==owner||
       (await cloudRequest("auth/get-session"))?.user?.id!==owner||
       rawState()!==raw)
      throw Error("Your sync state changed. Reopen Profile.");
    setState({...baseline,examSync:true});
  });
}
// After a confirmed pull the caller writes the chosen snapshot and reloads.
export async function adoptSync(owner, revision, snapshot) {
  if (!revision) throw new Error("Cloud revision missing.");
  if ((await cloudRequest("auth/get-session"))?.user?.id !== owner) throw new Error("Your sign-in changed.");
  setState({owner,revision,digest:await digest(validate(snapshot)),examSync:true});
  publish("current");
}
export async function runSync() {
  if(pending) return pending;
  if(!state()) return publish("disabled");
  if(!navigator.onLine)return publish("offline");
  controller=new AbortController();
  const signal=controller.signal;
  pending=exclusive(async()=>{
    const baseline=state(), raw=rawState();
    if(!baseline||signal.aborted)return;
    const unchanged=()=>!signal.aborted&&rawState()===raw;
    publish("working");
    try {
      const result=await syncOnce({
        state:baseline,snapshot:()=>savedSnapshot(baseline.examSync===true),
        getSession:()=>cloudRequest("auth/get-session","GET",undefined,undefined,undefined,signal),
        getRemote:owner=>cloudRequest("backup","GET",undefined,undefined,owner,signal),
        put:(owner,revision,data)=>cloudRequest("backup","PUT",data,revision,owner,signal),
        stillEnabled:unchanged,setBaseline:setState
      });
      if(signal.aborted)return;
      if(result==="account"){
        if(unchanged()) localStorage.removeItem(SYNC_KEY);
        publish("account");
      } else publish(result);
    } catch(err) {
      if(signal.aborted)return;
      if([401,403].includes(err.status)){
        if(unchanged()) localStorage.removeItem(SYNC_KEY);
        publish("account");
      } else publish(err.status===409?"conflict":err.status===413?"too-large":!navigator.onLine?"offline":"error");
    }
  }).finally(()=>{pending=null;controller=null});
  return pending;
}
function schedule() {
  if(!state())return;
  clearTimeout(timer);
  timer=setTimeout(()=>void runSync(),8000);
}
export function initSync() {
  if(document.querySelector("#sync-status"))return;
  const footer=document.querySelector("footer");
  if(footer){
    const badge=document.createElement("span");
    badge.id="sync-status"; badge.setAttribute("role","status"); badge.hidden=true;
    footer.prepend(badge);
  }
  window.addEventListener("kai-library-changed",schedule);
  window.addEventListener("online",()=>void runSync());
  window.addEventListener("offline",()=>{if(state())publish("offline")});
  window.addEventListener("storage",event=>{
    if(event.key===SYNC_KEY){
      if(!state()){controller?.abort();publish("disabled");}
      else if(!pending) schedule();
    } else if(["kaiVisionV1","kaiName",EXAM_PLAN_KEY].includes(event.key))schedule();
  });
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&state())schedule()});
  setInterval(()=>{if(!document.hidden&&state())void runSync()},90000);
  if(state())void runSync();
}

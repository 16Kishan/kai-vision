import { validate, snapshotWithExam, restoreExam } from "./backup.mjs";
import {initSync, state, stopSync, enableSync, enableExamSync, adoptSync, runSync, syncStatus, cloudRequest} from "./sync-client.mjs";
initSync();
export function profile(main, docs, button, options = {}) {
  main.innerHTML = `<h2>Profile</h2><div class="grid"><article><small>On this device</small><h3 id="greeting"></h3><form><input maxlength="42" aria-label="Display name" placeholder="Display name" required><button class="primary">Save name</button></form><p id="stats"></p><progress max="100" value="0"></progress><p id="accuracy"></p></article><article><h2>Library backup</h2><p class="muted">Includes your display name, extracted text, bookmarks, personal annotations, exam timetable and progress. Keep your backup private.</p><div id="files"></div><input hidden type="file" accept=".json" id="restore"></article></div><article id="cloud"><h2>Cloud backup</h2><p>Local mode · Nothing is uploaded. Use a backup file to move your library between devices.</p></article><p role="status" id="notice"></p>`;
  const get = (s) => main.querySelector(s),
    notice = get("#notice"),
    field = get("form input"),
    cloud = get("#cloud");
  let name = localStorage.kaiName || "";
  field.value = name;
  function greet() {
    get("#greeting").textContent = name || "Your study profile";
  }
  greet();
  get("form").onsubmit = (e) => {
    e.preventDefault();
    name = field.value.trim();
    localStorage.kaiName = name;
    window.dispatchEvent(new Event("kai-library-changed"));
    greet();
    notice.textContent = "Name saved in this browser.";
  };
  const attempts = docs.flatMap((d) => d.history || []),
    correct = attempts.reduce((s, h) => s + h.score, 0),
    total = attempts.reduce((s, h) => s + h.total, 0);
  get("#stats").textContent =
    docs.length + " documents · " + attempts.length + " quizzes completed";
  get("progress").value = total ? (correct / total) * 100 : 0;
  get("#accuracy").textContent = total
    ? correct + " of " + total + " answers correct"
    : "Take a quiz to see your accuracy.";
  const snapshot = () => snapshotWithExam({ format: 1, name:localStorage.kaiName||"", docs },localStorage);
  const restore = async (data, adopted) => {
    validate(data);
    if (
      !confirm(
        adopted ? "Replace this device’s library and any included exam timetable with the cloud copy and enable automatic uploads of future saved changes (including exam plans) to "+adopted.email+"? Export first to keep your current data." : "Replace this browser’s current library, name and exam timetable with the backup? Older backups leave the timetable unchanged. Export first to keep your current data.",
      )
    )
      return;
    await stopSync();
    localStorage.kaiVisionV1 = JSON.stringify(data.docs);
    localStorage.kaiName = data.name;
    restoreExam(data,localStorage);
    if(adopted){
      try { await adoptSync(adopted.owner,adopted.revision,data); }
      catch { alert("Cloud copy restored locally; sync is off. Enable it again in Profile."); }
    }
    location.reload();
  };
  const file = get("#restore");
  button(
    "Export JSON",
    () => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(snapshot())], { type: "application/json" }),
      );
      link.download = "kai-vision-backup.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    },
    "primary",
    get("#files"),
  );
  button("Restore file", () => file.click(), "", get("#files"));
  file.onchange = async () => {
    try {
      const f = file.files[0];
      if (!f) return;
      if (f.size > 16000000) throw Error();
      await restore(JSON.parse(await f.text()));
    } catch (err) {
      notice.textContent =
        "Restore failed. Check your backup format and available browser storage.";
    } finally {
      file.value = "";
    }
  };
  let busy=false;
  const run = async (fn) => {
    if(busy)return;
    busy=true;
    try {
      notice.textContent = "Connecting…";
      await fn();
      notice.textContent = "";
    } catch (err) {
      if (err.status === 503) {
        cloud.textContent = "Cloud sign-in is being configured. You can still export or restore a local backup.";
      }
      if (err.message === "setup" || err.status === 503) {
        notice.textContent = "";
        return;
      }
      notice.textContent =
        err.status ? "Cloud action failed. Reopen Profile to refresh before retrying." : (err.message || "Cloud action failed.");
    } finally {busy=false;}
  };
  const api = cloudRequest;
  async function refresh() {
    const session = await api("auth/get-session");
    cloud.innerHTML = "<h2>Cloud backup & sync</h2>";
    if (!session) {
      if(state())await stopSync();
      if (new URLSearchParams(location.search).has("error")) {
        const message = document.createElement("p");
        message.setAttribute("role", "status");
        message.textContent = "Sign-in did not complete. Start a fresh Google sign-in in this tab and finish within ten minutes.";
        cloud.append(message);
      }
      button(
        "Continue with Google",
        () =>
          run(async () => {
            const data = await api("auth/sign-in/social", "POST", {
              provider: "google",
              callbackURL: "/desk.html#profile",
            });
            location.assign(data.url);
          }),
        "primary",
        cloud,
      );
      return;
    }
    const info = document.createElement("p");
    info.textContent =
      session.user.email +
      " · Cloud library limit 1.5 MB. Local notes stay on this device after sign-out.";
    cloud.append(info);
    button(
      "Sign out",
      () =>
        run(async () => {
          await stopSync();
          localStorage.removeItem("kaiPadCloud1");
          await api("auth/sign-out", "POST", {});
          await refresh();
        }),
      "",
      cloud,
    );
    const owner=session.user.id;
    const row = await api("backup","GET",undefined,undefined,owner);
    const area=document.createElement("section");
    area.className="sync-panel";
    area.innerHTML='<h3>Automatic sync</h3><p class="muted">Opt in on each device. Saved library changes and exam timetables upload automatically after opt-in. Cloud changes wait for your approval before replacing local notes. Focus sessions, assignments and daily goals stay on this device.</p><p id="automatic-sync-status" role="status"></p>';
    cloud.append(area);
    if(state()&&state().owner!==owner)await stopSync();
    const active=state()?.owner===owner;
    area.querySelector("#automatic-sync-status").textContent=active?syncStatus():"Automatic sync is off.";
    if(active){
      if(state()?.examSync!==true){
        const hint=document.createElement("p");hint.className="muted";
        hint.textContent="Your existing sync permission covers the library. Include the exam timetable to sync it too.";
        area.append(hint);
        button("Include exam timetable",()=>run(async()=>{
          if(!confirm("Include your exam name, date, daily study time and topics in automatic uploads to "+session.user.email+"?"))return;
          await enableExamSync(owner);await runSync();await refresh();
        }),"",area);
      }
      button("Sync now",()=>run(async()=>{await runSync();await refresh();}),"primary",area);
      button("Turn off sync",()=>run(async()=>{await stopSync();await refresh();}),"",area);
    }else{
      button("Enable automatic sync",()=>run(async()=>{
        if(options.recovery||!options.isCurrent?.()||!options.save?.())throw Error("Save a valid current library before enabling sync.");
        if(!confirm("Enable automatic uploads of your extracted notes, name, annotations, bookmarks, exam timetable and study progress to "+session.user.email+" on this device? You can turn this off any time."))return;
        await enableSync(owner,snapshot());await runSync();await refresh();
      }),"primary",area);
    }
    if(row){
      button(active?"Use cloud copy & keep sync":"Use cloud copy & enable sync",()=>run(async()=>{
        const latest=await api("backup?download","GET",undefined,undefined,owner);
        if(!latest)return;
        await restore(latest.payload,{owner,revision:latest.revision,email:session.user.email});
      }),"",area);
    }
    // Manual replacement requires explicit opt-out while automatic sync is active.
    if(active) {
      const hint=document.createElement("p");hint.className="muted";
      hint.textContent="To keep this device's conflicting copy, turn off sync and use Replace cloud backup, then enable sync again.";
      area.append(hint);
      return;
    }
    if (row) info.append(" Saved " + new Date(row.saved).toLocaleString());
    button(
      row ? "Replace cloud backup" : "Back up now",
      () =>
        run(async () => {
          if(options.recovery||!options.isCurrent?.())throw Error("Export or reload this stale or recovering library before uploading.");
          const data = snapshot();
          if (new Blob([JSON.stringify(data)]).size > 1500000) {
            alert("Use Export JSON for libraries above 1.5 MB.");
            return;
          }
          if (
            confirm(
              "Upload your extracted notes, bookmarks, personal annotations, scores, exam timetable and display name to " +
                session.user.email +
                " and replace the previous backup?",
            )
          ) {
            await api("backup", "PUT", data, row?.revision || "new",owner);
            await refresh();
          }
        }),
      "primary",
      cloud,
    );
    if (row) {
      button(
        "Restore cloud copy",
        () =>
          run(async () =>
            restore(
              (await api("backup?download", "GET", undefined, row.revision, owner))
                .payload,
            ),
          ),
        "",
        cloud,
      );
      button(
        "Delete cloud copy",
        () =>
          run(async () => {
            if (confirm("Permanently delete this cloud backup?")) {
              await api("backup", "DELETE", undefined, row.revision,owner);
              await refresh();
            }
          }),
        "",
        cloud,
      );
    }
  }
  if (!navigator.onLine) {
    cloud.innerHTML = "<h2>Cloud backup</h2><p>Offline. Reconnect and reopen Profile to sign in or manage cloud backups. Local export and restore still work.</p>";
  } else {
    cloud.textContent = "Checking sign-in…";
    run(refresh);
  }
}

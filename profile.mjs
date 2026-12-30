import { validate, snapshotWithExam, restoreExam } from "./backup.mjs";
import { configured, connect } from "./cloud.mjs";
const client = configured ? connect() : null;
export function profile(main, docs, button) {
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
  const snapshot = () => snapshotWithExam({ format: 1, name, docs },localStorage);
  const restore = (data) => {
    validate(data);
    if (
      !confirm(
        "Replace this browser’s current library, name and exam timetable with the backup? Older backups leave the timetable unchanged. Export first to keep your current data.",
      )
    )
      return;
    localStorage.kaiVisionV1 = JSON.stringify(data.docs);
    localStorage.kaiName = data.name;
    restoreExam(data,localStorage);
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
      restore(JSON.parse(await f.text()));
    } catch {
      notice.textContent =
        "Restore failed. Check your backup format and available browser storage.";
    } finally {
      file.value = "";
    }
  };
  if (!client) return;
  const run = async (fn) => {
    try {
      notice.textContent = "Connecting…";
      await fn();
      notice.textContent = "";
    } catch {
      notice.textContent =
        "Cloud action failed. Reopen Profile to refresh before retrying.";
    }
  };
  const check = async (request) => {
    const { data, error } = await request;
    if (error) throw error;
    return data;
  };
  async function refresh() {
    const db = await client;
    const { session } = await check(db.auth.getSession());
    cloud.innerHTML = "<h2>Cloud backup</h2>";
    if (!session) {
      button(
        "Continue with Google",
        () =>
          run(() =>
            check(
              db.auth.signInWithOAuth({
                provider: "google",
                options: { redirectTo: location.origin + location.pathname },
              }),
            ),
          ),
        "primary",
        cloud,
      );
      return;
    }
    const { user } = await check(db.auth.getUser());
    const info = document.createElement("p");
    info.textContent =
      user.email +
      " · Manual backup only. Signing out leaves local data on this device.";
    cloud.append(info);
    button(
      "Sign out",
      () =>
        run(async () => {
          await check(db.auth.signOut({ scope: "local" }));
          await refresh();
        }),
      "",
      cloud,
    );
    const table = () => db.from("kai_backup");
    const row = await check(
      table().select("saved_at,revision").eq("owner", user.id).maybeSingle(),
    );
    const current = () =>
      table()
        .select("payload")
        .eq("owner", user.id)
        .eq("revision", row.revision)
        .single();
    if (row)
      info.append(" Last backup: " + new Date(row.saved_at).toLocaleString());
    button(
      row ? "Replace cloud backup" : "Back up now",
      () =>
        run(async () => {
          if (
            !confirm(
              "Upload this browser’s entire library, extracted notes, bookmarks, personal annotations, display name, exam timetable and scores to " +
                user.email +
                "? This replaces any previous backup.",
            )
          )
            return;
          const values = { payload: snapshot() };
          await check(
            (row
              ? table()
                  .update(values)
                  .eq("owner", user.id)
                  .eq("revision", row.revision)
              : table().insert(values)
            )
              .select("revision")
              .single(),
          );
          await refresh();
        }),
      "primary",
      cloud,
    );
    if (row) {
      button(
        "Restore cloud copy",
        () => run(async () => restore((await check(current())).payload)),
        "",
        cloud,
      );
      button(
        "Delete cloud copy",
        () =>
          run(async () => {
            if (confirm("Delete your cloud backup permanently?")) {
              await check(
                table()
                  .delete()
                  .eq("owner", user.id)
                  .eq("revision", row.revision)
                  .select("revision")
                  .single(),
              );
              await refresh();
            }
          }),
        "",
        cloud,
      );
    }
  }
  run(refresh);
}

import { validate } from "./backup.mjs";
export function profile(main, docs, button) {
  main.innerHTML = `<h2>Profile</h2><div class="grid"><article><small>On this device</small><h3 id="greeting"></h3><form><input maxlength="42" aria-label="Display name" placeholder="Display name" required><button class="primary">Save name</button></form><p id="stats"></p><progress max="100" value="0"></progress><p id="accuracy"></p></article><article><h2>Library backup</h2><p class="muted">Includes your display name, extracted text, bookmarks, personal annotations and progress. Keep your backup private.</p><div id="files"></div><input hidden type="file" accept=".json" id="restore"></article></div><article id="cloud"><h2>Cloud backup</h2><p>Local mode · Nothing is uploaded. Use a backup file to move your library between devices.</p></article><p role="status" id="notice"></p>`;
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
  const snapshot = () => validate({ format: 1, name, docs });
  const restore = (data) => {
    validate(data);
    if (
      !confirm(
        "Replace this browser’s current library and name with the backup? Export first to keep your current data.",
      )
    )
      return;
    localStorage.kaiVisionV1 = JSON.stringify(data.docs);
    localStorage.kaiName = data.name;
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
    } catch (err) {
      notice.textContent =
        "Restore failed. Check your backup format and available browser storage.";
    } finally {
      file.value = "";
    }
  };
  const run = async (fn) => {
    try {
      notice.textContent = "Connecting…";
      await fn();
      notice.textContent = "";
    } catch (err) {
      if (err.message === "setup") {
        notice.textContent = "";
        return;
      }
      notice.textContent =
        "Cloud action failed. Reopen Profile to refresh before retrying.";
    }
  };
  async function api(path, method = "GET", body, revision) {
    const headers = { "Content-Type": "application/json" };
    if (revision) headers["If-Match"] = revision;
    const response = await fetch("/api/" + path, {
      method,
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.status === 503) {
      cloud.textContent =
        "Cloud sign-in is being configured. You can still export or restore a local backup.";
      return Promise.reject(new Error("setup"));
    }
    if (!response.ok) throw Error();
    return response.json();
  }
  async function refresh() {
    const session = await api("auth/get-session");
    cloud.innerHTML = "<h2>Cloud backup</h2>";
    if (!session) {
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
      " · Manual backups up to 1.5 MB. Local notes stay on this device after sign-out.";
    cloud.append(info);
    button(
      "Sign out",
      () =>
        run(async () => {
          await api("auth/sign-out", "POST", {});
          await refresh();
        }),
      "",
      cloud,
    );
    const row = await api("backup");
    if (row) info.append(" Saved " + new Date(row.saved).toLocaleString());
    button(
      row ? "Replace cloud backup" : "Back up now",
      () =>
        run(async () => {
          const data = snapshot();
          if (new Blob([JSON.stringify(data)]).size > 1500000) {
            alert("Use Export JSON for libraries above 1.5 MB.");
            return;
          }
          if (
            confirm(
              "Upload your extracted notes, bookmarks, personal annotations, scores and display name to " +
                session.user.email +
                " and replace the previous backup?",
            )
          ) {
            await api("backup", "PUT", data, row?.revision || "new");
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
              (await api("backup?download", "GET", undefined, row.revision))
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
              await api("backup", "DELETE", undefined, row.revision);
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

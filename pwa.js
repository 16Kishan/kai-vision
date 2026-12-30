(() => {
  const status = document.querySelector("#pwa-status");
  const install = document.querySelector("#install-app");
  const update = document.querySelector("#update-app");
  if (!status || !install || !update) return;
  let promptEvent, ready = false, applying = false, registration, installed = false;

  function refreshStatus() {
    if (!navigator.onLine) status.textContent = ready ? "Offline · Local study available" : "Offline · Connect once to prepare offline study";
    else status.textContent = ready ? "Offline ready" : "Preparing offline mode…";
  }
  function installedMode() {
    return installed || window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  }
  install.hidden = installedMode();
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    promptEvent = event;
    install.hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    promptEvent = null;
    install.hidden = true;
    refreshStatus();
  });
  install.addEventListener("click", async () => {
    if (!promptEvent) {
      status.textContent = "Use your browser’s Install app or Add to Home Screen option, if supported.";
      return;
    }
    const prompt = promptEvent;
    promptEvent = null;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") {
        installed = true;
        install.hidden = true;
        refreshStatus();
      }
    } catch {
      status.textContent = "Installation is not available in this browser.";
    }
  });
  window.addEventListener("online", refreshStatus);
  window.addEventListener("offline", refreshStatus);
  if (!("serviceWorker" in navigator) || !window.isSecureContext) {
    status.textContent = "Offline installation unavailable in this browser";
    install.hidden = true;
    return;
  }
  refreshStatus();
  function showUpdate() {
    update.hidden = !(registration?.waiting && navigator.serviceWorker.controller);
    if (!update.hidden) {
      document.body.append(update);
    }
  }
  update.addEventListener("click", () => {
    if (!registration?.waiting) {
      if (confirm("Reload the updated app? Finish any active quiz first.")) location.reload();
      return;
    }
    // Unsaved quiz progress may be lost on reload; explicit user action.
    if (!confirm("Reload to install the update? Finish any active quiz first.")) return;
    applying = true;
    update.disabled = true;
    registration.waiting.postMessage("ACTIVATE_UPDATE");
  });
  let controlled = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!controlled) { controlled = true; ready = true; refreshStatus(); return; }
    if (applying) location.reload();
    else {
      ready = true;
      refreshStatus();
      update.hidden = false;
      update.textContent = "Reload updated app";
      document.body.append(update);
    }
  });
  (async () => {
    try {
      // Reuse the already-installed worker offline. Calling register() again
      // can attempt a script fetch that fails despite a valid cached shell.
      registration = await navigator.serviceWorker.getRegistration("./");
      if (!registration) {
        if (!navigator.onLine) {
          refreshStatus();
          return;
        }
        registration = await navigator.serviceWorker.register("./sw.js", {updateViaCache:"none"});
      }
      if (registration.active) {
        ready = true;
        refreshStatus();
      }
      showUpdate();
      registration.installing?.addEventListener("statechange", showUpdate);
      registration.addEventListener("updatefound", () => {
        registration.installing?.addEventListener("statechange", showUpdate);
      });
      await navigator.serviceWorker.ready;
      ready = true;
      refreshStatus();
      showUpdate();
      if (navigator.onLine) registration.update().catch(() => {});
    } catch {
      status.textContent = "Offline setup unavailable. Online study still works.";
    }
  })();
})();

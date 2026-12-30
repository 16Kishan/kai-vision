// This entry point stays outside the offline shell so old installations can reach it.
const message = document.querySelector('[role="status"]');
const retry = document.querySelector("button");
retry.onclick = () => location.reload();
async function openLatest() {
  if (!("serviceWorker" in navigator)) return location.replace("./desk.html");
  const registration = await navigator.serviceWorker.register("./sw.js", {updateViaCache:"none"});
  if (!registration.installing && !registration.waiting) await registration.update();
  const worker = registration.installing || registration.waiting || registration.active;
  if (!worker) throw Error("No release available");
  message.textContent = "Preparing the offline files…";
  await new Promise((resolve, reject) => {
    const timer = setTimeout(()=>finish(false),90000);
    function finish(ok) {
      clearTimeout(timer);
      worker.removeEventListener("statechange", check);
      if(ok) resolve(); else reject(Error("Installation incomplete"));
    }
    function check() {
      if(worker.state==="installed") worker.postMessage("ACTIVATE_UPDATE");
      if(worker.state==="activated") finish(true);
      if(worker.state==="redundant") finish(false);
    }
    worker.addEventListener("statechange",check);
    check();
  });
  location.replace("./desk.html");
}
openLatest().catch(()=>{
  message.textContent="The update could not finish. Check your connection and try again.";
  retry.hidden=false;
});

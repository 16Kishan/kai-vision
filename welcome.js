try {
  if (localStorage.kaiVisionV1)
    document.querySelector("#start").innerHTML =
      "Resume studying <span>→</span>";
} catch {}
const example = document.querySelector("#example");
const modes = [...document.querySelectorAll("#choices button")];
function render(mode) {
  modes.forEach((button, i) =>
    button.setAttribute("aria-pressed", String(i === mode)),
  );
  if (mode === 0) {
    example.innerHTML =
      "<h3>What is deadlock?</h3><p>Deadlock is a state where processes wait indefinitely for resources held by each other.</p><small>Source &nbsp; / &nbsp; Page 2</small>";
  } else if (mode === 1) {
    example.innerHTML =
      "<h3>What prevents circular wait?</h3><button>Process scheduling</button><button>Resource ordering</button><button>Paging</button><p></p>";
    example.querySelectorAll("button").forEach(
      (b, i) =>
        (b.onclick = () => {
          example.querySelector("p").textContent =
            i === 1
              ? "Correct. A common acquisition order breaks the cycle."
              : "Try again. Look at the last sentence on page 2.";
        }),
    );
  } else {
    example.innerHTML =
      "<h3>When does circular wait occur?</h3><button>Reveal answer</button>";
    example.querySelector("button").onclick = () => renderAnswer();
  }
  document.querySelector("mark").style.backgroundColor =
    mode === 0 ? "#ead4a8" : "transparent";
}
function renderAnswer() {
  example.innerHTML =
    "<p>Each process waits for a resource held by the next process in a cycle.</p><button>Show question</button>";
  example.querySelector("button").onclick = () => render(2);
}
modes.forEach((button, i) => (button.onclick = () => render(i)));
render(0);

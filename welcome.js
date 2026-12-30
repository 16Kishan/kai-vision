try {
  if (localStorage.kaiVisionV1)
    document.querySelector("#start").innerHTML = "Resume studying <span>→</span>";
} catch {}
const example = document.querySelector("#example");
const modes = [...document.querySelectorAll("#choices button")];
const passages = [...document.querySelectorAll(".paper mark")];
function highlight(index) {
  passages.forEach((p,i)=>p.classList.toggle("selected",i===index));
}
function render(mode) {
  modes.forEach((button,i)=>button.setAttribute("aria-pressed",String(i===mode)));
  example.classList.toggle("quiz",mode===1);
  highlight(mode===0?0:-1);
  if(mode===0) {
    example.innerHTML="<h3>Why are both processes stuck?</h3><p>A needs the scanner that B holds. B needs the printer that A holds. Neither can finish and release its resource.</p><small>Operating Systems · Page 2</small>";
  } else if(mode===1) {
    example.innerHTML="<h3>What prevents circular wait?</h3><button>Process scheduling</button><button>Resource ordering</button><button>Paging</button><p></p>";
    const answers=[...example.querySelectorAll("button")];
    answers.forEach((button,i)=>{
      button.setAttribute("aria-pressed","false");
      button.onclick=()=>{
        answers.forEach(b=>b.setAttribute("aria-pressed",String(button===b)));
        highlight(2);
        example.querySelector("p").textContent=i===1
          ?"Correct. If both processes request the printer first, neither can hold the scanner while waiting for the printer."
          :"Try again. Look at the order in which the processes request resources.";
      };
    });
  } else {
    example.innerHTML="<h3>When does circular wait occur?</h3><button>Reveal answer</button>";
    example.querySelector("button").onclick=()=>{
      highlight(1);
      example.innerHTML="<h3>When does circular wait occur?</h3><p></p><button>Show question</button>";
      example.querySelector("p").textContent=passages[1].textContent;
      example.querySelector("button").onclick=()=>render(2);
    };
  }
}
modes.forEach((button,i)=>button.onclick=()=>render(i));
render(1);

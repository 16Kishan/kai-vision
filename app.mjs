import {validatePad} from "./pad-data.mjs";
import {notepad} from "./notepad.mjs";
import {EXAM_PLAN_KEY,examPlans} from "./backup.mjs";
import {readFocus,dayKey,folderSyllabi,sessionBreakdown,examWeek,examClashes,freeExamTime,studyCalendar} from "./focus.mjs";
import { profile } from "./profile.mjs";
import { index, lectureSources, citationPage, recallCheck, noteTurn, notePrompt, deck, summarize, quizCard, quizQuestions, packPractice, readPractice, libraryView } from "./engine.mjs";
import { studyPlan, performanceDashboard, studentDashboard, dailyRevision } from "./planner.mjs";
import { dailyGoal, remainingSeconds, examScore, studyActivity } from "./exam.mjs";
import { ratings, scheduleReview, reviewQueue, reviewStats, recordReviewDay } from "./review.mjs";
import { loadLibrary, activeTopics, recordTopic, missCount } from "./integrity.mjs";
import { createLocalOCR, imageCanvas, pdfCanvas, cleanText, isImage, MAX_SCAN_PAGES } from "./ocr.mjs";
import { focusDashboard } from "./focus-ui.mjs";
import { NOTE_LIMIT, findPages, filterPassages, bookmarkPages, toggleBookmark, annotation, updateAnnotation, notebookEntries, revisionReport } from "./notebook.mjs";
let examSession = null, examTimer = null, noteDraft = null;
const $ = (s) => document.querySelector(s),
  main = $("main"),
  status = $("#status");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const sample = {
  name: "Operating Systems",
  subject: "CSE · Sample notes",
  pages: [
    "Process scheduling is the selection of a ready process for CPU execution. Round robin assigns a fixed time slice to each ready process. Context switching saves the state of one process and restores another.",
    "Deadlock is a state where processes wait indefinitely for resources held by each other. Circular wait occurs when each process waits for a resource held by the next process in a cycle. Resource ordering prevents circular wait by enforcing a common acquisition order.",
    "Paging is a technique that divides virtual memory into fixed-size pages. A page fault occurs when a requested page is absent from physical memory. Least recently used replacement evicts the page whose last access was furthest in the past.",
  ],
};
let persistedLibrary=localStorage.getItem("kaiVisionV1");
const libraryLoad=loadLibrary(persistedLibrary,sample);
let docs = libraryLoad.docs,
  d,
  rows,
  cards,
  tab;
function save() {
  if(libraryLoad.recovery!==null){status.textContent="Recovery mode: the original library is preserved. Export it before restoring a valid backup.";return false;}
  try {
    if(localStorage.getItem("kaiVisionV1")!==persistedLibrary){
      status.textContent="Library changed in another tab. Your unsaved changes remain here; export from Profile before reloading.";
      return false;
    }
    const next=JSON.stringify(docs);
    localStorage.kaiVisionV1=next;
    persistedLibrary=next;
    window.dispatchEvent(new Event("kai-library-changed"));
    return true;
  } catch {
    status.textContent = "Browser storage full. Changes are temporary.";
    return false;
  }
}
// Keep reading positions separate from the synced document and its annotations.
const readingKey="kaiVisionReadingV1";
function documentKey(doc){
  return JSON.stringify([doc.name,doc.pages.length,doc.pages[0].length,doc.pages.at(-1).length]);
}
function readingHistory(){
  try{
    const list=JSON.parse(localStorage.getItem(readingKey));
    if(Array.isArray(list))return list.filter(r=>typeof r?.key==="string"&&Number.isInteger(r.page)&&r.page>0);
  }catch{}
  return [];
}
function lastPage(doc){
  return Math.min(doc.pages.length,readingHistory().find(r=>r.key===documentKey(doc))?.page||1);
}
function rememberReading(doc,page){
  if(libraryLoad.recovery!==null)return;
  const key=documentKey(doc);
  const recent=readingHistory().filter(r=>r.key!==key);
  try{localStorage.setItem(readingKey,JSON.stringify([{key,page},...recent].slice(0,12)))}catch{}
}
function openDoc(doc, view = "Home", remember=true) {
  if (!leaveExam()) return;
  flushNote();
  d = doc;
  if(remember)rememberReading(doc,lastPage(doc));
  d.history ??= [];
  d.due ??= {};
  d.misses ??= {};
  rows = index(d.pages);
  cards = deck(rows);
  show(view);
}
const icons = {
  Home:"M3 10L12 3L21 10V21H15V14H9V21H3Z",
  Library:"M4 4v16 M8 4v16 M12 5l4-1 4 15-4 1z",
  Notepad:"M14 5l5 5M4 20l5-1L21 7l-5-5L4 14z M4 22h16",
  Notebook:"M5 3h13a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5z M3 7h4 M3 12h4 M3 17h4 M11 8h5",
  "Ask notes":"M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2z M8 9h8 M8 13h5",
  Flashcards:"M3 9h18v12H3z M5 6h14 M8 3h8 M9 15h6",
  Quiz:"M9 4H5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-4 M9 2h6v5H9z M8 14l3 3 5-6",
  Exam:"M12 6a8 8 0 1 0 .01 0 M10 2h4 M12 2v4 M18 8l2-2 M12 14l3-3",
  Planner:"M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M8 15h2 M14 15h2",
  "Study space":"M3 9V5a2 2 0 0 1 2-2h4 M15 3h4a2 2 0 0 1 2 2v4 M21 15v4a2 2 0 0 1-2 2h-4 M9 21H5a2 2 0 0 1-2-2v-4 M12 8a4 4 0 1 0 .01 0",
  Profile:"M12 3a4 4 0 1 0 .01 0 M4 21v-2a8 6 0 0 1 16 0v2"
};
const tabs=Object.keys(icons);
const startKey = "kaiVisionStartScreen";
const startScreens = [...tabs.filter(name => name !== "Profile"), "Resume writing"];
function startScreen() {
  try {
    const screen = localStorage.getItem(startKey);
    if (startScreens.includes(screen)) return screen;
  } catch {}
  return "Home";
}
function addStartPicker() {
  const panel = document.createElement("div");
  panel.innerHTML = '<label for="start-screen">Start screen</label><select id="start-screen" style="display:block;width:100%;margin:8px 0"></select><p class="muted" role="status">Applies on this device. Shortcuts still open their own tools.</p>';
  const picker = panel.querySelector("select");
  for (const name of startScreens) picker.add(new Option(name,name));
  picker.value = startScreen();
  picker.onchange = () => {
    const feedback = panel.querySelector("p");
    try {
      localStorage.setItem(startKey,picker.value);
      feedback.textContent = picker.value === "Resume writing"
        ? "Next launch opens your last Notepad page in wide screen."
        : "Next launch on this device will open " + picker.value + ".";
    } catch {
      picker.value = startScreen();
      feedback.textContent = "This browser could not save your start screen.";
    }
  };
  main.querySelector("#accuracy").after(panel);
}
function icon(name){
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
}
function button(label, fn, cls = "", parent = main) {
  const el = document.createElement("button");
  el.textContent = label;
  el.className = cls;
  el.onclick = fn;
  parent.append(el);
  return el;
}
function showEvidence(container,text,excerpt){
  const start=excerpt?text.indexOf(excerpt):-1;
  if(start<0)return;
  const mark=document.createElement("mark");
  mark.textContent=excerpt;
  container.replaceChildren(text.slice(0,start),mark,text.slice(start+excerpt.length));
  const scroller=container.closest("aside")||container;
  scroller.scrollTop+=mark.getBoundingClientRect().top-scroller.getBoundingClientRect().top-scroller.clientHeight/4;
}
function source(n, doc = d, showDocument = false, excerpt="") {
  $("aside").innerHTML =
    "<small>SOURCE • PAGE " + citationPage(doc,n) + "</small>" + (showDocument ? "<h3>" + esc(doc.name) + "</h3>" : "") + "<p>" + esc(doc.pages[n - 1]) + "</p>";
  if(showDocument&&Number.isInteger(doc.padIndex)){
    button("Open Notepad page →",()=>{
      let current;
      try{current=JSON.parse(localStorage.getItem("kaiVisionNotepad1"))?.list?.[doc.padIndex]}catch{}
      if(current?.text!==doc.pages[0]){status.textContent="Notes changed. Reopen Ask notes to refresh sources.";return}
      show("Notepad",doc.padIndex);
    },"",$("aside"));
  }else if (showDocument) button("Open source page →", () => { openDoc(doc, "Notebook"); reader(n); showEvidence($(".note-source"),doc.pages[n-1],excerpt); }, "", $("aside"));
  $("aside").scrollTop = 0;
  if(excerpt)showEvidence($("aside p"),doc.pages[n-1],excerpt);
}
function cite(r, parent, showDocument = false) {
  const p = document.createElement("p");
  p.textContent = r.text;
  parent.append(p);
  button(
    (showDocument ? r.doc.name + " · " : "") + "p. " + citationPage(r.doc,r.page),
    () => {
      source(r.page, r.doc || d, showDocument,r.text);
      const panel=$("aside").closest("details");
      if(panel) panel.open=true;
      $("aside").scrollIntoView({ block: "nearest" });
    },
    "ref",
    p,
  );
}
function leaveExam() {
  if (!examSession) return true;
  if (!confirm("Leave this exam? This unfinished attempt will not be saved.")) return false;
  clearInterval(examTimer);
  examSession = null;
  return true;
}
window.addEventListener("beforeunload", event => {
  const stored=flushNote();
  if (examSession || !stored) { event.preventDefault(); event.returnValue = ""; }
});
function show(name,requestedPage) {
  if (examSession && name === "Exam") return;
  if (!leaveExam()) return;
  const stored=flushNote();
  noteDraft=null;
  tab = name;
  if(stored)status.textContent = "";
  $("nav").replaceChildren();
  $("#view-title").textContent=name;
  tabs.forEach((t) => {
    const navButton = button(t, () => show(t), t === tab ? "active" : "", $("nav"));
    navButton.insertAdjacentHTML("afterbegin",icon(t));
    if (t === tab) navButton.setAttribute("aria-current", "page");
  });
  const active = $("nav .active");
  if (active && $("nav").scrollWidth > $("nav").clientWidth) {
    const rail=$("nav");
    rail.scrollLeft=Math.max(0,active.offsetLeft-(rail.clientWidth-active.offsetWidth)/2);
  }
  main.innerHTML =
    "<small>" +
    esc(d.subject) +
    " / " +
    d.pages.length +
    " PAGES</small><h2>" +
    esc(d.name) +
    "</h2>";

  if (tab === "Profile") {
    profile(main, docs, button, {save, recovery:libraryLoad.recovery!==null, isCurrent:()=>localStorage.getItem("kaiVisionV1")===persistedLibrary});
    return addStartPicker();
  }
  if (tab === "Planner") return renderPlanner();
  if (tab === "Exam") return renderExam();
  if (tab === "Library") return renderLibrary();
  if (tab === "Flashcards") return renderFlashcards();
  if (tab === "Notepad") return notepad(main,(title,text)=>{
    createTextNotes();
    const fields=main.querySelector(".note-create form").elements;
    fields.title.value=title;
    fields.subject.value="Lectures";
    fields.content.value=text;
  },requestedPage);
  if (tab === "Notebook") return renderNotebook();
  if (tab === "Study space") return focusDashboard(main,()=>tab==="Study space");
  if (tab === "Home") {
    const tries = d.history.reduce((a, h) => a + (h.answered??h.total), 0),
      hits = d.history.reduce((a, h) => a + h.score, 0);
    const lastPad=renderStudentDashboard();
    const page=lastPage(d);
    const demo=d.subject===sample.subject && d.name===sample.name;
    $("#home-note").innerHTML=`
      <div class="home-copy"><small>${demo?"Sample notes":"Continue reading"}</small>
      <h1>${esc(d.name)}</h1>
      <p>${demo?"CSE":esc(d.subject)} · Page ${page} of ${d.pages.length}</p>
      <div class="actions"></div></div>`;
    const actions=$("#home-note .actions");
    button(demo?"Read sample":page>1?"Continue reading":"Read notes",()=>{show("Notebook");reader(page)},"primary",actions);
    if(cards.length>=2)button("Start quiz",()=>show("Quiz"),"",actions);
    const recent=$("#recent-docs");
    const others=readingHistory().map(r=>docs.find(doc=>documentKey(doc)===r.key))
      .filter(doc=>doc&&doc!==d&&doc.subject!==sample.subject).slice(0,3);
    recent.hidden=!others.length;
    for(const doc of others){
      const row=button("",()=>{const n=lastPage(doc);openDoc(doc,"Notebook");reader(n)},"recent-row",recent);
      row.innerHTML=icon("Notebook")+`<span>${esc(doc.name)}</span><span>p. ${lastPage(doc)} →</span>`;
    }
    $("#progress").hidden=!d.history.length;
    $("#progress").innerHTML=`<summary>Revision history · ${d.history.length}</summary>
      <p>${tries?Math.round(hits/tries*100)+"% accuracy on answered questions":"No questions answered"}</p>`;
    const write=button("",()=>show("Notepad"),"home-write",$("#home-date"));
    write.innerHTML=icon("Notepad")+"<span>"+(lastPad?"Resume · "+esc(lastPad.title||"Untitled"):"Open Notepad")+"</span>";
    const top = summarize(rows, 5);
    top.forEach((r,i) => {
      if(i===2)$("#extracts").insertAdjacentHTML("beforeend",'<details id="more-points"><summary>Show remaining points ('+(top.length-2)+')</summary></details>');
      cite(r,i<2?$("#extracts"):$("#more-points"));
    });
    if (!top.length) $("#extracts").append("Not enough text to summarize.");
    if (top.length) button("Copy summary", async (e) => {
      const btn = e.currentTarget;
      try {
        await navigator.clipboard.writeText(top.map(r => r.text + " (p. " + r.page + ")").join("\n"));
        btn.textContent = "Copied";
      } catch { status.textContent = "Clipboard unavailable. Select and copy the excerpts."; }
    }, "", $("#extracts"));
    source(top[0]?.page || 1);
    for (const h of d.history.slice(-5).reverse())
      $("#progress").innerHTML +=
        "<p>" +
        esc(h.date) +
        " · " +
        h.score +
        " / " +
        h.total +
        '</p><progress aria-label="Revision score" max="' +
        h.total +
        '" value="' +
        h.score +
        '"></progress>';
  }
  if (tab === "Ask notes") {
    let lectures=[];
    try{lectures=lectureSources(JSON.parse(localStorage.getItem("kaiVisionNotepad1"))?.list)}catch{}
    main.innerHTML = `<div class="grid"><article id="conversation">
      <div class="ask-head"><h2>Doubt Solver</h2><button id="clear-chat" hidden>New chat</button></div>
      <div class="ask-settings"><label>Search in <select id="search-scope"><option value="current">Current document</option><option value="all">All documents</option><option value="lectures">Notepad</option><option value="both">Library + Notepad</option></select></label>
      <label>Answer style <select id="answer-style"><option value="simple">Simple</option><option value="steps">Step by step</option><option value="exam">Exam answer</option></select></label>
      <label><input type="checkbox" id="local-draft"> Local AI</label></div>
      <form><input required placeholder="What is deadlock?" maxlength="1000" aria-label="Question"><button class="primary">Ask ↑</button></form>
      <label id="follow-label" hidden><input type="checkbox" id="follow"> Use previous answer’s sources</label>
      <p class="muted" id="ask-hint">Try “Stack vs Queue” to compare two topics. Search stays on this device. Answer styles use optional local AI and may require a model download.</p>
      <div id="answers" aria-live="polite"></div></article><aside></aside></div>`;
    const answers=$("#answers"),field=$("#conversation form input"),scope=$("#search-scope");
    const reset=$("#clear-chat"),follow=$("#follow"),ai=$("#local-draft");
    const collection=()=>scope.value==="both"?[...docs,...lectures]:scope.value==="lectures"?lectures:scope.value==="all"?docs:[d];
    let previous=null;
    function clearChat(){
      previous=null;
      answers.replaceChildren();
      field.value="";
      field.placeholder="What is deadlock?";
      follow.checked=false;
      reset.hidden=$("#follow-label").hidden=true;
      if(scope.value==="lectures"){
        $("aside").textContent="Search saved Key points, including handwriting you converted and added to your notes.";
      }else source(1);
      field.focus();
    }
    source(1);
    reset.onclick=scope.onchange=clearChat;
    $("#conversation form").onsubmit=e=>{
      e.preventDefault();
      if(!field.value.trim())return;
      const turn=noteTurn(collection(),field.value,previous,follow.checked);
      const {q,results,context}=turn;
      follow.checked=false;
      field.value="";
      reset.hidden=false;
      const box=document.createElement("section");
      answers.prepend(box);
      while(answers.children.length>10)answers.lastElementChild.remove();
      box.innerHTML="<h3>"+esc(q)+"</h3>";
      if(turn.missing?.length){
        const gap=document.createElement("p");
        gap.className="muted";
        gap.textContent="No matching passage in this search scope for "+turn.missing.join(" or ")+".";
        box.append(gap);
      }
      if(!results.length){
        if(!turn.missing)box.append(scope.value==="lectures"&&!lectures.length?"No text in Notepad yet. Add typed key points or review a local Read ink draft and add it to key points.":"No matching passage in this search scope. Try another keyword or search Library + Notepad.");
        $("aside").textContent="No matching source for this question.";
        previous=null;
        $("#follow-label").hidden=true;
        return;
      }
      previous=turn;
      field.placeholder="Ask a follow-up or a new question";
      $("#follow-label").hidden=false;
      if(context.length){
        const hint=document.createElement("small");
        hint.textContent="Following up on “"+context.at(-1).slice(0,100)+"”";
        box.append(hint);
      }
      source(results[0].page,results[0].doc,true,results[0].text);
      const draft=document.createElement("div");
      draft.className="note-draft";
      box.append(draft);
      const sources=document.createElement("div");
      sources.className="best-answer";
      box.append(sources);
      const related=document.createElement("details");
      const extra=results.slice(1).filter(r=>!r.continuation).length;
      if(!turn.missing&&extra){
        const summary=document.createElement("summary");
        summary.textContent="Related passages ("+extra+")";
        related.append(summary);
      }
      for(const [i,r] of results.entries()){
        const heading=document.createElement("small");
        heading.textContent="["+(i+1)+"] "+(r.topic||(r.continuation?"In context":i?"Related passage":"From your notes"));
        const parent=i&&!turn.missing&&!r.continuation?related:sources;
        parent.append(heading);
        cite(r,parent,true);
      }
      if(related.childElementCount)sources.append(related);
      if(turn.missing?.length)return;
      const check=recallCheck(turn);
      if(check){
        const details=document.createElement("details");
        details.className="doubt-check";
        const prompt=document.createElement("summary");
        prompt.textContent="Quick check · "+check.question;
        const solution=document.createElement("p");
        solution.textContent=check.answer+" · Source [1]";
        details.append(prompt,solution);box.append(details);
      }
      const explain=button("Explain with local AI",generate,"ref",box);
      if(ai.checked)void generate();
      async function generate(){
        const style=$("#answer-style").value;
        explain.disabled=true;
        explain.textContent="Preparing local answer…";
        let session;
        try{
          if(!window.LanguageModel||await LanguageModel.availability()==="unavailable")throw Error();
          if(!box.isConnected)return;
          session=await LanguageModel.create();
          if(!box.isConnected)return;
          const reply=await session.prompt(notePrompt(turn,style));
          if(!reply.trim()||!box.isConnected)throw Error();
          const refs=Array.from(reply.matchAll(/\[(\d+)\]/g),m=>Number(m[1]));
          if(!refs.length||refs.some(n=>n<1||n>results.length)){
            explain.replaceWith("Local answer lacked valid references. Use the original passages above.");
            return;
          }
          const tag=document.createElement("small");
          tag.textContent="AI draft · Verify against the passages below";
          const body=document.createElement("p");
          body.textContent=reply;
          draft.append(tag,body);
          for(const ref of new Set(refs)){
            const hit=results[ref-1];
            button("["+ref+"] "+hit.doc.name+" · p. "+citationPage(hit.doc,hit.page),()=>{
              source(hit.page,hit.doc,true,hit.text);
              $("aside").scrollIntoView({block:"nearest"});
            },"ref",draft);
          }
          explain.remove();
        }catch{
          explain.replaceWith("Local AI unavailable. Read the cited passages above.");
        }finally{session?.destroy();}
      }
    };
  }
  if (tab === "Quiz") {
    const setup = document.createElement("article");
    main.append(setup);
    setup.className="practice-panel";
    const mixed=quizQuestions(cards,d.misses,"mixed",20,Math.random,d.lastPractice);
    if(!mixed.length){
      setup.innerHTML="<h2>More text needed</h2><p>Add two different concepts with clear descriptions. Try one term = definition per line.</p>";
      button("Choose notes",()=>show("Library"),"primary",setup);
      return;
    }
    const pending=activeTopics(d);
    const weak=quizQuestions(cards,pending,"weak",20).filter(q=>missCount(pending,q.term)>0);
    setup.innerHTML=`<div class="practice-head"><h2>Choose your practice</h2>
      <label>Questions <select id="quiz-count" aria-label="Question count"></select></label></div>
      <div id="practice-options"></div>`;
    const count=$("#quiz-count");
    const lengths=[...new Set([5,10,20].map(n=>Math.min(n,mixed.length)))];
    for(const n of lengths)count.add(new Option(n,n));
    count.value=Math.min(10,mixed.length);
    function choice(label,pool,description,cls){
      const row=document.createElement("div");
      row.className="practice-row";
      $("#practice-options").append(row);
      const info=document.createElement("span");
      row.append(info);
      const action=button(label,()=>{
        practice(setup,pool.slice(0,Number(count.value)));
      },cls,row);
      action.disabled=!pool.length;
      const update=()=>{
        const n=Math.min(pool.length,Number(count.value));
        info.textContent=n?n+(n===1?" question":" questions")+" · "+description:"No missed or skipped terms to retry.";
      };
      count.addEventListener("change",update);
      update();
    }
    choice("Mixed practice",mixed,"From across these notes","primary");
    choice("Focus on weak topics",weak,"Missed or skipped since your last correct answer","");
    const last=readPractice(cards,d.lastPractice);
    if(last)button("View last report",()=>practiceReport(setup,last.questions,last.answers),"ref",setup);


  }
}
function practice(el,questions){
  const answers=[];
  function next(){
    const i=answers.length,r=questions[i],total=questions.length;
    if(!r)return practiceReport(el,questions,answers);
    el.innerHTML=`<small>QUIZ • ${i+1} / ${total}</small>
      <progress aria-label="Quiz progress" max="${total}" value="${i}"></progress>
      <h2 tabindex="-1">${esc(r.prompt)}</h2><div></div>`;
    const area=el.querySelector("div");
    el.querySelector("h2").focus();
    function submit(option){
      if(answers.length!==i)return;
      answers.push(option);
      area.replaceChildren();
      const recovered=recordTopic(d,r.term,option,r.answer);
      if(answers.length===total){
        d.history.push({...examScore(questions,answers),mode:"practice",timestamp:Date.now(),date:new Date().toLocaleDateString()});
        d.lastPractice=packPractice(cards,questions,answers);
      }
      save();
      area.innerHTML=`<strong role="status" tabindex="-1"></strong><p></p>`;
      const feedback=area.firstElementChild;
      feedback.textContent=option===r.answer?(recovered?"Correct! Removed from weak topics.":"Correct!"):(option===null?"Skipped · ":"")+"Correct answer · "+r.answer;
      if(option!==null&&option!==r.answer){
        const picked=document.createElement("p");
        picked.textContent="Your answer · "+option;
        feedback.after(picked);
      }
      area.lastElementChild.textContent=r.text+" · p. "+r.page;
      el.querySelector("progress").value=i+1;
      button(i+1===total?"View report →":"Continue →",next,"primary",area);
      feedback.focus();
    }
    for(const option of r.options)button(option,()=>submit(option),"option",area);
    button("Skip question",()=>submit(null),"ref skip-question",area);
  }
  next();
}

function practiceReport(el,questions,answers){
  const {score,answered,total}=examScore(questions,answers);
  const retry=questions.filter((q,i)=>q.answer!==answers[i]);
  el.innerHTML=`<div class="practice-head"><h2 tabindex="-1">Quiz report</h2>
    <strong>${score} / ${total} correct · ${Math.round(score*100/total)}%</strong></div>
    <p class="muted">${answered} answered · ${answered-score} incorrect · ${total-answered} skipped</p>
    <div class="report-actions"></div><div class="report-items"></div>`;
  const actions=el.querySelector(".report-actions"),list=el.querySelector(".report-items");
  if(retry.length)button("Retry missed & skipped ("+retry.length+")",()=>practice(el,retry),"primary",actions);
  button("New quiz",()=>show("Quiz"),retry.length?"":"primary",actions);
  button("Back to home",()=>show("Home"),"",actions);
  const items=questions.map((q,i)=>({q,i,correct:answers[i]===q.answer}));
  for(const {q,i,correct} of items.sort((a,b)=>Number(a.correct)-Number(b.correct))){
    const row=document.createElement("details");
    const state=correct?"Correct":answers[i]===null?"Skipped":"Incorrect";
    row.innerHTML=`<summary><span>${i+1}. ${esc(q.label??q.term)}</span><small>${state} · p. ${q.page}</small></summary>
      <p>${esc(q.prompt)}</p>
      ${!correct&&answers[i]!==null?'<p class="muted">Your answer · '+esc(answers[i])+'</p>':""}
      <strong>Correct answer · ${esc(q.answer)}</strong><blockquote>${esc(q.text)}</blockquote>`;
    button("Open page "+q.page,()=>{show("Notebook");reader(q.page)},"ref",row);
    list.append(row);
  }
  el.querySelector("h2").focus();
}
$("#upload").onclick = () => { if (leaveExam()) { if (tab === "Exam") renderExam(); $("#file").click(); } };
function reviewScan(canvas,text,label,controller){
  const dialog=document.createElement("dialog");
  dialog.className="edit-library-dialog scan-review";
  dialog.setAttribute("aria-labelledby","review-title");
  dialog.innerHTML=`<form method="dialog">
    <h2 id="review-title">Check this scan</h2>
    <div class="muted"></div>
    <label>Recognised text<textarea rows="6" spellcheck="true"></textarea></label>
    <div class="dialog-actions"><button value="cancel">Cancel import</button>
    <button value="use" class="primary">Use reviewed text</button></div></form>`;
  dialog.querySelector(".muted").textContent=label+" · Low confidence. Compare with the original before studying.";
  const draft=dialog.querySelector("textarea");
  draft.value=text;
  canvas.setAttribute("aria-label","Original scan");
  draft.parentElement.before(canvas);
  document.body.append(dialog);
  return new Promise(resolve=>{
    const cancel=()=>dialog.close("cancel");
    controller.signal.addEventListener("abort",cancel,{once:true});
    dialog.onclose=()=>{
      controller.signal.removeEventListener("abort",cancel);
      dialog.remove();
      if(dialog.returnValue!=="use")controller.abort();
      resolve(draft.value.trim());
    };
    dialog.showModal();
  });
}
let importController = null;
$("#cancel-import").onclick = () => importController?.abort();
$("#file").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f || importController || !leaveExam()) return;
  if (tab === "Exam") renderExam();
  importController = new AbortController();
  const signal = importController.signal;
  $("#upload").disabled = true;
  $("#cancel-import").hidden = false;
  main.inert = true;
  $("nav").inert = true;
  let ocr, scanned = 0, empty = 0, label = "";
  async function recognize(canvas) {
    try {
      signal.throwIfAborted();
      if (++scanned > MAX_SCAN_PAGES) throw Error("OCR supports up to 20 scanned pages per import. Split the PDF and retry.");
      ocr ??= await createLocalOCR((stage, fraction) => {
        if (!signal.aborted) status.textContent = label + " · " + stage + " " + Math.round((fraction || 0)*100) + "%";
      }, signal);
      const result = await ocr.recognize(canvas);
      signal.throwIfAborted();
      const text=result.text && result.confidence<65
        ? await reviewScan(canvas,result.text,label,importController) : result.text;
      signal.throwIfAborted();
      if (!text) empty++;
      return text;
    } finally { canvas.width = canvas.height = 1; }
  }
  try {
    if (f.size > 20000000) throw Error("Choose a file under 20 MB.");
    const pages = [];
    if (/\.pdf$/i.test(f.name)) {
      const pdf = await import("./pdf.min.mjs");
      pdf.GlobalWorkerOptions.workerSrc = "./pdf.worker.min.mjs";
      const doc = await pdf.getDocument({data: await f.arrayBuffer(), isEvalSupported: false}).promise;
      try {
        if (doc.numPages > 200) throw Error("Choose up to 200 pages.");
        for (let i = 1; i <= doc.numPages; i++) {
          signal.throwIfAborted();
          status.textContent = "Reading page " + i + " / " + doc.numPages;
          const page = await doc.getPage(i);
          try {
            const text = cleanText((await page.getTextContent()).items.map(x => x.str).join(" "));
            if (text) pages.push(text);
            else {
              label = "OCR page " + i + " / " + doc.numPages;
              status.textContent = label;
              if (scanned >= MAX_SCAN_PAGES) throw Error("OCR supports up to 20 scanned pages per import. Split the PDF and retry.");
              pages.push(await recognize(await pdfCanvas(page)));
            }
          } finally { page.cleanup(); }
        }
      } finally { await doc.destroy(); }
    } else if (isImage(f)) {
      label = "OCR image";
      status.textContent = label;
      pages.push(await recognize(await imageCanvas(f)));
    } else if (/\.txt$/i.test(f.name)) pages.push(await f.text());
    else throw Error("Choose a PDF, TXT, PNG, JPEG, or WebP file.");
    signal.throwIfAborted();
    if (!pages.join("").trim()) throw Error("No readable text found. Try a clearer English scan or a selectable-text PDF.");
    const doc = { name: f.name, subject: "My notes", pages };
    docs.unshift(doc);
    openDoc(doc);
    if (save() && scanned) status.textContent = "OCR complete · " + scanned + " scanned page(s). Review recognition against the original." + (empty ? " " + empty + " page(s) yielded no text." : "");
  } catch (err) {
    status.textContent = signal.aborted ? "Import cancelled. No notes added." : (err?.message || String(err));
  } finally {
    try { await ocr?.close(); } catch {}
    importController = null;
    $("#upload").disabled = false;
    $("#cancel-import").hidden = true;
    main.inert = false;
    $("nav").inert = false;
  }
};
const seed = structuredClone(sample);
$("#theme").onclick = () =>
  (localStorage.theme = document.body.classList.toggle("dark")
    ? "dark"
    : "light");
document.body.classList.toggle("dark", localStorage.theme === "dark");
const recentKey=readingHistory()[0]?.key;
openDoc(docs.find(doc=>documentKey(doc)===recentKey)||docs[0],"Home",false);
if(libraryLoad.recovery!==null){
  const recovery=document.createElement("section");
  recovery.className="recovery-notice";
  recovery.setAttribute("role","alert");
  recovery.innerHTML="<strong>Library recovery mode</strong><p>Your existing browser data could not be read. It has not been changed. Sample notes are available, but edits will not be saved until you restore a valid backup in Profile.</p>";
  main.before(recovery);
  button("Export original data",()=>{
    const url=URL.createObjectURL(new Blob([libraryLoad.recovery],{type:"text/plain;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download="kai-vision-recovery.txt";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  },"primary",recovery);
}

function flushNote() {
  if (!noteDraft) return true;
  const {doc,page,field}=noteDraft;
  if (field.value===noteDraft.saved) return true;
  doc.annotations=updateAnnotation(doc,page,field.value);
  const stored=save();
  if(stored)noteDraft.saved=field.value;
  return stored;
}
function readerTools(page,search){
  const jump=$("#jump-page");
  jump.value=page;
  $("#jump-form").onsubmit=e=>{
    e.preventDefault();
    if(jump.valueAsNumber!==page)reader(jump.valueAsNumber);
  };
  const field=$("#find-text"),feedback=$("#find-feedback");
  const controls=$("#find-actions");
  const reset=()=>{
    controls.replaceChildren();
    feedback.textContent="";
    const mark=$(".note-source mark");
    if(mark)mark.replaceWith(mark.textContent);
  };
  field.oninput=reset;
  $("#find-form").onsubmit=e=>{
    e.preventDefault();
    const query=field.value.trim();
    reset();
    if(!query)return;
    const matches=findPages(d.pages,query);
    if(!matches.length){feedback.textContent="No matching pages";return}
    const index=Math.max(0,matches.findIndex(hit=>hit.page>=page));
    reader(matches[index].page,{query,matches,index});
  };
  if(!search)return;
  const {query,matches,index}=search;
  const hit=matches[index];
  field.value=query;
  feedback.textContent=matches.length===1?"1 matching page":`Matching page ${index+1} of ${matches.length}`;
  if(matches.length>1){
    for(const [delta,label] of [[-1,"Previous match"],[1,"Next match"]]){
      button(label,()=>{
        const i=(index+delta+matches.length)%matches.length;
        reader(matches[i].page,{query,matches,index:i});
      },"ref",controls);
    }
  }
  const source=$(".note-source"),mark=document.createElement("mark");
  const text=d.pages[page-1];
  mark.textContent=text.slice(hit.start,hit.end);
  source.replaceChildren(text.slice(0,hit.start),mark,text.slice(hit.end));
  source.scrollTop+=mark.getBoundingClientRect().top-source.getBoundingClientRect().top-source.clientHeight/3;
}
function reader(page,search=null) {
  if(!flushNote()){
    $("#note-saved").textContent="Could not save. Copy your changes before leaving.";
    return;
  }
  rememberReading(d,page);
  noteDraft=null;
  main.innerHTML=`<section class="notebook-head"><div><small>PAGE ${page} / ${d.pages.length}</small><h2>${esc(d.name)}</h2></div><button id="note-back">← Notebook</button></section>
    <section class="reader-tools" aria-label="Navigate document">
      <form id="jump-form"><label for="jump-page">Page</label><input id="jump-page" type="number" inputmode="numeric" min="1" max="${d.pages.length}" required><span>of ${d.pages.length}</span><button>Go</button></form>
      <form id="find-form"><input type="search" maxlength="160" id="find-text" placeholder="Find in this document" aria-label="Find in this document"><button>Find</button></form>
      <div class="find-results"><span role="status" id="find-feedback"></span><span id="find-actions"></span></div>
    </section>
    <div class="notebook-layout"><article><div class="note-source-head"><h3>Source page</h3><button id="note-bookmark"></button></div><p class="note-source">${esc(d.pages[page-1]||"No selectable text on this page.")}</p><div class="note-page-actions" id="note-page-actions"></div></article>
    <article><h3>My study notes</h3><p class="muted">Add your own explanations or reminders. The original source is unchanged.</p><label for="note-editor">Personal notes for page ${page}</label><textarea id="note-editor" maxlength="${NOTE_LIMIT}" rows="11" placeholder="Write your notes…"></textarea><div class="note-page-actions"><button class="primary" id="note-save">Save notes</button><small id="note-saved" role="status">Notes save when you leave this editor.</small></div></article></div>`;
  readerTools(page,search);
  const field=$("#note-editor");
  field.value=annotation(d,page);
  noteDraft={doc:d,page,field,saved:field.value};
  field.addEventListener("input",()=>{$("#note-saved").textContent="Unsaved changes";});
  $("#note-save").onclick=()=>{
    $("#note-saved").textContent=flushNote()?"Notes saved":"Storage full — changes are temporary";
  };
  function bookmarkLabel(){
    const checked=bookmarkPages(d).includes(page);
    $("#note-bookmark").textContent=checked?"Bookmarked ★":"Bookmark page";
    $("#note-bookmark").setAttribute("aria-pressed",String(checked));
  }
  bookmarkLabel();
  $("#note-bookmark").onclick=()=>{d.bookmarks=toggleBookmark(d,page);save();bookmarkLabel();};
  const nav=$("#note-page-actions");
  button("← Previous",()=>reader(page-1),"",nav).disabled=page===1;
  button("Next page →",()=>reader(page+1),"primary",nav).disabled=page===d.pages.length;
  $("#note-back").onclick=()=>{flushNote();noteDraft=null;renderNotebook()};
  window.scrollTo(0,0);
}
function renderNotebook() {
  flushNote();
  noteDraft=null;
  const entries=notebookEntries(docs);
  main.innerHTML=`<section class="notebook-head"><div><h2>Notebook</h2><p class="muted">Write beside your source pages and return to saved passages.</p></div><button class="primary" id="new-note-document">＋ Create text notes</button></section>
    <div class="notebook-layout"><article><h3>Continue reading</h3><label for="note-doc">Document</label><select id="note-doc"></select><label for="note-page">Page</label><select id="note-page"></select><button class="primary" id="note-open">Open page editor →</button></article>
    <article><small>YOUR LIBRARY</small><h3>Saved passages</h3><p class="muted">${entries.filter(x=>x.bookmarked).length} bookmarked pages · ${entries.filter(x=>x.note).length} annotated pages</p><div id="saved-filters"><input type="search" id="saved-query" aria-label="Search saved passages" placeholder="Search saved passages"><select aria-label="Passage type" id="saved-kind"><option value="all">All passages</option><option value="bookmarks">Bookmarks</option><option value="notes">With notes</option></select></div><div id="note-entries"></div></article></div>`;
  const select=$("#note-doc"), pages=$("#note-page");
  docs.forEach((doc,i)=>select.add(new Option(doc.subject+" · "+doc.name,String(i))));
  select.value=String(docs.indexOf(d));
  function fillPages(){
    const doc=docs[Number(select.value)];
    pages.replaceChildren();
    const marked=new Set(bookmarkPages(doc));
    doc.pages.forEach((_,i)=>pages.add(new Option("Page "+(i+1)+(marked.has(i+1)?" · ★":"")+(annotation(doc,i+1)?" · Notes":""),String(i+1))));
    pages.value=String(lastPage(doc));
  }
  select.onchange=fillPages;
  fillPages();
  // Capture the page before openDoc replaces the controls.
  $("#note-open").onclick=()=>{const doc=docs[Number(select.value)],page=Number(pages.value);openDoc(doc,"Notebook");reader(page)};
  const target=$("#note-entries");
  if(!entries.length){
    target.textContent="Bookmark a page or save personal notes to see it here.";
    $("#saved-filters").hidden=true;
  }else{
    const filter=$("#saved-kind"),query=$("#saved-query");
    function updatePassages(){
      const items=filterPassages(entries,query.value,filter.value);
      target.replaceChildren();
      if(!items.length)target.textContent="No matching passages.";
      for(const item of items){
        const el=document.createElement("div");
        el.className="saved-passage";
        el.innerHTML=`<div><small>${esc(item.doc.subject)} · ${esc(item.doc.name)} · p. ${item.page}${item.bookmarked?" · ★":""}</small><p>${esc((item.note||item.doc.pages[item.page-1]).slice(0,180))}</p></div>`;
        button("Open",()=>{openDoc(item.doc,"Notebook");reader(item.page)},"",el);
        target.append(el);
      }
    }
    query.oninput=filter.onchange=updatePassages;
    updatePassages();
  }
  $("#new-note-document").onclick=createTextNotes;
}
function createTextNotes(){
  const dialog=document.createElement("dialog");
  dialog.className="edit-library-dialog note-create";
  dialog.setAttribute("aria-labelledby","create-note-heading");
  dialog.innerHTML=`<form><h2 id="create-note-heading">Create text notes</h2><label>Title<input name="title" required maxlength="250"></label><label>Subject<input name="subject" required maxlength="120" value="My notes"></label><label>Source text<textarea name="content" rows="8" maxlength="60000" required></textarea></label><p class="muted">Creates a document you can quiz, annotate and bookmark. Source text stays fixed to preserve references.</p><div class="dialog-actions"><button type="button" id="create-cancel">Cancel</button><button class="primary" type="submit">Create document</button></div></form>`;
  main.append(dialog);
  const form=dialog.querySelector("form");
  $("#create-cancel").onclick=()=>dialog.close();
  form.onsubmit=e=>{
    e.preventDefault();
    const name=form.elements.title.value.trim(),subject=form.elements.subject.value.trim(),text=form.elements.content.value.trim();
    if(!name||!subject||!text){form.elements.content.setCustomValidity("Enter a title, subject and note text.");form.elements.content.reportValidity();form.elements.content.setCustomValidity("");return;}
    const doc={name,subject,pages:[text],history:[],due:{},misses:{}};
    docs.unshift(doc);
    dialog.close();
    openDoc(doc,"Notebook");
    save();
    reader(1);
  };
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  dialog.showModal();
}
function downloadRevisionReport(){
  const plan=studyPlan(docs);
  const report=revisionReport(plan,studyActivity(docs),new Date(),performanceDashboard(docs,plan));
  const url=URL.createObjectURL(new Blob([report],{type:"text/plain;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url;
  link.download="kai-vision-revision-report.txt";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function renderExamPlan(selected=0){
  const root=$("#exam-plan"), key=EXAM_PLAN_KEY, today=dayKey();
  let plan,week,raw,plans;
  try {
    raw=localStorage.getItem(key);
    plans=examPlans(JSON.parse(raw));
    root.replaceChildren();
    plan=plans[selected];
    if(plan)week=examWeek(plan,today);
  }catch{
    root.textContent="Exam plan unavailable. Your stored data has been left unchanged.";
    return;
  }
  function storePlan(next,index=selected,view=index){
    try{
      if(localStorage.getItem(key)!==raw){
        status.textContent="Plan changed in another tab. Reopen Planner before editing.";
        return;
      }
      const updated=plans.slice();
      if(next)updated[index]=next;
      else updated.splice(index,1);
      const value=updated.length>1?updated:updated[0]??null;
      examPlans(value);
      localStorage.setItem(key,JSON.stringify(value));
      window.dispatchEvent(new Event("kai-library-changed"));
      renderExamPlan(next?view:0);
    }catch{status.textContent="Could not save your exam plan in this browser.";}
  }
  function edit(plan,index){
    root.innerHTML=`<form class="prep-form">
      <h3 class="prep-wide">Exam prep</h3>
      <label class="prep-wide">Import syllabus from Notepad<select id="prep-source"><option value="">Choose a subject or enter topics manually</option></select></label>
      <label>Exam name<input name="exam" maxlength="80" placeholder="Operating Systems" required></label>
      <label>Exam date<input name="date" type="date" min="${today}" max="9999-12-31" required></label>
      <label>Daily start<input name="time" type="time" value="18:00" required></label>
      <label>Minutes per day<input name="minutes" type="number" min="10" max="120" value="30" required></label>
      <label class="prep-wide">Topics, one per line<textarea name="topics" rows="4" maxlength="7260" placeholder="Paging&#10;Deadlocks&#10;Scheduling" required></textarea></label>
      <details class="prep-wide" open><summary>Priority chapters</summary>
      <p class="muted">Imported chapters with missed or skipped terms are starred. Adjust the list below. Starred topics come first, get twice the time in mixed sessions and repeat more often during revision.</p>
      <div id="prep-priorities"></div></details>
      <output id="prep-preview" class="prep-wide" aria-live="polite"></output>
      <p class="prep-wide muted">Unchecked topics roll forward the next day. Changing topics or the exam date restarts the schedule and clears checkmarks.</p>
      <div class="prep-wide"><button type="submit" class="primary">Save timetable</button> <button type="button" id="prep-cancel">Cancel</button></div>
      <span role="alert" class="prep-wide"></span></form>`;
    const form=root.querySelector("form"), fields=form.elements;
    if(plan){
      fields.exam.value=plan.name;
      fields.date.value=plan.date;
      fields.time.value=plan.time;
      fields.minutes.value=plan.minutes;
      fields.topics.value=plan.topics.join("\n");
    }
    const source=$("#prep-source"),preview=$("#prep-preview");
    let syllabi=[];
    try{syllabi=folderSyllabi(JSON.parse(localStorage.getItem("kaiVisionNotepad1"))?.list??[])}catch{}
    syllabi.forEach((s,i)=>source.add(new Option(s.semester+" · "+s.subject+" ("+s.topics.length+")",String(i))));
    if(!syllabi.length){
      source.disabled=true;
      source.options[0].text="No folders yet · enter topics below";
    }
    const topics=()=>fields.topics.value.split("\n").map(t=>t.trim()).filter(Boolean);
    function forecast(){
      const list=topics();
      preview.replaceChildren();
      if(!list.length)return;
      const priorities=list.filter(t=>t.startsWith("★ ")).length;
      let message=list.length+" topics · "+priorities+" priority";
      if(fields.date.value&&fields.time.value&&fields.minutes.value){
        try{
          const minutes=Number(fields.minutes.value);
          const unchanged=plan&&plan.date===fields.date.value&&JSON.stringify(plan.topics)===JSON.stringify(list);
          const schedule=examWeek({name:"Preview",start:unchanged?plan.start:dayKey(),done:unchanged?plan.done:[],date:fields.date.value,time:fields.time.value,minutes,topics:list});
          message+=" · "+schedule.left+" study days · "+schedule.left*minutes+" min available";
          if(!schedule.left)message+=" · No study days before this exam.";
          else{
            if(schedule.left*minutes<list.length*5)message+=" · Less than 5 minutes per topic on average.";
            message+="\nFirst session · "+sessionBreakdown(schedule.days[0],minutes).join("  /  ");
          }
        }catch(error){message+=" · "+error.message}
      }
      preview.textContent=message;
    }
    function listPriorities(){
      const area=$("#prep-priorities");
      const list=topics();
      area.replaceChildren();
      list.slice(0,60).forEach((topic,i)=>{
        const row=document.createElement("label"),box=document.createElement("input");
        box.type="checkbox";box.checked=topic.startsWith("★ ");
        row.append(box,topic.replace(/^★ /,""));
        box.onchange=()=>{
          const current=topics();
          current[i]=(box.checked?"★ ":"")+current[i].replace(/^★ /,"");
          fields.topics.value=current.join("\n");forecast();
        };
        area.append(row);
      });
      forecast();
    }
    source.onchange=()=>{
      if(source.value==="")return;
      const s=syllabi[Number(source.value)];
      if(topics().length&&!confirm("Replace the syllabus in this form with the selected chapters?")){source.value="";return}
      if(!fields.exam.value.trim())fields.exam.value=s.subject;
      fields.topics.value=s.topics.join("\n");listPriorities();
    };
    fields.topics.oninput=listPriorities;
    for(const input of [fields.date,fields.minutes,fields.time])input.oninput=forecast;
    listPriorities();
    $("#prep-cancel").onclick=()=>renderExamPlan(selected);
    form.onsubmit=e=>{
      e.preventDefault();
      const next={name:fields.exam.value.trim(),date:fields.date.value,time:fields.time.value,
        minutes:Number(fields.minutes.value),start:dayKey(),
        topics:fields.topics.value.split("\n").map(t=>t.trim()).filter(Boolean)};
      if(next.topics.some(t=>t==="★")){form.querySelector('[role="alert"]').textContent="Enter a name for each priority topic.";return;}
      try{examWeek(next)}catch(error){form.querySelector('[role="alert"]').textContent=error.message;return;}
      if(plan&&plan.date===next.date&&JSON.stringify(plan.topics)===JSON.stringify(next.topics)){
        next.start=plan.start;
        if(plan.done)next.done=plan.done;
      }else if(plan?.done?.length&&!confirm("Restart this timetable and clear its completed sessions?"))return;
      storePlan(next,index);
    };
    fields.exam.focus();
  }
  if(!plan){
    root.innerHTML='<article class="empty-exams"><h3>Plan your first exam</h3><p class="muted">Choose a date and topics to build a daily timetable.</p></article>';
    button("Create timetable",()=>edit(null,0),"primary",root.firstElementChild);

    return;
  }
  const count=week.left<0?"Exam passed":week.left===0?"Exam today":week.left===1?"1 day left":week.left+" days left";
  const label=key=>new Date(key+"T12:00:00").toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short"});
  root.innerHTML=`<div class="prep-header"><div><h3>${esc(plan.name)} · ${count}</h3>
    <span class="muted">${esc(label(plan.date))}, ${plan.date.slice(0,4)} · Saved on this device</span></div><div id="prep-controls"></div></div>
    ${week.days.length?`<details open><summary>Daily timetable · next ${week.days.length} ${week.days.length===1?"day":"days"}</summary>
    ${week.days.map(day=>`<div class="prep-row"><strong>${day.key===today?"Today":esc(label(day.key))}</strong><time>${day.slot}</time><span>${day.review?"Review · ":""}${esc(sessionBreakdown(day,plan.minutes).join("  /  "))}</span></div>`).join("")}</details>`:""}`;
  const sessions=plans.map((p,i)=>({p,i,day:examWeek(p,today).days.find(d=>d.key===today)}))
    .filter(x=>x.day).sort((a,b)=>a.p.time.localeCompare(b.p.time));
  const agenda=document.createElement("div");
  agenda.className="prep-agenda";
  root.prepend(agenda);
  if(sessions.length){
    const completed=sessions.filter(({p})=>p.done?.includes(today)).length;
    agenda.innerHTML=`<strong>Today · ${completed} of ${sessions.length} complete</strong>`;
    for(const {p,i,day} of sessions){
      const row=document.createElement("label");
      const check=document.createElement("input");
      check.type="checkbox";
      check.checked=p.done?.includes(today)??false;
      check.setAttribute("aria-label","Complete "+p.name+" today");
      check.onchange=()=>{
        const done=new Set(p.done);
        if(check.checked)done.add(today);else done.delete(today);
        check.checked=!check.checked;
        if(dayKey()!==today)return renderExamPlan(selected);
        storePlan({...p,done:[...done].sort()},i,selected);
      };
      const detail=document.createElement("span");
      detail.textContent=p.time+" · "+p.name+" — "+day.items.join(", ");
      row.append(check,detail);
      agenda.append(row);
    }
  }
  const picker=document.createElement("div");
  picker.className="prep-picker";
  if(plans.length>1){
    const select=document.createElement("select");
    select.setAttribute("aria-label","Exam timetable");
    plans.forEach((p,i)=>select.add(new Option(p.name+" · "+label(p.date),String(i))));
    select.value=String(selected);
    select.onchange=()=>renderExamPlan(Number(select.value));
    picker.append(select);
  }
  if(plans.length<20)button("＋ Add another exam",()=>edit(null,plans.length),"",picker);
  button("Export calendar",()=>{
    const dialog=document.createElement("dialog");
    dialog.className="edit-library-dialog calendar-export";
    dialog.innerHTML=`<form><h2>Export calendar</h2>
      <label>Starting today <select aria-label="Export period">
        <option value="1">Today only</option><option value="7" selected>7 days</option>
        <option value="14">14 days</option><option value="30">30 days</option>
      </select></label>
      <fieldset><legend>Exams</legend></fieldset>
      <output aria-live="polite"></output>
      <small>Unchecked sessions in local time. Import once to avoid duplicates. Later changes won’t sync.</small>
      <div class="dialog-actions"><button type="button">Cancel</button><button class="primary" type="submit">Download .ics</button></div></form>`;
    const form=dialog.querySelector("form"), submit=form.querySelector("[type=submit]");
    const checks=plans.map(p=>{
      const label=document.createElement("label"),check=document.createElement("input");
      check.type="checkbox";
      check.checked=p.date>today;
      check.disabled=p.date<=today;
      label.append(check,p.name+" · "+p.date);
      form.querySelector("fieldset").append(label);
      return check;
    });
    let data;
    function preview(){
      const indices=checks.flatMap((c,i)=>c.checked?[i]:[]);
      data=studyCalendar(plans,new Date(),Number(form.querySelector("select").value),indices);
      const count=data?.match(/^BEGIN:VEVENT\r?$/gm)?.length??0;
      form.querySelector("output").textContent=count?count+(count===1?" session":" sessions"):"No sessions selected for this period.";
      submit.disabled=!count;
    }
    form.onchange=preview;
    form.querySelector("[type=button]").onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    preview();
    dialog.showModal();
    form.onsubmit=event=>{
    event.preventDefault();
    dialog.close();
    if(localStorage.getItem(key)!==raw||dayKey()!==today){
      renderExamPlan();
      status.textContent="Timetable refreshed. Check the new schedule before exporting.";
      return;
    }
    if(!data)return;
    const url=URL.createObjectURL(new Blob([data],{type:"text/calendar;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=url;
    link.download="kai-vision-"+today+".ics";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
    status.textContent="Import the file in Google Calendar using your local time zone. Later changes won’t sync.";
    };
  },"",picker);
  agenda.append(picker);
  const clashes=examClashes(plans,selected,today);
  if(clashes.length){
    const warning=document.createElement("p");
    warning.setAttribute("role","status");
    warning.textContent="Time clash with "+clashes.map(p=>p.name+" ("+p.time+")").join(", ")+". Use Edit plan to change the start time.";
    agenda.append(warning);
    const slot=freeExamTime(plans,selected,today);
    if(slot)button("Move daily session to "+slot,()=>{
      if(dayKey()!==today)return renderExamPlan(selected);
      storePlan({...plan,time:slot});
    },"",agenda);
    else warning.textContent+=" No free daily slot fits this duration.";
  }
  if(week.missed){
    const note=document.createElement("p");
    note.className="muted";
    note.textContent=week.missed+(week.missed===1?" unchecked day":" unchecked days")+" · Remaining topics redistributed through the day before the exam.";
    agenda.append(note);
  }
  root.querySelector(".prep-header .muted").append(" · "+(plan.done?.length||0)+" sessions completed");
  button("Edit plan",()=>edit(plan,selected),"",$("#prep-controls"));
  button("Remove",()=>{if(confirm("Remove this exam timetable? Your notes and quiz history will stay."))storePlan(null)},"",$("#prep-controls"));
}
function renderPlanner() {
  const plan = studyPlan(docs);
  const performance = performanceDashboard(docs,plan);
  const stats = [
    [plan.due, "Cards due now"],
    [plan.accuracy === null ? "—" : plan.accuracy + "%", "Quiz accuracy"],
    [plan.attempts, "Quizzes completed"],
    [plan.scheduled + "/" + plan.cards, "Cards scheduled"],
  ];
  const max = Math.max(1, ...plan.days.map(x => x.count));
  const rec=plan.recommendation;
  const recDoc=docs[rec.id];
  const recallLabel=plan.ratedCards ? Math.round((plan.lastRatings.Good+plan.lastRatings.Easy)/plan.ratedCards*100)+"%" : "—";
  const recTitle=rec.mode==="returning"?"Revisit due material":rec.mode==="new"?"Learn new flashcards":rec.mode==="wait"?"All reviews are scheduled":"Add notes to begin";
  const recDetail=rec.mode==="returning"||rec.mode==="new" ?
    esc(recDoc.name)+" · "+rec.count+" "+(rec.count===1?"card":"cards") :
    rec.mode==="wait" ? esc(recDoc.name)+" · Next review "+esc(new Date(rec.next).toLocaleString()) :
    "Import lecture notes or create a text document to build a deck.";
  main.innerHTML = `
    <div class="planner-head"><h2>Planner</h2>
      <span class="planner-date">${esc(new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}))}</span>
    </div>
    <div class="plan-switch" role="group" aria-label="Planner views">
      <button aria-controls="revision-view" aria-pressed="true">Revision</button>
      <button aria-controls="exam-plan" aria-pressed="false">Exams</button>
      <button aria-controls="progress-view" aria-pressed="false">Progress</button>
    </div>
    <section id="revision-view">
    <article class="revision-next" aria-label="Recommended session"><div><small>RECOMMENDED SESSION</small><h3>${recTitle}</h3><p>${recDetail}</p><p class="muted">${rec.mode==="returning"?"Scheduled reviews take priority; weak returning cards come first.":rec.mode==="new"?"No previously reviewed cards are due.":rec.mode==="wait"?"Return when the next card is due.":"No flashcards are available yet."}</p></div><div id="recommended-action"></div></article>
    <div class="planner-grid">
      <article class="schedule"><h3>Next 7 days</h3>
        <p class="muted">Due and scheduled cards · ${plan.later} after this week</p>
        <div class="revision-chart" role="group" aria-label="Cards scheduled by day">
        ${plan.days.map((day,i) => `<div class="revision-day ${i===0?"today":""}">
          <strong>${day.count}</strong><div class="revision-track"><div class="revision-bar" style="height:${Math.round(day.count/max*100)}%"></div></div>
          <span>${i===0?"Today":esc(day.date.toLocaleDateString(undefined,{weekday:"short",day:"numeric"}))}</span></div>`).join("")}
        </div>
      </article>
      <article><h3>Focus areas</h3>
        <p class="muted">Due cards first, then missed answers and recent recall difficulty. Reviewing early updates the schedule.</p>
        <div class="focus-list">${plan.targets.map(({id,card,misses,rating,due},i)=>`<div>
          <span><strong>${esc(quizCard(card).label)}</strong><br>${esc(docs[id].name)} · p. ${card.page}<br>
          ${[misses?(docs[id].topicProgress?.[card.term]?.skipped?"Skipped":"Needs practice"):"",rating?"Last rating · "+esc(rating):"",due?"Due now":"Scheduled"].filter(Boolean).join(" · ")}</span>
          <button class="ref" data-target-card="${i}">${due?"Review":"Review early"} →</button></div>`).join("") || "Missed terms and cards rated Again or Hard will appear here."}</div>
      </article>
    </div>
    <article class="planner-queue"><h3>Suggested review order</h3>
      <p class="muted">Documents are listed by due-card count. Open any deck for a custom session.</p>
      <div id="revision-documents"></div>
    </article></section>
    <section id="exam-plan" aria-label="Exam prep" hidden></section>
    <section id="progress-view" hidden>
      <div class="progress-head"><h3>Study progress</h3><button id="revision-report">Download report ↓</button></div>
    <section class="planner-stats" aria-label="Study performance">
      ${stats.map(([value,label]) => `<article><small>${label}</small><strong>${value}</strong></article>`).join("")}
    </section>
    <section class="performance-grid" aria-label="Practice dashboard">
      <article class="consistency-panel"><h3>Practice consistency</h3>
        <label for="activity-scope">Activity</label> <select id="activity-scope"><option value="practice">Quizzes &amp; exams</option><option value="flashcards">Flashcard reviews</option><option value="combined">All recorded study</option></select>
        <div id="consistency-details"></div>
      </article>
      <article class="subject-panel"><h3>Subject performance</h3><p class="muted">All saved quiz and exam attempts by subject. Due cards reflect your current library.</p>
        <div id="subject-performance">${performance.subjects.length?performance.subjects.map(subject=>`<div class="subject-entry"><div class="subject-title"><strong>${esc(subject.name)}</strong><span>${subject.documents} ${subject.documents===1?"document":"documents"}</span></div><div class="subject-numbers"><span><strong>${subject.accuracy===null?"—":subject.accuracy+"%"}</strong> accuracy</span><span><strong>${subject.attempts}</strong> attempts</span><span><strong>${subject.due}</strong> due</span></div>${subject.accuracy===null?`<p class="muted">No scored practice yet.</p>`:`<progress max="100" value="${subject.accuracy}" aria-label="Practice accuracy"></progress><p class="muted">${subject.correct}/${subject.total} correct · ${subject.activeDays} quiz/exam days in the last 30</p>`}</div>`).join(""):"Import notes to view subject performance."}</div>
      </article>
    </section>
    <article class="recall-analytics"><h3>Flashcard analytics</h3><p class="muted">Coverage and latest self-rated recall across your library.</p><div class="exam-metrics"><div><strong>${plan.reviewedCards}/${plan.cards}</strong><span>Cards reviewed</span></div><div><strong>${plan.returningDue}</strong><span>Previously reviewed · due</span></div><div><strong>${plan.newDue}</strong><span>New cards · due</span></div><div><strong>${recallLabel}</strong><span>Good or Easy · latest ratings</span></div></div><div class="recall-distribution">${ratings.map(r=>`<div><span>${r}</span><progress aria-label="Library latest ${r} ratings" max="${Math.max(1,plan.ratedCards)}" value="${plan.lastRatings[r]}"></progress><strong>${plan.lastRatings[r]}</strong></div>`).join("")}</div><p class="muted">${plan.ratedCards} cards with a latest rating · ${plan.recallRatings} total ratings · ${plan.recallLapses} Again ratings. Self-ratings are not measured exam accuracy.</p></article>
    </section>`;
  for(const control of main.querySelectorAll(".plan-switch button")){
    control.onclick=()=>{
      for(const item of main.querySelectorAll(".plan-switch button")){
        item.setAttribute("aria-pressed",String(item===control));
        document.getElementById(item.getAttribute("aria-controls")).hidden=item!==control;
      }
    };
  }

  function renderConsistency(scope) {
    const flash=scope==="flashcards", both=scope==="combined";
    const summary=flash?performance.flashcards:both?performance.combined:performance;
    const metrics=[[summary.activeDays+"/30","Active days"],[summary.streak,"Current streak"],[summary.longest,"Longest streak"]];
    if(!flash) metrics.push([performance.answered,"Questions answered"]);
    if(flash||both) metrics.push([performance.flashcards.reviews,"Flashcard ratings"]);
    const active=day=>flash?day.reviews>0:both?day.answered>0||day.reviews>0:day.answered>0;
    $("#consistency-details").innerHTML=`
      <p class="muted">Last 30 days · ${flash?"recorded flashcard ratings":both?"answered questions and recorded flashcard ratings":"completed quizzes and exams with at least one answer"}.</p>
      <div class="consistency-metrics">${metrics.map(([value,label])=>`<div><strong>${value}</strong><span>${label}</span></div>`).join("")}</div>
      <div class="consistency-calendar" role="list" aria-label="Daily study activity">${performance.days.map((day,i)=>`<div role="listitem" class="consistency-day ${active(day)?"practiced":""} ${i===29?"current":""}" aria-label="${esc(day.date.toLocaleDateString(undefined,{month:"short",day:"numeric"}))}: ${day.answered} answered, ${day.reviews} flashcard ratings"><small>${esc(day.date.toLocaleDateString(undefined,{month:"short",day:"numeric"}))}</small><strong>${both?day.answered+"Q · "+day.reviews+"R":flash?day.reviews:day.answered}</strong></div>`).join("")}</div>
      ${flash?`<p class="muted">${ratings.map((r,i)=>r+" "+performance.flashcards.reviewRatings[i]).join(" · ")}</p>`:""}
      <p class="muted">${both?"Q = questions · R = flashcard ratings. ":""}Streaks are limited to this window. ${flash||both?"Flashcard history begins with the activity logging update; earlier ratings cannot be reconstructed.":"Flashcard reviews are available in the other activity views."}</p>`;
  }
  $("#activity-scope").onchange=e=>renderConsistency(e.currentTarget.value);
  renderConsistency("practice");
  for (const btn of main.querySelectorAll("[data-target-card]")) {
    btn.onclick=()=>{
      const {id,card}=plan.targets[Number(btn.dataset.targetCard)];
      openDoc(docs[id],"Flashcards");
      renderFlashSession({queue:[card],position:0,counts:{Again:0,Hard:0,Good:0,Easy:0}});
    };
  }
  renderExamPlan();
  $("#revision-report").onclick=downloadRevisionReport;
  if (rec.mode==="returning" || rec.mode==="new") button("Start recommended review →",()=>{
    openDoc(recDoc,"Flashcards");
    const q=reviewQueue(cards,d,rec.mode,rec.count);
    if(q.length)renderFlashSession({queue:q,position:0,counts:{Again:0,Hard:0,Good:0,Easy:0}});
  },"primary",$("#recommended-action"));
  else if (rec.mode==="empty") button("Open library →",()=>show("Library"),"",$("#recommended-action"));
  const target = $("#revision-documents");
  for (const item of plan.documents) {
    const row = document.createElement("div");
    row.className = "revision-row";
    row.innerHTML = `<div class="revision-title"><small>${esc(item.subject)}</small><strong>${esc(item.name)}</strong></div>
      <div class="revision-metric"><strong>${item.ready}</strong><span> due / ${item.total} cards</span></div>
      <div class="revision-metric"><strong>${item.accuracy===null?"—":item.accuracy+"%"}</strong><span> accuracy</span></div>`;
    button(item.ready ? "Review now →" : item.weak ? "Review weak terms" : item.total ? "Practice quiz" : "Open notes",
      () => openDoc(docs[item.id], item.ready || item.weak ? "Flashcards" : item.total ? "Quiz" : "Home"),
      item.ready ? "primary" : "", row);
    target.append(row);
  }
}

if (location.hash === '#planner') show('Planner');

const libraryState = {query:"", subject:"", sort:"recent"};
function renderLibrary() {
  const view = libraryView(docs, libraryState);
  if (libraryState.subject && !view.subjects.some(s => s.toLocaleLowerCase() === libraryState.subject.toLocaleLowerCase())) libraryState.subject = "";
  main.innerHTML = `<section class="library-heading">
    <div><h2>Your library</h2><p class="muted">${docs.length} ${docs.length===1?"document":"documents"} · ${view.subjects.length} ${view.subjects.length===1?"subject":"subjects"} · ${view.pages} ${view.pages===1?"page":"pages"}</p></div>
    <button class="primary" id="library-import">＋ Import notes</button>
  </section>
  <section class="library-toolbar" aria-label="Filter documents">
    <label class="search-field"><span>Search library</span><input id="library-query" type="search" placeholder="Search titles or subjects"></label>
    <label><span>Subject</span><select id="library-subject"><option value="">All subjects</option></select></label>
    <label><span>Sort by</span><select id="library-sort"><option value="recent">Recently imported</option><option value="subject">Group by subject</option><option value="title">Title A–Z</option><option value="pages">Most pages</option></select></label>
  </section>
  <div class="library-results-head"><span class="muted" id="library-count" role="status"></span><button id="library-reset" class="ref">Clear filters</button></div>
  <section id="library-results" aria-label="Documents"></section>`;
  const query = $("#library-query"), subject = $("#library-subject"), sort = $("#library-sort");
  for (const value of view.subjects) subject.add(new Option(value, value));
  query.value = libraryState.query;
  subject.value = libraryState.subject;
  sort.value = libraryState.sort;
  function renderResults() {
    const list = libraryView(docs, libraryState).items;
    $("#library-count").textContent = list.length + " of " + docs.length + " documents";
    $("#library-reset").hidden = !libraryState.query && !libraryState.subject && libraryState.sort === "recent";
    const target = $("#library-results");
    target.replaceChildren();
    if (!list.length) {
      const empty = document.createElement("article");
      empty.className = "library-empty";
      empty.innerHTML = "<h3>No matching notes</h3><p class=muted>Try another title or clear your filters.</p>";
      button("Clear filters", reset, "primary", empty);
      target.append(empty);
      return;
    }
    const grouped=libraryState.sort==="subject";
    const key=doc=>(doc.subject||"Unfiled").normalize("NFKC").trim().toLocaleLowerCase();
    if(grouped)list.sort((a,b)=>key(a.doc).localeCompare(key(b.doc))||a.doc.name.localeCompare(b.doc.name));
    let group;
    for (const {doc} of list) {
      if(grouped&&group!==key(doc)){
        group=key(doc);
        const heading=document.createElement("h2");
        heading.className="subject-heading";
        heading.textContent=doc.subject||"Unfiled";
        target.append(heading);
      }
      const resume=lastPage(doc);
      const card = document.createElement("article");
      card.className = "library-card";
      const tries = (doc.history ?? []).length;
      card.innerHTML = `<div class="library-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6"/></svg></div>
      <div class="library-info">${grouped?"":"<small>"+esc(doc.subject)+"</small>"}<h3>${esc(doc.name)}</h3><p class="muted">${doc.pages.length} ${doc.pages.length===1?"page":"pages"} · ${tries} ${tries===1?"quiz":"quizzes"} completed${resume>1?" · Resume p. "+resume:""}</p></div>
      <div class="library-card-actions"></div>`;
      const actions = card.querySelector(".library-card-actions");
      button("Open notes →", () => {openDoc(doc,"Notebook");reader(resume)}, "primary", actions);
      button("Edit details", () => editLibraryDoc(doc), "", actions);
      button("Remove", () => {
        if (!confirm("Remove this document and its progress?")) return;
        docs = docs.filter(x => x !== doc);
        if (!docs.length) docs=[structuredClone(seed)];
        if (d === doc) openDoc(docs[0], "Library");
        else renderLibrary();
        save();
      }, "library-remove", actions);
      target.append(card);
    }
  }
  function reset() {
    Object.assign(libraryState,{query:"",subject:"",sort:"recent"});
    query.value = ""; subject.value = ""; sort.value = "recent";
    renderResults();
    query.focus();
  }
  query.addEventListener("input",()=>{libraryState.query=query.value;renderResults()});
  subject.addEventListener("change",()=>{libraryState.subject=subject.value;renderResults()});
  sort.addEventListener("change",()=>{libraryState.sort=sort.value;renderResults()});
  $("#library-reset").onclick=reset;
  $("#library-import").onclick=()=>$("#file").click();
  renderResults();
}
function editLibraryDoc(doc) {
  const dialog = document.createElement("dialog");
  dialog.className = "edit-library-dialog";
  dialog.setAttribute("aria-labelledby", "edit-note-heading");
  dialog.innerHTML = `<form><h2 id="edit-note-heading">Edit note details</h2>
    <label>Title<input required maxlength="250" name="title"></label>
    <label>Subject<input required maxlength="120" name="subject"></label>
    <div class="dialog-actions"><button type="button" id="edit-cancel">Cancel</button><button class="primary" type="submit">Save details</button></div></form>`;
  main.append(dialog);
  const form = dialog.querySelector("form");
  form.elements.title.value=doc.name;
  form.elements.subject.value=doc.subject;
  dialog.querySelector("#edit-cancel").onclick=()=>dialog.close();
  form.onsubmit = e => {
    e.preventDefault();
    const title=form.elements.title.value.trim(), subject=form.elements.subject.value.trim();
    if (!title || !subject) return;
    const resume=lastPage(doc);
    doc.name=title; doc.subject=subject;
    if(resume>1)rememberReading(doc,resume);
    dialog.close();
    save();
    renderLibrary();
  };
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  dialog.showModal();
}

if (location.hash === '#library') show('Library');

function renderExam() {
  const goal = dailyGoal(localStorage.kaiVisionDailyGoal);
  const activity = studyActivity(docs);
  main.innerHTML = `<section class="exam-heading"><div><small>FOCUSED STUDY</small><h2>Exam & progress</h2><p class="muted">Test your knowledge without hints. Review the source after submission.</p></div></section>
    <div class="exam-grid"><article>
      <small>TIMED EXAM</small><h2>${esc(d.name)}</h2>
      <p class="muted">Questions are generated from your current document. Choose a question limit and duration.</p>
      <div class="exam-fields"><label>Question limit<select id="exam-count"><option>5</option><option selected>10</option><option>20</option></select></label>
      <label>Time limit<select id="exam-minutes"><option value="2">2 minutes</option><option value="5" selected>5 minutes</option><option value="10">10 minutes</option><option value="20">20 minutes</option></select></label></div>
      <div id="exam-start"></div><p class="muted" id="exam-availability"></p>
    </article><article><small>DAILY GOAL</small><h2 class="exam-goal-value">${activity.today} / ${goal}</h2><p class="muted">Questions answered in completed attempts today, across your library.</p>
      <progress aria-label="Daily question goal" max="${goal}" value="${Math.min(goal,activity.today)}"></progress>
      <p class="muted">${activity.today >= goal ? "Daily goal reached." : (goal-activity.today)+" questions to go."}</p>
      <div class="exam-goal-form"><label for="exam-goal">Daily target</label><input id="exam-goal" type="number" min="1" max="200" step="1" value="${goal}"><button id="exam-goal-save">Save goal</button></div>
      <small>Target saved on this device.</small>
    </article></div>
    <article><small>LAST 7 DAYS</small><h2>Study activity</h2>
      <div class="exam-metrics"><div><strong>${activity.answered}</strong><span>Answered</span></div><div><strong>${activity.accuracy===null?"—":activity.accuracy+"%"}</strong><span>Accuracy</span></div><div><strong>${activity.exams}</strong><span>Exams</span></div></div>
      <div class="revision-chart" id="exam-chart" aria-label="Questions answered by day"></div>
    </article>`;
  const max = Math.max(1, ...activity.days.map(x=>x.answered));
  for (const day of activity.days) {
    const cell = document.createElement("div");
    cell.className = "revision-day" + (day === activity.days[6] ? " today" : "");
    cell.innerHTML = `<strong>${day.answered}</strong><div class="revision-track"><div class="revision-bar" style="height:${100*day.answered/max}%"></div></div><span>${esc(day.label)}</span>`;
    $("#exam-chart").append(cell);
  }
  const available = quizQuestions(cards,d.misses,"mixed",20).length;
  $("#exam-availability").textContent = available ? "Up to "+available+" questions available from these notes." : "Import notes containing at least two distinct terms to begin.";
  const start = button("Start timed exam →", () => {
    const questions = quizQuestions(cards,d.misses,"mixed",Number($("#exam-count").value));
    if (!questions.length) return;
    const duration = Number($("#exam-minutes").value)*60;
    examSession = {doc:d,questions,answers:Array(questions.length).fill(null),position:0,deadline:Date.now()+duration*1000,duration};
    renderExamQuestion();
    examTimer = setInterval(tickExam,250);
    tickExam();
  },"primary",$("#exam-start"));
  start.disabled = !available;
  $("#exam-goal-save").onclick = () => {
    const input = $("#exam-goal");
    if (!input.reportValidity() || !input.value) return;
    try { localStorage.kaiVisionDailyGoal = String(dailyGoal(input.value)); }
    catch { status.textContent = "Could not save your goal."; return; }
    renderExam();
    status.textContent = "Daily goal saved.";
  };
}
function tickExam() {
  const s = examSession;
  if (!s) return;
  const left = remainingSeconds(s.deadline);
  if (!left) { finishExam(true); return; }
  const el = $("#exam-timer");
  if (el) el.textContent = Math.floor(left/60)+":"+String(left%60).padStart(2,"0");
}
function renderExamQuestion() {
  const s = examSession, q = s.questions[s.position];
  main.innerHTML = `<article><div class="exam-timer-row"><small>EXAM • ${s.position+1} / ${s.questions.length}</small><strong id="exam-timer" aria-label="Time remaining"></strong></div>
    <progress aria-label="Questions answered" max="${s.questions.length}" value="${s.answers.filter(Boolean).length}"></progress>
    <h2>${esc(q.prompt)}</h2><div id="exam-options"></div><p class="muted" id="exam-answered"></p>
    <div class="exam-navigation" id="exam-navigation"></div><div class="exam-number-grid" id="exam-numbers" aria-label="Jump to question"></div></article>`;
  for (const option of q.options) {
    const el = button(option, () => {
      if (remainingSeconds(s.deadline) === 0) return finishExam(true);
      s.answers[s.position] = option;
      for (const b of $("#exam-options").children) b.setAttribute("aria-pressed",String(b===el));
      updateExamNavigation();
    },"option",$("#exam-options"));
    el.setAttribute("aria-pressed",String(s.answers[s.position]===option));
  }
  const nav = $("#exam-navigation");
  button("← Previous",()=>{s.position--;renderExamQuestion()},"",nav).disabled=s.position===0;
  button("Next →",()=>{s.position++;renderExamQuestion()},"",nav).disabled=s.position===s.questions.length-1;
  button("Submit exam",()=>{
    if (s.answers.some(a=>a===null) && !confirm("Submit with unanswered questions? They will count as incorrect.")) return;
    finishExam(remainingSeconds(s.deadline)===0);
  },"primary",nav);
  updateExamNavigation();
  tickExam();
}
function updateExamNavigation() {
  const s = examSession;
  $("#exam-answered").textContent = s.answers.filter(Boolean).length+" of "+s.questions.length+" answered";
  const numbers = $("#exam-numbers");
  numbers.replaceChildren();
  for (let i=0;i<s.questions.length;i++) {
    const b=button(String(i+1),()=>{s.position=i;renderExamQuestion()},s.answers[i]!==null?"exam-answered":"",numbers);
    b.setAttribute("aria-label","Question "+(i+1)+(s.answers[i]!==null?", answered":", unanswered"));
    if(i===s.position)b.setAttribute("aria-current","step");
  }
}
function finishExam(timedOut) {
  const s = examSession;
  if (!s) return;
  clearInterval(examTimer);
  examSession = null;
  const result=examScore(s.questions,s.answers);
  const now=Date.now();
  s.doc.history.push({...result, mode:"exam", timestamp:now, date:new Date(now).toLocaleDateString(), elapsedSeconds:s.duration-remainingSeconds(s.deadline,now)});
  for (const [i,q] of s.questions.entries()) recordTopic(s.doc,q.term,s.answers[i],q.answer);
  save();
  main.innerHTML=`<article><small>${timedOut?"TIME EXPIRED":"EXAM COMPLETE"}</small><h2>Score • ${result.score} / ${result.total}</h2>
    <p>${Math.round(100*result.score/result.total)}% accuracy · ${result.answered} answered · ${result.total-result.answered} unanswered</p>
    <div id="exam-result-actions"></div></article><h2>Review answers</h2><section id="exam-review"></section>`;
  button("Back to exam & progress",renderExam,"primary",$("#exam-result-actions"));
  for (const [i,q] of s.questions.entries()) {
    const el=document.createElement("article");
    el.innerHTML=`<small>QUESTION ${i+1} · ${s.answers[i]===q.answer?"CORRECT":s.answers[i]===null?"UNANSWERED":"INCORRECT"}</small><h3>${esc(q.prompt)}</h3><p>Your answer: ${esc(s.answers[i] ?? "Not answered")}</p><p>Correct answer: <strong>${esc(q.answer)}</strong></p><p class="muted">${esc(q.text)} · p. ${q.page}</p>`;
    $("#exam-review").append(el);
  }
}
if (location.hash === '#exam') show('Exam');

function renderFlashcards() {
  const stats=reviewStats(cards,d);
  const noun=n=>n===1?"card":"cards";
  if(!stats.total){
    main.innerHTML='<article><h2>No flashcards yet</h2><p>Use notes with clear terms and definitions.</p></article>';
    button("Choose notes",()=>show("Library"),"primary",$("main article"));
    return;
  }
  const title=stats.due?`${stats.due} ${noun(stats.due)} ready`:"You're caught up";
  const hint=stats.due?`${stats.returningDue} returning · ${stats.newDue} new`:
    "Next review · "+new Date(stats.nextReview).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  main.innerHTML=`<div class="flash-home">
    <div class="practice-head"><h2>${esc(d.name)}</h2><button class="ref" id="browse-deck">Browse all cards</button></div>
    <article class="flash-start"><h2>${title}</h2><p class="muted">${esc(hint)}</p>
      <div id="flash-modes"></div><p class="muted" id="flash-hint"></p>
    </article>
    <div class="flash-progress"><div><strong>${stats.reviewed} of ${stats.total} reviewed</strong>
    <span>${stats.scheduled} scheduled</span></div>
    <progress aria-label="Cards reviewed" max="${stats.total}" value="${stats.reviewed}"></progress>
    <p class="muted">${stats.ratings} ${stats.ratings===1?"rating":"ratings"} saved · ${stats.again} recall ${stats.again===1?"lapse":"lapses"} since this upgrade.</p>
    <details><summary>Latest ratings</summary><div class="flash-breakdown">${ratings.map(r=>`<div><span>${r}</span><strong>${stats.lastRatings[r]}</strong><progress aria-label="${r} latest ratings" max="${stats.total}" value="${stats.lastRatings[r]}"></progress></div>`).join("")}</div></details></div></div>`;
  $("#browse-deck").onclick=()=>renderFlashSession({queue:cards,position:0,browse:true});
  const modes=$("#flash-modes");
  const max=Math.max(stats.due,stats.weak);
  if(!max)return;
  const count=document.createElement("select");
  count.id="flash-count";
  count.setAttribute("aria-label","Session length");
  for(const n of new Set([5,10,20].map(n=>Math.min(n,max))))count.add(new Option(n+" "+noun(n),n));
  count.value=Math.min(10,max);
  modes.append(count);
  function start(mode){
    const queue=reviewQueue(cards,d,mode,Number(count.value));
    if(queue.length)renderFlashSession({queue,position:0,counts:{Again:0,Hard:0,Good:0,Easy:0}});
  }
  if(stats.due)button("Start review →",()=>start("due"),"primary",modes);
  if(stats.weak)button("Review weak terms",()=>start("weak"),stats.due?"":"primary",modes);
  count.onchange=()=>{
    const n=Math.min(stats.weak,Number(count.value));
    $("#flash-hint").textContent=stats.weak?`Weak review includes ${n} ${noun(n)}. Rating early updates the schedule.`:"Ratings set your next review date. Browse all cards to practise without ratings.";
  };
  count.onchange();
}
function intervalLabel(state) {
  return state.days===0?"10 min":state.days===1?"1 day":state.days+" days";
}
function renderFlashSession(session) {
  const card=session.queue[session.position];
  if (!card) {
    main.innerHTML=`<article class="flash-complete"><small>REVIEW COMPLETE</small><h2>${session.queue.length} ${session.queue.length===1?"card":"cards"} reviewed</h2><p class="muted">${session.unsaved?"Review changes are temporary. Check storage before leaving.":"Your next review times have been saved."}</p><div class="flash-summary">${ratings.map(r=>`<div><strong>${session.counts[r]}</strong><span>${r}</span></div>`).join("")}</div><div id="flash-done"></div></article>`;
    button("Back to flashcards",renderFlashcards,"primary",$("#flash-done"));
    button("Revision planner",()=>show("Planner"),"",$("#flash-done"));
    return;
  }
  const face=quizCard(card);
  main.innerHTML=`<article class="flash-study"><div class="flash-study-top"><small>FLASHCARD • ${session.position+1} / ${session.queue.length}</small><button class="ref" id="flash-exit">End session</button></div><progress aria-label="Session progress" max="${session.queue.length}" value="${session.position}"></progress>
    <div class="flash-question"><small>RECALL THE MISSING TERM</small><h2>${esc(face.question)}</h2></div><div id="flash-answer"></div><div id="flash-controls"></div></article>`;
  $("#flash-exit").onclick=renderFlashcards;
  if(session.browse){
    $("#flash-exit").textContent="Back to flashcards";
    $(".flash-question small").textContent="BROWSE · NO RATINGS";
    const nav=document.createElement("div");
    nav.className="flash-nav";
    $(".flash-study").append(nav);
    function move(delta){session.position+=delta;renderFlashSession(session)}
    button("Previous",()=>move(-1),"",nav).disabled=session.position===0;
    button("Next card",()=>move(1),"",nav).disabled=session.position===session.queue.length-1;
  }
  button("Reveal answer",()=>{
    $("#flash-answer").innerHTML=`<div class="flash-reveal"><small>ANSWER</small><h3>${esc(face.label)}</h3><p>${esc(card.text)} · p. ${card.page}</p></div><p class="muted">How well did you recall this term?</p>`;
    const controls=$("#flash-controls");
    controls.replaceChildren();
    if(session.browse){
      $("#flash-answer > p").remove();
      button("Hide answer",()=>renderFlashSession(session),"",controls);
      return;
    }
    controls.className="flash-ratings";
    for(const rating of ratings) {
      const preview=scheduleReview(d.due[card.question],rating);
      const btn=button(rating+" · "+intervalLabel(preview),()=>{
        const now=Date.now();
        d.due[card.question]=scheduleReview(d.due[card.question],rating,now);
        d.reviewDaily=recordReviewDay(d.reviewDaily,rating,now);
        session.counts[rating]++;
        session.unsaved=!save();
        session.position++;
        renderFlashSession(session);
      },rating==="Good"?"primary":"",controls);
      btn.setAttribute("aria-label",rating+" · "+intervalLabel(preview));
    }
  },"primary",$("#flash-controls"));
}
if(location.hash==='#flashcards')show('Flashcards');

if(location.hash==='#write' || new URLSearchParams(location.search).get('action')==='write'){
  show("Notebook");
  history.replaceState(null,"",location.pathname+"#notebook");
  createTextNotes();
} else if(location.hash==="#notebook") show("Notebook");

if(location.hash==="#study")show("Study space");
if (!location.hash) {
  const shortcuts = new Map([["notepad","Notepad"],["library","Library"],["quiz","Quiz"]]);
  const target = shortcuts.get(new URLSearchParams(location.search).get("tool"));
  if (target) show(target);
  else if (!location.search && libraryLoad.recovery === null) {
    const preferred = startScreen();
    if (preferred === "Resume writing") show("Notepad", "resume");
    else if (preferred !== "Home") show(preferred);
  }
}

function topicLabel(sourceCards,term){
  const card=sourceCards.find(c=>c.term===term);
  return card?quizCard(card).label:term;
}

function renderStudentDashboard(){
  const missing=[];
  function local(label,key,parse){
    try{
      const raw=localStorage.getItem(key);
      return raw===null?[]:parse(raw);
    }catch{missing.push(label);return []}
  }
  let lastPad,padSnapshot;
  const pages=local("Notepad","kaiVisionNotepad1",raw=>{
    padSnapshot=raw;
    const pad=JSON.parse(raw);
    const {list}=validatePad(pad);
    const active=list[pad.i];
    if(active&&(active.lines.length||active.text.trim()||active.title!=="Untitled"))lastPad=active;
    return list;
  });
  const sessions=local("Focus","kaiVisionFocusV1",raw=>readFocus(raw).sessions);
  const exams=local("Planner",EXAM_PLAN_KEY,raw=>examPlans(JSON.parse(raw)));
  const dashboard=studentDashboard(docs,pages,sessions,exams);
  const {days,subjects,upcoming,weak}=dashboard;
  const today=days.at(-1);
  const minutes=s=>Math.round(s/60);
  main.innerHTML=`<div class="student home">
    <div id="home-date"><span>${esc(today.date.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}))}</span></div>
    ${missing.length?`<p role="status">Unavailable on this device — ${missing.join(", ")}</p>`:""}
    <div class="home-grid">
    <div class="home-left">
    <div id="home-note"></div>
    <section id="home-revision"><div class="student-row"><h3>Today’s revision</h3>
    <select id="revision-budget" aria-label="Available revision time"><option value="15">15 min</option><option selected value="30">30 min</option><option value="60">60 min</option></select></div>
    <p id="revision-summary" aria-live="polite"></p><div id="revision-tasks"></div></section>
    <section id="recent-docs"><h3>Recently opened</h3></section>
    <section class="excerpts"><h2>Study summary</h2><div id="extracts"></div>
      <details class="source-sheet"><summary>Source page</summary><aside></aside></details>
      <details id="progress" class="home-fold"></details>
    </section></div>
    <div class="home-right">
    <section class="today-stats"><h3>Today</h3><div class="home-numbers">
    <span><b>${minutes(today.seconds)}</b>Focus min</span><span><b>${today.answered}</b>Questions</span><span><b>${today.reviews}</b>Reviews</span></div></section>
    <section id="student-exams"><h3>Upcoming exams</h3></section>
    <section id="student-weak"><h3>Weak topics</h3></section>
    <section><div class="student-row"><h3>Last 7 days</h3>
    <select aria-label="Weekly metric" id="weekly-metric"><option value="seconds">Focus minutes</option><option value="answered">Questions answered</option><option value="reviews">Flashcard reviews</option></select></div>
    <div id="weekly-bars"></div><p id="weekly-total" aria-live="polite"></p></section>
    <section ${subjects.some(s=>s.total)?"":"hidden"}><details class="home-fold" id="subject-progress"><summary>Subject progress</summary><p>Quiz and exam results, including skips.</p>
    ${subjects.filter(s=>s.total).map(s=>`<div class="student-row"><strong>${esc(s.name)}</strong>
      <span>${s.total?s.correct+" / "+s.total+" correct · "+s.skipped+" skipped":"No attempts yet"}</span></div>
      ${s.total?`<progress aria-label="${esc(s.name).replaceAll('"',"&quot;")} score" value="${s.correct}" max="${s.total}"></progress>`:""}`).join("")||"Take a quiz to see your results."}</details></section>
    </div></div></div>`;
  function practicePage(id,terms){
    // Another tab may have deleted, reordered or edited the original page.
    try{
      if(localStorage.getItem("kaiVisionNotepad1")!==padSnapshot)return show("Home");
    }catch{return show("Home")}
    show("Notepad",{id,terms,returnHome:()=>{
      show("Home");
      $("#revision-budget")?.focus();
    }});
  }
  renderDailyRevision(dashboard,practicePage);
  const metric=$("#weekly-metric");
  metric.onchange=()=>{
    const focus=metric.value==="seconds";
    const values=days.map(d=>d[metric.value]);
    const peak=Math.max(1,...values);
    const sum=values.reduce((a,b)=>a+b,0);
    $("#weekly-bars").innerHTML=days.map(({date},i)=>`<div title="${esc(date.toLocaleDateString())}">
      ${focus?minutes(values[i]):values[i]}<i style="height:${85*values[i]/peak}px"></i>
      ${i===6?"Today":esc(date.toLocaleDateString("en",{weekday:"short"}))}</div>`).join("");
    $("#weekly-total").textContent=focus?minutes(sum)+" min from completed focus sessions":
      sum+" "+metric.selectedOptions[0].textContent.toLowerCase();
  };
  metric.onchange();
  const plans=$("#student-exams"),topics=$("#student-weak");
  plans.hidden=!upcoming.length;
  for(const exam of upcoming){
    const date=exam.date===dayKey()?"Today":new Date(exam.date+"T12:00").toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
    button(date+" · "+exam.name,()=>{
      show("Planner");$('.plan-switch [aria-controls="exam-plan"]').click();renderExamPlan(exam.id);$("#exam-plan").scrollIntoView();
    },"student-link",plans);
  }
  foldAfter(plans,".student-link","exam");
  button("Open planner →",()=>show("Planner"),"",plans);
  topics.hidden=!weak.length;
  const decks=new Map([[d,cards]]);
  for(const w of weak.slice(0,5)){
    const doc=docs[w.id];
    if(!w.pad&&!decks.has(doc))decks.set(doc,deck(index(doc.pages)));
    const label=w.pad?w.term:topicLabel(decks.get(doc),w.term);
    const reason=w.skip?"Skipped":w.count===1?"Last try incorrect":w.count+" misses";
    button(label+" · "+w.source+" — "+reason,()=>{
      if(w.pad)return practicePage(w.id,[w.term]);
      openDoc(docs[w.id],"Quiz");
      const [question]=quizQuestions(cards,{[w.term]:1},"weak",1);
      if(question?.term===w.term)practice($(".practice-panel"),[question]);
      else {
        const card=cards.find(c=>c.term===w.term);
        if(card){show("Notebook");reader(card.page)}
      }
    },"student-link",topics);
  }
  return lastPad;
}

// Leave the first actions in normal tab order and group the rest natively.
function foldAfter(parent,selector,label){
  const extra=[...parent.querySelectorAll(selector)].slice(2);
  if(!extra.length)return;
  const more=document.createElement("details");
  more.className="home-fold";
  const summary=document.createElement("summary");
  summary.textContent=extra.length+" more "+label+(extra.length===1?"":"s");
  more.append(summary,...extra);
  parent.append(more);
}

function renderDailyRevision(data,practicePage){
  const select=$("#revision-budget"),list=$("#revision-tasks");
  const preference="kaiRevisionBudget1";
  try{
    const saved=JSON.parse(localStorage.getItem(preference));
    if(saved?.day===dayKey()&&[15,30,60].includes(saved.minutes))select.value=String(saved.minutes);
  }catch{}
  const pending=data.weak.filter(item=>item.pad).length;
  function refresh(){
    const tasks=dailyRevision(docs,data,Number(select.value));
    list.replaceChildren();
    $("#revision-summary").textContent=tasks.length?
      "About "+tasks.reduce((sum,t)=>sum+t.minutes,0)+" min planned":
      "Nothing due right now. Add a plan in Planner or import notes to get started.";
    if(data.recoveredToday||pending){
      const progress=document.createElement("span");
      progress.id="pad-revision-progress";
      progress.textContent="Notepad · "+data.recoveredToday+" resolved today · "+pending+" left to retry";
      $("#revision-summary").append(document.createElement("br"),progress);
    }
    for(const task of tasks){
      const row=document.createElement("div");
      row.className="revision-task";
      const kind=task.type==="exam"?(task.partial?"Exam prep · partial session":"Exam prep"):
        task.type==="pad"?"Notepad":task.type==="quiz"?task.queue.length+(task.queue.length===1?" question":" questions"):task.queue.length+(task.queue.length===1?" card":" cards");
      row.innerHTML=`<div><small>${task.minutes} min · ${kind}</small><strong>${esc(task.title)}</strong><span>${esc(task.detail)}</span></div>`;
      button(task.type==="exam"?"View plan":task.type==="pad"?"Practice now":task.type==="quiz"?"Retry quiz":"Start review",()=>{
        if(dayKey()!==dayKey(data.days.at(-1).date))return show("Home");
        if(task.type==="pad")return practicePage(task.id,task.terms);
        if(task.type==="exam"){
          show("Planner");$('.plan-switch [aria-controls="exam-plan"]').click();renderExamPlan(task.id);$("#exam-plan").scrollIntoView();return;
        }
        if(task.type==="quiz"){
          openDoc(docs[task.id],"Quiz");
          return practice($(".practice-panel"),task.queue);
        }
        openDoc(docs[task.id],"Flashcards");
        renderFlashSession({queue:task.queue,position:0,counts:{Again:0,Hard:0,Good:0,Easy:0}});
      },"",row);
      list.append(row);
    }
    foldAfter(list,".revision-task","task");
  }
  select.onchange=()=>{
    if(dayKey()!==dayKey(data.days.at(-1).date))return show("Home");
    try{localStorage.setItem(preference,JSON.stringify({day:dayKey(),minutes:Number(select.value)}))}catch{}
    refresh();
  };
  refresh();
}

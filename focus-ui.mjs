import {dayKey,monthCells,assignmentDraft,assignmentsFor,assignmentStats,startFocus,focusRemaining,pauseFocus,resumeFocus,settleFocus,readFocus} from "./focus.mjs";

const KEY="kaiVisionFocusV1";
let state;
try{state=readFocus(localStorage.getItem(KEY))}catch{state=readFocus(null)}
let selected=dayKey(), month=new Date();
let host=null, visible=()=>false;
const $=s=>host?.querySelector(s);
const esc=value=>String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
function save(){
  try{localStorage.setItem(KEY,JSON.stringify(state));return true}
  catch{if($("#focus-storage"))$("#focus-storage").textContent="Browser storage full — changes are temporary.";return false}
}
function renderPreservingDraft(){
  const draft=[$("#task-title")?.value,$("#task-subject")?.value,$("#task-date")?.value];
  render();
  ["#task-title","#task-subject","#task-date"].forEach((id,i)=>{if(draft[i]!==undefined)$(id).value=draft[i]});
}
function tick(){
  const next=settleFocus(state);
  if(next!==state){state=next;save();if(visible())renderPreservingDraft();return}
  if(visible()&&state.timer&&$("#focus-clock")){
    const left=focusRemaining(state.timer);
    $("#focus-clock").textContent=format(left);
    $("#focus-clock").setAttribute("aria-label",format(left)+" remaining");
    $("#focus-progress").value=Math.min(state.timer.seconds,Math.max(0,state.timer.seconds-left));
  }
}
setInterval(tick,500);
window.addEventListener("storage",e=>{if(e.key===KEY){state=readFocus(e.newValue);if(visible())renderPreservingDraft()}});
function format(seconds){return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}
export function focusDashboard(main,isVisible){host=main;visible=isVisible;const next=settleFocus(state);if(next!==state){state=next;save()}render()}
function render(){
  if(!host)return;
  const stats=assignmentStats(state.tasks);
  const minutes=Math.round(state.sessions.filter(s=>dayKey(new Date(s.at))===dayKey()).reduce((n,s)=>n+s.seconds,0)/60);
  const t=state.timer;
  const today=dayKey();
  host.innerHTML=`<section class="focus-heading"><div><h2>Study space</h2><p class="muted">Make time for study, breaks and upcoming assignments.</p></div><small>Saved on this device</small></section>
    <div class="study-grid"><article class="focus-panel"><small>FOCUS TIMER</small><h3>${t?t.kind==="focus"?"Focus session":"Break":"Set your session"}</h3>
      <div id="focus-clock" aria-label="Time remaining">${t?format(focusRemaining(t)):"25:00"}</div><progress id="focus-progress" aria-label="Timer progress" max="${t?.seconds||1500}" value="${t?t.seconds-focusRemaining(t):0}"></progress>
      <p class="muted" id="focus-message">${t?(t.paused!==null?"Paused":"Timer continues when you switch tabs inside KAI Vision."):(state.completed==="focus"?"Focus complete. Take a break if you need one.":state.completed==="break"?"Break complete. Continue when you're ready.":"Choose a comfortable study block.")}</p>
      <div class="focus-controls" id="focus-controls"></div><p class="muted">${minutes} minutes of completed focus sessions today.</p>
    </article><article class="assignment-summary"><small>ASSIGNMENTS</small><h3>At a glance</h3><div class="study-metrics">${[[stats.open,"Open"],[stats.today,"Due today"],[stats.overdue,"Overdue"],[stats.done,"Completed"]].map(([n,k])=>`<div><strong>${n}</strong><span>${k}</span></div>`).join("")}</div><p class="muted">Select a date to view or add assignments.</p></article></div>
    <div class="study-grid"><article><div class="calendar-heading"><h3 id="calendar-month"></h3><div><button id="calendar-prev" aria-label="Previous month">←</button><button id="calendar-next" aria-label="Next month">→</button></div></div><button class="ref" id="calendar-today">Today</button>
      <div class="study-calendar" id="study-calendar" aria-label="Study calendar"></div><small>Dots indicate assignments on that date.</small></article>
      <article><h3 id="assignment-date"></h3><div id="assignment-list"></div><form class="assignment-form" id="assignment-form"><label>Assignment<input id="task-title" required maxlength="160" placeholder="e.g. OS lab report"></label><label>Subject (optional)<input id="task-subject" maxlength="100" placeholder="e.g. Operating Systems"></label><label>Due date<input id="task-date" required type="date" min="1900-01-01" max="9999-12-31" value="${selected}"></label><button class="primary" type="submit">Add assignment</button></form></article></div>
    <article><h3>All open assignments</h3><div id="all-assignments"></div></article><p class="muted" id="focus-storage" role="status">Timer and assignments are browser-local and not included in library backups.</p>`;
  const controls=$("#focus-controls");
  function btn(label,fn,cls="",parent=controls){
    const el=document.createElement("button");el.type="button";el.textContent=label;el.className=cls;el.onclick=fn;parent.append(el);return el;
  }
  function change(next){state=next;render();save()}
  if(t){
    btn(t.paused!==null?"Resume":"Pause",()=>{const next=settleFocus(state);if(next!==state){change(next);return}change({...state,timer:t.paused!==null?resumeFocus(t):pauseFocus(t)})},"primary");
    btn("Reset timer",()=>change({...state,timer:null,completed:null}));
  }else{
    const label=document.createElement("label");label.textContent="Minutes ";const input=document.createElement("input");input.type="number";input.min=1;input.max=90;input.step=1;input.value="25";input.id="focus-minutes";label.append(input);controls.append(label);
    input.oninput=()=>{const n=Number(input.value);if(Number.isInteger(n)&&n>=1&&n<=90)$("#focus-clock").textContent=format(n*60)};
    btn("Start focus",()=>{if(!input.value||!input.reportValidity())return;change({...state,timer:startFocus(Number(input.value),"focus"),completed:null})},"primary");
    btn("5-minute break",()=>change({...state,timer:startFocus(5,"break"),completed:null}));
  }
  $("#calendar-month").textContent=month.toLocaleDateString(undefined,{month:"long",year:"numeric"});
  const calendar=$("#study-calendar");
  for(const day of ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]){const label=document.createElement("span");label.textContent=day;calendar.append(label)}
  for(const date of monthCells(month.getFullYear(),month.getMonth())){
    if(!date){calendar.append(document.createElement("span"));continue}
    const tasks=assignmentsFor(state.tasks,date);
    const el=btn(String(Number(date.slice(-2))),()=>{selected=date;render()},"calendar-day",calendar);
    el.setAttribute("aria-label",date+(tasks.length?", "+tasks.length+" assignments":""));
    el.setAttribute("aria-pressed",String(selected===date));
    if(date===today)el.setAttribute("aria-current","date");
    if(tasks.length)el.classList.add("has-tasks");
  }
  $("#calendar-prev").onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);render()};
  $("#calendar-next").onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);render()};
  $("#calendar-today").onclick=()=>{selected=dayKey();month=new Date();render()};
  $("#assignment-date").textContent=new Date(selected+"T12:00:00").toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"});
  function taskRow(task,parent,withDate){
    const row=document.createElement("div");row.className="assignment-row";
    const info=document.createElement("div");
    info.innerHTML=`<strong${task.done?' class="task-done"':''}>${esc(task.title)}</strong><small>${esc(task.subject||"No subject")}${withDate?" · "+esc(task.due):""}${!task.done&&task.due<today?" · Overdue":""}</small>`;
    row.append(info);
    const actions=document.createElement("div");actions.className="task-actions";row.append(actions);
    btn(task.done?"Reopen":"Complete",()=>change({...state,tasks:state.tasks.map(x=>x.id===task.id?{...x,done:!x.done}:x)}),"",actions);
    btn("Remove",()=>{if(confirm("Remove this assignment?"))change({...state,tasks:state.tasks.filter(x=>x.id!==task.id)})},"ref",actions);
    parent.append(row);
  }
  const dayTasks=assignmentsFor(state.tasks,selected);
  if(!dayTasks.length)$("#assignment-list").textContent="No assignments on this date.";
  for(const task of dayTasks)taskRow(task,$("#assignment-list"),false);
  const pending=state.tasks.filter(t=>!t.done).sort((a,b)=>a.due.localeCompare(b.due)||a.title.localeCompare(b.title));
  if(!pending.length)$("#all-assignments").textContent="No open assignments.";
  for(const task of pending)taskRow(task,$("#all-assignments"),true);
  $("#assignment-form").onsubmit=e=>{
    e.preventDefault();
    if(state.tasks.length>=500){$("#focus-storage").textContent="Assignment limit reached (500). Remove an old assignment first.";return}
    try{
      const task=assignmentDraft($("#task-title").value,$("#task-subject").value,$("#task-date").value,crypto.randomUUID());
      selected=task.due;month=new Date(selected+"T12:00:00");change({...state,tasks:[...state.tasks,task]});
    }catch(err){$("#focus-storage").textContent=err.message}
  };
}

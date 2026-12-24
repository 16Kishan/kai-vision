// Device-local study dashboard. Dates are civil dates in the browser's time zone.
const two=n=>String(n).padStart(2,"0");
export function dayKey(date=new Date()) {
  return date.getFullYear()+"-"+two(date.getMonth()+1)+"-"+two(date.getDate());
}
export function validDay(value) {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const [y,m,d]=value.split("-").map(Number);
  if(y<1900||y>9999)return false;
  const date=new Date(y,m-1,d);
  return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d;
}
export function monthCells(year,month) {
  const first=new Date(year,month,1), last=new Date(year,month+1,0);
  // Monday-first calendar, including only active month dates.
  const offset=(first.getDay()+6)%7;
  const cells=Array(offset).fill(null);
  for(let n=1;n<=last.getDate();n++)cells.push(dayKey(new Date(year,month,n)));
  while(cells.length%7)cells.push(null);
  return cells;
}
export function assignmentDraft(title,subject,due,id) {
  title=typeof title==="string"?title.trim():"";
  subject=typeof subject==="string"?subject.trim():"";
  if(!title||title.length>160||subject.length>100||!validDay(due)||typeof id!=="string"||!id)throw Error("Enter a title and valid due date.");
  return {id,title,subject,due,done:false};
}
export function assignmentsFor(tasks,date) {
  return tasks.filter(t=>t.due===date).sort((a,b)=>Number(a.done)-Number(b.done)||a.title.localeCompare(b.title));
}
export function assignmentStats(tasks,today=dayKey()) {
  return {open:tasks.filter(t=>!t.done).length,overdue:tasks.filter(t=>!t.done&&t.due<today).length,
    today:tasks.filter(t=>!t.done&&t.due===today).length,done:tasks.filter(t=>t.done).length};
}
export function startFocus(minutes,kind,now=Date.now()) {
  if(!Number.isInteger(minutes)||minutes<1||minutes>90||!["focus","break"].includes(kind))throw Error("Choose 1–90 minutes.");
  return {kind,seconds:minutes*60,deadline:now+minutes*60000,paused:null};
}
export function focusRemaining(timer,now=Date.now()) {
  return !timer?0:timer.paused!==null?timer.paused:Math.max(0,Math.ceil((timer.deadline-now)/1000));
}
export function pauseFocus(timer,now=Date.now()) {
  if(!timer||timer.paused!==null)return timer;
  return {...timer,paused:focusRemaining(timer,now),deadline:null};
}
export function resumeFocus(timer,now=Date.now()) {
  if(!timer||timer.paused===null)return timer;
  return {...timer,deadline:now+timer.paused*1000,paused:null};
}
export function settleFocus(state,now=Date.now()) {
  if(!state.timer||state.timer.paused!==null||focusRemaining(state.timer,now)>0)return state;
  const t=state.timer;
  // One completed session, attributed to its deadline rather than next load.
  return {...state,timer:null,completed:t.kind,
    sessions:t.kind==="focus"?[...state.sessions,{at:t.deadline,seconds:t.seconds}].slice(-1000):state.sessions};
}
export function readFocus(raw) {
  const empty={tasks:[],sessions:[],timer:null,completed:null};
  try {
    const data=JSON.parse(raw);
    if(!data||typeof data!=="object")return empty;
    const tasks=Array.isArray(data.tasks)?data.tasks.filter(t=>t&&typeof t.id==="string"&&typeof t.title==="string"&&t.title.trim()&&t.title.length<=160&&typeof t.subject==="string"&&t.subject.length<=100&&validDay(t.due)&&typeof t.done==="boolean").slice(0,500):[];
    const sessions=Array.isArray(data.sessions)?data.sessions.filter(s=>s&&Number.isSafeInteger(s.at)&&s.at>=0&&Number.isInteger(s.seconds)&&s.seconds>=60&&s.seconds<=5400).slice(-1000):[];
    const t=data.timer;
    const valid=t&&["focus","break"].includes(t.kind)&&Number.isInteger(t.seconds)&&t.seconds>=60&&t.seconds<=5400&&((t.paused===null&&Number.isSafeInteger(t.deadline)&&t.deadline>=0)||(t.deadline===null&&Number.isInteger(t.paused)&&t.paused>=0&&t.paused<=t.seconds));
    return {tasks,sessions,timer:valid?t:null,completed:["focus","break"].includes(data.completed)?data.completed:null};
  }catch{return empty;}
}

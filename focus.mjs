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

// Civil dates avoid daylight-saving shifts in the countdown.
const ordinal = key => Date.parse(key+"T00:00:00Z")/86400000;
const clock = minute => two(Math.floor(minute/60))+":"+two(minute%60);
export function examWeek(plan,today=dayKey(),horizon=7) {
  const {name,date,start,time,minutes,topics}=plan;
  if(!validDay(today)||!validDay(start)||!validDay(date)||date<start||
    typeof name!=="string"||!name.trim()||name.length>80||
    typeof time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||
    !Number.isInteger(minutes)||minutes<10||minutes>120||
    !Array.isArray(topics)||!topics.length||topics.length>60||
    topics.some(t=>typeof t!=="string"||!t.trim()||t.length>120))
    throw Error("Enter an exam name, valid dates, 10–120 minutes and 1–60 topics (120 characters each).");
  const priority=topics.filter(t=>t.startsWith("★ "));
  const regular=topics.filter(t=>!t.startsWith("★ "));
  const ordered=[...priority,...regular];
  const cycle=[...ordered,...priority];
  const from=Number(time.slice(0,2))*60+Number(time.slice(-2));
  if(from+minutes>=1440)throw Error("Choose an earlier start so the session finishes before midnight.");
  const left=ordinal(date)-ordinal(today);
  // Replay checked dates only. A missed day never consumes a topic.
  // Preview assumes each upcoming session will be completed.
  let cursor=0;
  function advance(key){
    const remaining=ordinal(date)-ordinal(key);
    const first=cursor;
    cursor+=Math.max(1,Math.floor((topics.length-cursor)/remaining));
    const items=first<ordered.length?ordered.slice(first,cursor):
      [cycle[(first-ordered.length)%cycle.length]];
    return {items,
      review:first>=topics.length};
  }
  const prior=(plan.done??[]).filter(d=>d<today).sort();
  for(const d of prior)advance(d);
  const missed=Math.max(0,ordinal(today)-ordinal(start)-prior.length);
  const days=[];
  for(let offset=0;offset<Math.min(left,horizon);offset++){
    const key=new Date((ordinal(today)+offset)*86400000).toISOString().slice(0,10);
    if(key<start)continue;
    days.push({key,...advance(key),slot:time+" – "+clock(from+minutes)});
  }
  return missed&&days.length?{left,days,missed}:{left,days};
}

// Study slots repeat daily, ending before the exam. Intervals are half-open.
export function examClashes(plans,index,today=dayKey()){
  const minutes=p=>Number(p.time.slice(0,2))*60+Number(p.time.slice(3));
  const selected=plans[index], start=minutes(selected);
  return plans.filter((other,i)=>{
    const from=minutes(other);
    return i!==index && [today,selected.start,other.start].every(d=>d<selected.date&&d<other.date)
      && start<from+other.minutes && from<start+selected.minutes;
  });
}

// A nearest free slot either ends at another start or starts at another end.
export function freeExamTime(plans,index,today=dayKey()){
  const plan=plans[index];
  const minute=p=>Number(p.time.slice(0,2))*60+Number(p.time.slice(3));
  const original=minute(plan);
  const candidates=new Set([original]);
  for(const p of plans){
    candidates.add(minute(p)+p.minutes);
    candidates.add(minute(p)-plan.minutes);
  }
  const trial=plans.slice();
  for(const n of [...candidates].sort((a,b)=>Math.abs(a-original)-Math.abs(b-original)||b-a)){
    if(n<0||n+plan.minutes>=1440)continue;
    trial[index]={...plan,time:clock(n)};
    if(!examClashes(trial,index,today).length)return clock(n);
  }
  return null;
}

// RFC 5545 text escaping and line folding at UTF-8 character boundaries.
const calendarText=s=>s.replace(/[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/g," ")
  .replace(/[\\;,]/g,"\\$&").replace(/\r\n?|\n/g,"\\n");
function foldLine(line){
  let result="",size=0;
  const encoder=new TextEncoder();
  for(const c of line){
    const bytes=encoder.encode(c).length;
    if(size+bytes>75){result+="\r\n ";size=1;}
    result+=c;
    size+=bytes;
  }
  return result;
}
export function studyCalendar(plans,now=new Date(),days=7,indices=plans.map((_,i)=>i)){
  if(!Number.isInteger(days)||days<1||days>30)throw Error("Choose 1–30 days.");
  const stamp=now.toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//KAI Vision//Study Planner//EN"];
  for(const [i,p] of plans.entries()){
    if(!indices.includes(i))continue;
    const week=examWeek(p,dayKey(now),days);
    for(const day of week.days){
      if(p.done?.includes(day.key))continue;
      const date=day.key.replaceAll("-","")+"T";
      const [start,end]=day.slot.replaceAll(":","").split(" – ");
      lines.push("BEGIN:VEVENT","UID:"+date+start+"-"+i+"-"+p.date+"@kai-vision.local",
        "DTSTAMP:"+stamp,"DTSTART:"+date+start+"00","DTEND:"+date+end+"00",
        "SUMMARY:"+calendarText((day.review?"Review · ":"Study · ")+p.name),
        "DESCRIPTION:"+calendarText((p.topics.some(t=>t.startsWith("★ "))?sessionBreakdown(day,p.minutes):day.items).join("\n")),"END:VEVENT");
    }
  }
  if(lines.length===3)return null;
  return [...lines,"END:VCALENDAR"].map(foldLine).join("\r\n")+"\r\n";
}

// Stars travel with the plain-text syllabus through backups and calendar exports.
export function folderSyllabi(pages){
  const groups=new Map();
  for(const p of pages){
    if(!p.folder)continue;
    const [semester,subject,chapter]=p.folder;
    const title=(chapter||p.title).trim();
    if(!title||(!chapter&&title==='Untitled'))continue;
    const key=JSON.stringify([semester,subject]);
    if(!groups.has(key))groups.set(key,{semester,subject,chapters:new Map()});
    const chapters=groups.get(key).chapters;
    const latest=new Map(p.log.map(a=>[a.term.toLowerCase(),a.ok]));
    chapters.set(title,Boolean(chapters.get(title)||[...latest.values()].includes(false)));
  }
  return [...groups.values()].map(({semester,subject,chapters})=>({
    semester,subject,topics:[...chapters].map(([title,weak])=>(weak?'★ ':'')+title)
  }));
}
export function sessionBreakdown(day,minutes){
  const weights=day.items.map(t=>t.startsWith('★ ')?2:1);
  const total=weights.reduce((a,b)=>a+b,0);
  let used=0;
  return day.items.map((topic,i)=>{
    const from=Math.round(minutes*60*used/total);
    used+=weights[i];
    const seconds=Math.round(minutes*60*used/total)-from;
    return topic+' · '+(seconds>=60?Math.floor(seconds/60)+' min':'')+
      (seconds%60?' '+seconds%60+' sec':'');
  });
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { studyPlan, performanceDashboard, studentDashboard, dailyRevision } from "./planner.mjs";
import { deck,index } from "./engine.mjs";

const now = new Date(2026,11,24,12).getTime();
const pages = ["Deadlock is a circular wait for resources. Paging is a memory management technique."];
const cards = deck(index(pages));
const tomorrow = new Date(now);
tomorrow.setDate(tomorrow.getDate()+1);
const doc = (name, fields = {}) => ({name, subject:"OS", pages, history:[], misses:{},due:{},...fields});

test("new notes show real due cards, not invented accuracy", () => {
  const p = studyPlan([doc("OS")], now);
  assert.equal(p.due, cards.length);
  assert.equal(p.days[0].count,cards.length);
  assert.equal(p.accuracy,null);
  assert.equal(p.scheduled,0);
  assert.equal(p.days.slice(1).every(d => d.count === 0),true);
});
test("future cards are bucketed by local calendar day", () => {
  const p = studyPlan([doc("OS",{due:{[cards[0].question]:{days:1,next:+tomorrow}}})], now);
  assert.equal(p.due,cards.length-1);
  assert.equal(p.days[1].count,1);
  assert.equal(p.scheduled,1);
});
test("quiz accuracy combines answer counts across documents", () => {
  const a=doc("A",{history:[{score:1,total:2}],misses:{Paging:1}});
  const b=doc("B",{history:[{score:8,total:8}],misses:{paging:2}});
  const p=studyPlan([a,b],now);
  assert.equal(p.accuracy,90);
  assert.equal(p.attempts,2);
  assert.deepEqual(p.weak,[{term:"Paging",count:3}]);
  assert.equal(p.documents[0].name,"B");
});
test("empty and distant schedules stay safe", () => {
  assert.equal(studyPlan([],now).accuracy,null);
  const p=studyPlan([doc("A",{due:{[cards[0].question]:{days:30,next:now+30*86400000}}})],now);
  assert.equal(p.later,1);
  assert.equal(p.days.reduce((sum,day)=>sum+day.count,0),cards.length-1);
});

test("recommendation prioritizes due returning cards and weak decks before new material",()=>{
  const old={days:2,next:now-1000,reviews:2,lapses:1,lastRating:"Again"};
  const a=doc("New");
  const b=doc("Returning",{due:{[cards[0].question]:old}});
  const c=doc("Strong",{due:{[cards[0].question]:{...old,lapses:0,lastRating:"Good"}}});
  const p=studyPlan([a,b,c],now);
  assert.deepEqual(p.recommendation,{mode:"returning",id:1,count:1});
  assert.equal(p.newDue,4);
  assert.equal(p.returningDue,2);
  assert.equal(p.ratedCards,2);
  assert.deepEqual(p.lastRatings,{Again:1,Hard:0,Good:1,Easy:0});
  assert.equal(p.due,p.newDue+p.returningDue);
  assert.deepEqual(studyPlan([a],now).recommendation,{mode:"new",id:0,count:2});
  assert.deepEqual(studyPlan([],now).recommendation,{mode:"empty"});
});

test("caught-up recommendation points to earliest review without scheduling new activity",()=>{
  const first=now+3600000;
  const a=doc("Scheduled",{due:Object.fromEntries(cards.map((card,i)=>[card.question,{days:2,next:first+i*3600000}]))});
  const before=JSON.stringify(a);
  const p=studyPlan([a],now);
  assert.deepEqual(p.recommendation,{mode:"wait",id:0,next:first});
  assert.equal(p.ratedCards,0);
  assert.equal(JSON.stringify(a),before);
});

test("subject performance aggregates weighted accuracy and counts each practice date once",()=>{
 const date=new Date(now);
 const yesterday=new Date(date);yesterday.setDate(yesterday.getDate()-1);
 const docs=[doc("A",{subject:" OS ",history:[{date:date.toLocaleDateString(),timestamp:+date,score:2,total:4,answered:3},{date:date.toLocaleDateString(),score:1,total:1}]}),
  doc("B",{subject:"os",history:[{date:yesterday.toLocaleDateString(),timestamp:+yesterday,score:6,total:6,answered:6}]}),
  doc("C",{subject:"Networks"})];
 const p=performanceDashboard(docs,studyPlan(docs,now),date);
 const os=p.subjects.find(s=>s.name==="OS");
 assert.deepEqual([os.documents,os.attempts,os.correct,os.total,os.accuracy,os.activeDays,os.due],[2,3,9,11,82,2,4]);
 assert.equal(p.activeDays,2);assert.equal(p.streak,2);assert.equal(p.longest,2);assert.equal(p.answered,10);
 assert.equal(p.subjects.find(s=>s.name==="Networks").accuracy,null);
});

test("consistency ignores unanswered attempts, future timestamps and activity outside the window",()=>{
 const date=new Date(now);
 const day=(n)=>{const d=new Date(date);d.setDate(d.getDate()-n);return d;};
 const entry=(n,answered=1)=>({date:day(n).toLocaleDateString(),timestamp:+day(n),score:answered,total:1,answered});
 const docs=[doc("OS",{history:[entry(0,0),entry(1),entry(2),entry(4),entry(5),entry(6),entry(30),entry(-1)]})];
 const p=performanceDashboard(docs,studyPlan(docs,now),date);
 assert.equal(p.days.length,30);assert.equal(p.days[29].answered,0);
 assert.equal(p.activeDays,5);assert.equal(p.streak,2);assert.equal(p.longest,3);
 assert.equal(p.answered,5);
 assert.deepEqual(performanceDashboard([],studyPlan([],now),date).subjects,[]);
});


test("daily flashcard counts and combined streaks remain distinct from practice and older ratings",()=>{
 const date=new Date(now);
 const docs=[doc("OS",{history:[{date:date.toLocaleDateString(),timestamp:+date,score:1,total:1,answered:1}],
   reviewDaily:{"2026-12-22":[0,0,2,0],"2026-12-23":[1,0,0,0],"2026-12-24":[0,1,0,0],"2026-11-01":[9,0,0,0]}}),
   doc("Other",{due:{[cards[0].question]:{days:1,next:now+10000,reviews:50,lapses:4}},reviewDaily:{"2026-12-24":[0,0,0,2]}})];
 const p=performanceDashboard(docs,studyPlan(docs,now),date);
 assert.equal(p.answered,1);assert.equal(p.activeDays,1);
 assert.deepEqual(p.flashcards,{reviews:6,reviewRatings:[1,1,2,2],activeDays:3,streak:3,longest:3});
 assert.deepEqual(p.combined,{answered:1,reviews:6,activeDays:3,streak:3,longest:3});
 assert.equal(p.days.at(-1).reviews,3);
});

test("focus cards keep document identity and put due material first",()=>{
  const card=cards[0];
  const p=studyPlan([doc("A",{misses:{[card.term]:8},due:{[card.question]:{next:now+100,lastRating:"Again"}}}),
    doc("B",{due:{[card.question]:{next:now,lastRating:"Hard"}}})],now);
  assert.deepEqual(p.targets.map(t=>[t.id,t.due,t.misses]),[[1,true,0],[0,false,8]]);
});
test("recovered recall alone and unmatched misses do not create targets",()=>{
  assert.equal(studyPlan([doc("A",{misses:{unknown:2},due:{[cards[0].question]:{lastRating:"Good",lapses:4}}})],now).targets.length,0);
});

test("dashboard combines local activity and preserves the selected exam index",()=>{
  const now=new Date(2027,0,1,12),time=+now;
  const docs=[{subject:"OS",name:"Book",pages:["Processes"],history:[{timestamp:time,score:1,total:2,answered:1}]}];
  const log=[{term:"RAM",ok:false,skip:true,time},{term:"RAM",ok:true,skip:false,time}];
  const result=studentDashboard(docs,[{folder:["Sem","os"],log}],[{at:time,seconds:600},{at:time+1,seconds:60}],
    [{date:"2026-12-31"},{date:"2027-01-03"},{date:"2027-01-01"}],now);
  assert.equal(result.days.at(-1).seconds,600);
  assert.equal(result.days.at(-1).answered,2);
  assert.deepEqual(result.subjects,[{name:"OS",total:4,correct:2,answered:2,skipped:2}]);
  assert.deepEqual(result.upcoming.map(e=>e.id),[2,1]);
  assert.deepEqual(result.weak,[]);
});

test("revision reserves time for retries and excludes finished or future sessions",()=>{
  const plan={name:"OS",start:"2026-12-22",date:"2026-12-25",time:"10:00",topics:["Scheduling"],minutes:60};
  const upcoming=[{...plan,id:0,done:["2026-12-24"]},{...plan,id:1},{...plan,id:2,start:"2026-12-26",date:"2026-12-30"}];
  const weak=[{pad:true,id:3,term:"CPU"},{pad:true,id:3,term:"RAM"}];
  const result=dailyRevision([doc("OS")],{weak,upcoming},15,new Date(now));
  assert.deepEqual(result.map(t=>[t.type,t.id,t.minutes]),[["exam",1,10],["pad",3,2],["cards",0,2]]);
  assert.equal(result[0].partial,true);
  assert.match(result[1].detail,/CPU, RAM/);
});
test("revision opens the weak card first and leaves future cards alone",()=>{
  const due={[cards[0].question]:{next:now+3600000,days:1}};
  const source=doc("OS",{due,misses:{[cards[1].term]:3}});
  const [task]=dailyRevision([source],{weak:[],upcoming:[]},30,new Date(now));
  assert.equal(task.queue[0].term,cards[1].term);
  assert.ok(task.queue.every(c=>c.question!==cards[0].question));
  assert.equal(task.minutes,task.queue.length);
});

import {activeTopics,recordTopic} from "./integrity.mjs";
test("correct retries remove current weaknesses without losing historical misses",()=>{
  const a=doc("OS",{misses:{Paging:3}}),b=doc("Other",{misses:{Paging:2}});
  assert.equal(recordTopic(a,"Paging","Paging","Paging"),true);
  assert.equal(a.misses.Paging,3);
  assert.deepEqual(activeTopics(a),{});
  assert.deepEqual(studyPlan([a,b],now).weak,[{term:"Paging",count:2}]);
  recordTopic(a,"Paging","Deadlock","Paging");
  assert.equal(a.misses.Paging,4);
  assert.deepEqual(activeTopics(JSON.parse(JSON.stringify(a))),{Paging:1});
});
test("skips enter a time-boxed quiz without double-scheduling the same card",()=>{
  const a=doc("OS");
  recordTopic(a,"Paging",null,"Paging");
  recordTopic(a,"Paging",null,"Paging");
  assert.deepEqual(a.misses,{});
  const dashboard=studentDashboard([a],[],[],[],new Date(now));
  assert.equal(dashboard.weak[0].skip,true);
  const tasks=dailyRevision([a],dashboard,15,new Date(now));
  assert.deepEqual(tasks.map(x=>[x.type,x.queue.map(q=>q.term)]),[["quiz",["Paging"]],["cards",["Deadlock"]]]);
  recordTopic(a,"Paging","Paging","Paging");
  assert.equal(studentDashboard([a],[],[],[],new Date(now)).weak.length,0);
  assert.equal(studyPlan([a],now).targets.length,0);
});
test("special term names are safe in topic progress",()=>{
  const a=doc("OS");
  for(const key of ["__proto__","constructor"]){
    recordTopic(a,key,null,key);
    assert.equal(activeTopics(a)[key],1);
    recordTopic(a,key,key,key);
  }
  assert.deepEqual(activeTopics(a),{});
  assert.equal(Object.getPrototypeOf(a.topicProgress),Object.prototype);
});

test("daily Notepad practice ranks active miss streaks, resets after success and omits deleted terms",()=>{
  const log=["Old","Ram","ram","RAM","CPU","cpu","RAM","Disk"].map((term,i)=>({term,ok:i===3,skip:i===7,time:now}));
  const page={title:"OS",text:"RAM = Fast memory\nCPU = Processor\nDisk = Persistent storage",log};
  const dashboard=()=>studentDashboard([], [page],[],[],new Date(now));
  assert.deepEqual(dashboard().weak.map(w=>[w.term,w.count,w.skip]),[["CPU",2,false],["RAM",1,false],["Disk",1,true]]);
  const tasks=()=>dailyRevision([],dashboard(),15,new Date(now));
  assert.deepEqual(tasks()[0].terms,["CPU","RAM","Disk"]);
  log.push({term:"CPU",ok:true,skip:false,time:now});
  assert.deepEqual(tasks()[0].terms,["RAM","Disk"]);
  page.text="CPU = Processor";
  assert.deepEqual(tasks(),[]);
  assert.equal(dashboard().subjects[0].total,9);
});
test("daily Notepad tasks fit at most five active terms per page",()=>{
  const weak=Array.from({length:9},(_,i)=>({id:1,pad:true,term:"topic "+i}));
  const [task]=dailyRevision([],{weak,upcoming:[]},15,new Date(now));
  assert.equal(task.terms.length,5);
  assert.equal(task.minutes,5);
  assert.match(task.detail,/\+2$/);
});

test("Notepad recovery counts each term once per page and resets on a new miss or day",()=>{
  const noon=new Date(2027,0,2,12);
  const log=[{term:"RAM",time:+noon-86400000,ok:false,skip:true}];
  const status=()=>studentDashboard([],[{text:"RAM = Memory",log}],[],[],noon).recoveredToday;
  assert.equal(status(),0);
  log.push({term:"ram",ok:true,time:+noon-1},{term:"RAM",ok:true,time:+noon});
  assert.equal(status(),1);
  assert.equal(studentDashboard([],[{log}],[],[],new Date(2027,0,3,1)).recoveredToday,0);
  log.push({term:"RAM",ok:false,skip:false,time:+noon});
  assert.equal(status(),0);
});
test("short remaining budgets only offer questions that fit",()=>{
  const weak=["CPU","RAM","GPU"].map(term=>({pad:true,id:0,term}));
  const [task]=dailyRevision([],{weak,upcoming:[]},2,new Date(now));
  assert.equal(task.minutes,2);
  assert.deepEqual(task.terms,["CPU","RAM"]);
  assert.doesNotMatch(task.detail,/GPU/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {dayKey,validDay,monthCells,assignmentDraft,assignmentsFor,assignmentStats,startFocus,focusRemaining,pauseFocus,resumeFocus,settleFocus,readFocus} from "./focus.mjs";
test("calendar uses local civil dates and leap years",()=>{
 assert.equal(dayKey(new Date(2026,11,24,12)),"2026-12-24");
 assert.equal(validDay("2024-02-29"),true);
 assert.equal(validDay("2026-02-29"),false);
 assert.equal(validDay("2026-13-01"),false);
 const days=monthCells(2026,11);
 assert.equal(days[0],null);
 assert.equal(days[1],"2026-12-01");
 assert.equal(days.filter(Boolean).length,31);
 assert.equal(days.length%7,0);
});
test("assignments validate, sort unfinished first and calculate overdue",()=>{
 const a=assignmentDraft(" Report "," CSE ","2026-12-24","a");
 const b={...assignmentDraft("Lab","","2026-12-24","b"),done:true};
 const c=assignmentDraft("Quiz","","2026-12-23","c");
 assert.equal(a.title,"Report");
 assert.deepEqual(assignmentsFor([b,a,c],a.due).map(x=>x.id),["a","b"]);
 assert.deepEqual(assignmentStats([a,b,c],"2026-12-24"),{open:2,overdue:1,today:1,done:1});
 assert.throws(()=>assignmentDraft("","","2026-12-24","a"));
});
test("timer uses absolute deadline, pause, resume and bounds",()=>{
 const t=startFocus(1,"focus",1000);
 assert.equal(focusRemaining(t,11500),50);
 const paused=pauseFocus(t,11500);
 assert.equal(focusRemaining(paused,90000),50);
 const resumed=resumeFocus(paused,90000);
 assert.equal(focusRemaining(resumed,100000),40);
 assert.equal(focusRemaining(resumed,141000),0);
 assert.throws(()=>startFocus(0,"focus"));
});
test("completion is logged once, break is not counted as focus",()=>{
 const initial={tasks:[],sessions:[],timer:startFocus(1,"focus",1000),completed:null};
 assert.equal(settleFocus(initial,2000),initial);
 const completed=settleFocus(initial,90000);
 assert.deepEqual(completed.sessions,[{at:61000,seconds:60}]);
 assert.equal(completed.timer,null);
 assert.equal(settleFocus(completed,100000),completed);
 const breakDone=settleFocus({...completed,timer:startFocus(1,"break",100000)},200000);
 assert.deepEqual(breakDone.sessions,completed.sessions);
 assert.equal(breakDone.completed,"break");
});
test("invalid saved state is safe and valid state round trips",()=>{
 assert.deepEqual(readFocus("{broken"),{tasks:[],sessions:[],timer:null,completed:null});
 const state={tasks:[assignmentDraft("Lab","CSE","2026-12-24","a")],sessions:[],timer:startFocus(25,"focus",1000),completed:null};
 assert.deepEqual(readFocus(JSON.stringify(state)),state);
});

import {examWeek,examClashes} from "./focus.mjs";
const prep={name:"OS",start:"2028-02-28",date:"2028-03-02",topics:["Paging","Deadlocks"],time:"18:45",minutes:40};
test("exam timetable includes leap day and keeps the same rotation on return",()=>{
 const week=examWeek(prep,prep.start);
 assert.equal(week.left,3);
 assert.equal(week.days[0].slot,"18:45 – 19:25");
 assert.equal(week.days[2].review,true);
 assert.deepEqual(examWeek({...prep,done:[prep.start]},"2028-02-29").days,week.days.slice(1));
 assert.deepEqual(examWeek(prep,prep.date),{left:0,days:[]});
 assert.equal(examWeek(prep,"2028-03-03").left,-1);
});
test("short plans cover every topic and long plans preview seven days",()=>{
 const many=["A","B","C","D","E"];
 assert.deepEqual(examWeek({...prep,topics:many},prep.start).days.flatMap(d=>d.items),many);
 assert.equal(examWeek({...prep,date:"2029-01-01"},prep.start).days.length,7);
 assert.throws(()=>examWeek({...prep,time:"23:50"}));
 assert.throws(()=>examWeek({...prep,topics:[]}));
 assert.throws(()=>examWeek({...prep,date:"2027-02-29"}));
});
test("missed sessions carry forward and checked bundles stay completed",()=>{
 const p={...prep,topics:["A","B","C","D","E"]};
 const week=examWeek(p,"2028-02-29");
 assert.equal(week.missed,1);
 assert.deepEqual(week.days.map(d=>d.items),[["A","B"],["C","D","E"]]);
 const done=["2028-02-29"];
 assert.deepEqual(examWeek({...p,done},"2028-02-29").days,week.days);
 assert.deepEqual(examWeek({...p,done},"2028-03-01").days[0].items,["C","D","E"]);
 assert.deepEqual(examWeek(p,"2028-03-01").days[0].items,p.topics);
});
test("clashes require overlapping dates and minutes",()=>{
 const other=time=>({...prep,time});
 const plans=[prep,other("19:24"),other("19:25"),other("18:05"),other("18:45"),{...prep,start:prep.date,date:"2028-03-05"}];
 assert.deepEqual(examClashes(plans,0,prep.start),[plans[1],plans[4]]);
 assert.deepEqual(examClashes(plans,0,prep.date),[]);
});

import {freeExamTime,studyCalendar} from "./focus.mjs";
test("nearest recurring slot respects busy neighbours and midnight",()=>{
 const p={...prep,time:"18:00",minutes:30};
 assert.equal(freeExamTime([p,p],0,p.start),"18:30");
 assert.equal(freeExamTime([p,p,{...p,time:"18:30"}],0,p.start),"17:30");
 const full=Array.from({length:12},(_,i)=>({...p,time:String(i*2).padStart(2,"0")+":00",minutes:i===11?119:120}));
 assert.equal(freeExamTime([p,...full],0,p.start),null);
});
test("calendar skips checked sessions and folds escaped Unicode safely",()=>{
 const now=new Date(2028,1,28,12);
 const p={...prep,date:"2028-04-01",done:[prep.start],name:"A,B;C\nEND:VEVENT",topics:["📚".repeat(50)]};
 const data=studyCalendar([p],now);
 assert.equal(data.match(/BEGIN:VEVENT/g).length,6);
 assert.ok(data.split("\r\n").every(line=>Buffer.byteLength(line)<=75));
 assert.ok(data.includes("A\\,B\\;C\\nEND:VEVENT"));
 assert.ok(data.includes("DTSTART:20280229T184500\r\nDTEND:20280229T192500"));
 assert.equal(studyCalendar([],now),null);
});
test("calendar filters exams without renumbering events and respects the horizon",()=>{
 const plans=[prep,{...prep,name:"DBMS",date:"2028-05-01"}];
 const now=new Date(2028,1,28,12);
 for(const n of [1,7,14,30]){
   const data=studyCalendar(plans,now,n,[1]);
   assert.equal(data.match(/BEGIN:VEVENT/g).length,n);
   assert.match(data,/1845-1-2028-05-01/);
   assert.doesNotMatch(data,/· OS/);
 }
 assert.equal(studyCalendar(plans,now,1,[]),null);
 assert.throws(()=>studyCalendar(plans,now,31));
});

import {folderSyllabi,sessionBreakdown} from "./focus.mjs";
test("chapter import uses latest recall per page and isolates semesters",()=>{
 const note={title:"Lecture",folder:["S4","OS","Paging"],log:[{term:"Page",ok:false}]};
 const corrected={...note,log:[...note.log,{term:"page",ok:true}]};
 const result=folderSyllabi([corrected,note,{...corrected,folder:["S5","OS","Paging"]},{title:"Other",log:[]}]);
 assert.deepEqual(result.map(x=>x.topics),[["★ Paging"],["Paging"]]);
});
test("revision prioritises missed chapters, covers the syllabus and shares minutes",()=>{
 const plan={name:"OS",start:"2027-01-01",date:"2027-01-02",minutes:30,time:"18:00",topics:["Processes","★ Paging"]};
 const first=examWeek(plan,plan.start).days[0];
 assert.deepEqual(sessionBreakdown(first,30),["★ Paging · 20 min","Processes · 10 min"]);
 const week=examWeek({...plan,date:"2027-01-06"},plan.start);
 assert.deepEqual(week.days.map(d=>d.items[0]),["★ Paging","Processes","★ Paging","Processes","★ Paging"]);
});

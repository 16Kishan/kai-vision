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

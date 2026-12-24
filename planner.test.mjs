import { test } from "node:test";
import assert from "node:assert/strict";
import { studyPlan } from "./planner.mjs";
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

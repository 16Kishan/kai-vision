import test from "node:test";
import assert from "node:assert/strict";
import {dailyGoal, remainingSeconds, examScore, studyActivity} from "./exam.mjs";

test("daily goal uses a bounded integer or default",()=>{
  assert.equal(dailyGoal("25"),25);
  for(const value of [null,"",0,201,1.5,"bad"]) assert.equal(dailyGoal(value),20);
});
test("absolute deadline survives background throttling and never goes negative",()=>{
  assert.equal(remainingSeconds(5000,3001),2);
  assert.equal(remainingSeconds(5000,5000),0);
  assert.equal(remainingSeconds(5000,9000),0);
});
test("unanswered, invalid and incorrect choices count toward total but not score",()=>{
  const questions=Array.from({length:4},()=>({answer:"A", options:["A","B"]}));
  assert.deepEqual(examScore(questions,["A","B",null,"C"]),{score:1,answered:2,total:4});
});
test("seven-day activity combines documents, supports legacy date and excludes old attempts",()=>{
  const now=new Date(2026,11,24,12);
  const yesterday=new Date(2026,11,23,12);
  const docs=[{history:[{date:now.toLocaleDateString(),score:4,total:5},{timestamp:now.getTime(),date:"ignored",score:2,total:4,answered:3,mode:"exam"}]},{history:[{timestamp:yesterday.getTime(),score:1,total:2,answered:2},{date:new Date(2026,11,10).toLocaleDateString(),score:9,total:10}]}];
  const a=studyActivity(docs,now);
  assert.equal(a.today,8);
  assert.equal(a.answered,10);
  assert.equal(a.exams,1);
  assert.equal(a.accuracy,64);
  assert.equal(a.days[5].answered,2);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { validate } from "./backup.mjs";
const doc = {
  name: "test",
  subject: "OS",
  pages: ["test"],
  history: [],
  due: {},
  misses: {},
};
const data = { format: 1, name: "Test", docs: [doc] };
test("backup round trip", () =>
  assert.deepEqual(validate(JSON.parse(JSON.stringify(data))), data));
test("reject malformed backups", () => {
  for (const bad of [
    { pages: [null] },
    { history: [{ score: "<script>", total: 1, date: "test" }] },
    { due: { foo: null } },
  ])
    assert.throws(() => validate({ ...data, docs: [{ ...doc, ...bad }] }));
});

test("daily recall log is optional, portable, and strictly bounded",()=>{
  const valid={...data,docs:[{...doc,reviewDaily:{"2026-12-24":[1,0,2,0]}}]};
  assert.deepEqual(validate(JSON.parse(JSON.stringify(valid))),valid);
  for(const reviewDaily of [
    null,[],{"2026-02-30":[1,0,0,0]},JSON.parse('{"__proto__":[1,0,0,0]}'),
    {"2026-12-24":[-1,0,0,0]},{"2026-12-24":[0,0,0,0]},{"2026-12-24":[1,2,3]},
    {"2026-12-24":[1000001,0,0,0]}, {"2026-12-24":[1,0,"2",0]}
  ]) {
    assert.throws(()=>validate({...data,docs:[{...doc,reviewDaily}]}));
  }
  const tooMany=Object.fromEntries(Array.from({length:367},(_,i)=>[new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),[1,0,0,0]]));
  assert.throws(()=>validate({...data,docs:[{...doc,reviewDaily:tooMany}]}));
});

test("exam timetable snapshot and legacy restore semantics", async()=>{
  const {snapshotWithExam,restoreExam,EXAM_PLAN_KEY}=await import("./backup.mjs");
  const map=new Map();
  const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const plan={name:"OS",date:"2027-01-10",start:"2026-12-30",time:"18:00",minutes:30,topics:["Paging","Deadlock"]};
  storage.setItem(EXAM_PLAN_KEY,JSON.stringify(plan));
  assert.deepEqual(snapshotWithExam(data,storage,false),data);
  assert.deepEqual(snapshotWithExam(data,storage).examPlan,plan);
  restoreExam(data,storage);
  assert.deepEqual(JSON.parse(storage.getItem(EXAM_PLAN_KEY)),plan);
  restoreExam({...data,examPlan:null},storage);
  assert.equal(snapshotWithExam(data,storage).examPlan,null);
  restoreExam({...data,examPlan:plan},storage);
  assert.deepEqual(snapshotWithExam(data,storage).examPlan,plan);
  for(const bad of [{...plan,date:"2026-02-30"},{...plan,minutes:0},{...plan,topics:[]},{...plan,extra:"no"},[],false]){
    assert.throws(()=>restoreExam({...data,examPlan:bad},storage));
    assert.deepEqual(snapshotWithExam(data,storage).examPlan,plan);
  }
});

test("multiple exams preserve independent progress and reject invalid dates",()=>{
 const p={name:"OS",start:"2026-12-31",date:"2027-01-03",time:"18:00",minutes:30,topics:["Paging"]};
 const examPlan=[p,{...p,name:"DBMS",done:[p.start]}];
 assert.deepEqual(validate({...data,examPlan}).examPlan,examPlan);
 for(const done of [[p.date],[p.start,p.start],["2026-02-30"],null])
   assert.throws(()=>validate({...data,examPlan:[p,{...p,done}]}));
 assert.throws(()=>validate({...data,examPlan:Array(21).fill(p)}));
});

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

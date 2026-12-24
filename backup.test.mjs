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

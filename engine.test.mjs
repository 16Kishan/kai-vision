import { test } from "node:test";
import assert from "node:assert/strict";
import { index, search, deck, summarize, quizQuestions } from "./engine.mjs";

const rows = index(["Paging is a memory management technique.", "Deadlock is an indefinite wait for resources."]);
test("page numbers survive extraction", () => assert.equal(search(rows,"What is deadlock?")[0].page,2));
test("unknown topics have no citations", () => assert.deepEqual(search(rows,"thermodynamics"),[]));
test("cards hide the answer", () => assert.equal(deck(rows)[0].question,"_____ is a memory management technique."));
test("duplicate terms are skipped", () => assert.equal(deck([...rows,...rows]).length,2));

test("summary retains original text and avoids repeats", () => {
  const input = index(["Paging is a memory management technique. Paging is a memory management technique.", "Deadlock is an indefinite wait for resources."]);
  const result = summarize(input, 5);
  assert.equal(result.length, 2);
  assert.deepEqual(result.map(r => r.page), [1,2]);
  assert.ok(result.every(r => input.includes(r)));
});
test("search favors matching terms and supports IP", () => {
  const input = index(["Networks may use IP addresses for routing.", "IP is the Internet Protocol for addressing packets."]);
  assert.equal(search(input, "What is IP?")[0].page, 2);
});
test("mixed quiz has unique options and grounded answers", () => {
  const input = deck(index(["Paging is a memory management technique. Deadlock is an indefinite wait for resources. Scheduling is a way to assign CPU time."]));
  const quiz = quizQuestions(input, {}, "mixed", 3, () => .5);
  assert.equal(quiz.length, 3);
  assert.ok(quiz[1].prompt.includes(quiz[1].term));
  for(const q of quiz) {
    assert.ok(q.options.includes(q.answer));
    assert.equal(new Set(q.options).size,q.options.length);
    assert.ok(input.some(c=>c.question===q.question));
  }
});
test("weak quiz prioritizes previously missed terms", () => {
  const input = deck(rows);
  const quiz = quizQuestions(input, {Deadlock:3}, "weak", 1, () => .5);
  assert.equal(quiz[0].term,"Deadlock");
});
test("quiz handles insufficient notes", () => {
  assert.deepEqual(quizQuestions(deck(rows).slice(0,1)),[]);
});

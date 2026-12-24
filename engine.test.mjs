import { test } from "node:test";
import assert from "node:assert/strict";
import { index, search, deck } from "./engine.mjs";

const rows = index(["Paging is a memory management technique.", "Deadlock is an indefinite wait for resources."]);
test("page numbers survive extraction", () => assert.equal(search(rows,"What is deadlock?")[0].page,2));
test("unknown topics have no citations", () => assert.deepEqual(search(rows,"thermodynamics"),[]));
test("cards hide the answer", () => assert.equal(deck(rows)[0].question,"_____ is a memory management technique."));
test("duplicate terms are skipped", () => assert.equal(deck([...rows,...rows]).length,2));

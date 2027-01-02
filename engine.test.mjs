import { test } from "node:test";
import assert from "node:assert/strict";
import { lectureReview, index, search, searchLibrary, deck, summarize, quizQuestions, libraryView } from "./engine.mjs";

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

const library = [
 {name:"Java OOP",subject:"CSE",pages:["a","b"]},
 {name:"Data Structures",subject:"cse",pages:["a"]},
 {name:"Linear Algebra",subject:"Math",pages:["a","b","c"]},
];
test("library terms are case insensitive and combine title and subject", () => {
 const view = libraryView(library,{query:"java CSE",subject:"cse"});
 assert.equal(view.items.length,1);
 assert.equal(view.items[0].doc,library[0]);
 assert.equal(view.subjects.length,2);
 assert.equal(view.pages,6);
});
test("library sort preserves source order and references", () => {
 assert.deepEqual(libraryView(library,{sort:"pages"}).items.map(x=>x.position),[2,0,1]);
 assert.deepEqual(libraryView(library,{sort:"title"}).items.map(x=>x.position),[1,0,2]);
 assert.equal(library[0].name,"Java OOP");
});
test("library returns empty results and filters by exact subject", () => {
 assert.equal(libraryView(library,{query:"unknown"}).items.length,0);
 assert.equal(libraryView(library,{subject:"math"}).items[0].position,2);
 assert.equal(libraryView([]).pages,0);
});


test("library search ranks across documents and preserves exact document and page identity", () => {
  const a = {name:"Same title", pages:["A short unrelated passage.", "Paging is a memory management technique."]};
  const b = {name:"Same title", pages:["Memory management uses paging in operating systems."]};
  const result = searchLibrary([a,b],"paging memory management");
  assert.equal(result.length,2);
  assert.ok(result.some(r => r.doc === a && r.page === 2 && r.text === a.pages[1]));
  assert.ok(result.some(r => r.doc === b && r.page === 1 && r.text === b.pages[0]));
  assert.equal(searchLibrary([a],"paging").length,1);
  assert.deepEqual(searchLibrary([a,b],"unmatched topic"),[]);
  assert.deepEqual(searchLibrary([],"paging"),[]);
});

import {noteTurn,notePrompt} from "./engine.mjs";
test("follow-ups reuse cited evidence within scope and new questions reset",()=>{
  const doc={name:"OS",pages:["Paging is a technique for memory management. It reduces fragmentation.","Deadlock is a circular wait for resources."]};
  const first=noteTurn([doc],"What is paging?");
  const next=noteTurn([doc],"What does it reduce?",first);
  assert.deepEqual(next.context,[first.q]);
  assert.equal(next.results[0].page,1);
  assert.match(notePrompt(next),/What is paging/);
  assert.equal(noteTurn([doc],"Deadlock",next).results[0].page,2);
  assert.equal(noteTurn([],"Why?",next).results.length,0);
  assert.equal(noteTurn([doc],"unrelated",next).results.length,0);
  let turn=first;
  for(let i=0;i<8;i++)turn=noteTurn([doc],"More details",turn,true);
  assert.equal(turn.context.length,3);
});

import {lectureSources,recallCheck} from "./engine.mjs";
test("lecture search keeps the original page number and excludes ink and scores",()=>{
  const docs=lectureSources([{title:"Ink only",text:""},{title:"Queues",folder:["S3","DSA"],text:"Queue = FIFO",lines:["ink-secret"],log:["log-secret"]}]);
  assert.equal(docs.length,1);
  assert.equal(docs[0].padIndex,1);
  const turn=noteTurn(docs,"Queue");
  assert.deepEqual(recallCheck(turn),{question:"_____ = FIFO",answer:"Queue"});
  assert.match(notePrompt(turn,"steps"),/numbered steps/);
  assert.match(notePrompt(turn,"exam"),/exam answer/);
  assert.doesNotMatch(notePrompt(turn),/ink-secret|log-secret/);
  assert.equal(recallCheck(noteTurn(docs,"unrelated")),null);
});

test("lecture review mixes definitions and prose, prioritizes retries and ignores duplicates",()=>{
  const text="RAM = Random access memory\nram = A duplicate\nPaging is a memory management technique.";
  const review=lectureReview(text,[{term:"Paging",ok:false}]);
  assert.deepEqual(review.concepts.map(x=>x.term),["Paging","RAM"]);
  assert.equal(review.concepts[1].prompt,"Random access memory");
  assert.ok(review.summary.every(line=>text.includes(line)));
  assert.deepEqual(lectureReview("  "),{summary:[],concepts:[]});
  assert.equal(lectureReview("Only").concepts.length,0);
});
test("mask complete terms in all cases without damaging adjacent words",()=>{
 const [card]=deck(index(["OS = An OS runs alongside BIOS and os tools."]));
 assert.equal(card.term,"OS");
 assert.equal(card.question,"_____ = An _____ runs alongside BIOS and _____ tools.");
 assert.equal(deck(index(["C++ = C++ supports templates."]))[0].question,"_____ = _____ supports templates.");
});
test("unclear readings and ambiguous prompts don't become graded questions",()=>{
 const cards=deck(index(["Cache is [unclear] memory. CPU is a component. GPU is a component. Paging is a technique for virtual memory. Deadlock is a circular wait."]));
 assert.equal(cards.length,4);
 assert.deepEqual(quizQuestions(cards).map(q=>q.term).sort(),["Deadlock","Paging"]);
});

import {packPractice,readPractice} from "./engine.mjs";
test("latest practice restores exact options, incorrect and skipped responses",()=>{
  const cards=deck(rows);
  const questions=quizQuestions(cards,{},"mixed",2,()=>0);
  const answers=[questions[0].options.find(x=>x!==questions[0].answer),null];
  const saved=JSON.parse(JSON.stringify(packPractice(cards,questions,answers)));
  assert.deepEqual(readPractice(cards,saved),{questions,answers});
  assert.deepEqual(readPractice(cards,packPractice(cards,questions,questions.map(q=>q.answer))).answers,questions.map(q=>q.answer));
  assert.equal(readPractice([],saved),null);
  saved[1].picked=15;
  assert.equal(readPractice(cards,saved),null);
  assert.equal(readPractice(cards,Array(21).fill(saved[0])),null);
});

test("complete OS concepts survive masking, grading and practice restore",()=>{
  const cards=deck(index(["Round robin assigns a fixed time slice to each ready process. A page fault occurs when a requested page is absent from physical memory. Paging is a technique that divides memory into pages. Least recently used replacement evicts the least recently accessed page."]));
  const qs=quizQuestions(cards,{},"mixed",10,()=>1);
  assert.deepEqual(qs.map(q=>q.label),["Round robin","page fault","Paging","Least recently used replacement"]);
  assert.equal(qs[0].term,"Round");
  assert.equal(qs[0].answer,"Round robin");
  assert.match(qs[1].answer,/^A _____ occurs/);
  const answers=qs.map(q=>q.options[0]);
  assert.deepEqual(readPractice(cards,packPractice(cards,qs,answers)),{questions:qs,answers});
  const legacy=readPractice(cards,[{term:"Round",options:["Round","Paging"],reverse:false,picked:0}]);
  assert.equal(legacy.questions[0].answer,"Round");
});
test("mixed sessions cover pages and prefer unseen terms without overriding weak mode",()=>{
  const cards=deck(index(["Alpha = first letter. Beta = second letter. Gamma = third letter.","Delta = fourth letter.","Epsilon = fifth letter."]));
  const first=quizQuestions(cards,{},"mixed",3,()=>1);
  assert.deepEqual(first.map(c=>c.page),[1,2,3]);
  assert.deepEqual(quizQuestions(cards,{},"mixed",2,()=>1,first).map(c=>c.term),["Beta","Gamma"]);
  assert.equal(quizQuestions(cards,{Alpha:2},"weak",1,()=>1,first)[0].term,"Alpha");
});
test("filter vague fragments and overlapping definition formats",()=>{
  const cards=deck(index(["Page 12 of 40 notes. This is a summary. Memory is important. CPU = A processing unit. GPU is a processing unit. Queue = first in first out. Stack = last in first out."]));
  assert.deepEqual(quizQuestions(cards).map(c=>c.term).sort(),["Queue","Stack"]);
});
test("same page alternatives take priority",()=>{
  const cards=deck(index(["Alpha = first letter. Beta = second letter. Gamma = third letter. Delta = fourth letter.","Epsilon = fifth letter."]));
  assert.deepEqual(quizQuestions(cards,{},"mixed",1,()=>1)[0].options.sort(),["Alpha","Beta","Delta","Gamma"]);
});

test("comparisons cite both documents in question order even when one topic dominates",()=>{
  const a={name:"Algorithms",pages:["Stack = LIFO\nStack supports push. Stack supports pop. Stack has a top. Stack is useful."]};
  const b={name:"Algorithms",pages:["Intro","Queue = FIFO"]};
  for(const q of ["Stack vs Queue","Compare Stack and Queue","What is the difference between Stack and Queue?"]){
    const turn=noteTurn([a,b],q);
    assert.deepEqual(turn.results.map(r=>r.text),["Stack = LIFO","Queue = FIFO"]);
    assert.equal(turn.results[1].doc,b);
    assert.equal(turn.results[1].page,2);
  }
  assert.deepEqual(noteTurn([a],"Stack vs priority queue").missing,["priority queue"]);
});
test("short technical terms, literal languages and Hinglish stay searchable",()=>{
  const doc={name:"Tech",pages:["C# = managed language\nC++ = compiled language\nOS = platform\nCPU = [unclear]\nQueue = FIFO"]};
  assert.deepEqual(noteTurn([doc],"C++ kya hai?").results.map(r=>r.text),["C++ = compiled language"]);
  assert.equal(noteTurn([doc],"Queue क्या है?").results[0].text,"Queue = FIFO");
  assert.equal(noteTurn([doc],"CPU").results.length,0);
});
test("context uses only adjacent language from the same page and removes repeats",()=>{
  const doc={name:"OS",pages:["Paging is a memory technique. It reduces fragmentation. Paging is a memory technique.","It is unrelated to virtual memory."]};
  const turn=noteTurn([doc],"Paging");
  assert.deepEqual(turn.results.map(r=>r.text),["Paging is a memory technique.","It reduces fragmentation."]);
  assert.equal(turn.results[1].continuation,true);
});
test("notepad citation uses original page and recall masks entire phrases",()=>{
  const docs=lectureSources([{}, {},{text:"Round robin assigns time slices to processes."}]);
  const turn=noteTurn(docs,"Round robin");
  assert.match(notePrompt(turn),/"page":3/);
  assert.equal(recallCheck(turn).answer,"Round robin");
});

test("page practice mixes explicit definitions with prose and tracks the latest result",()=>{
  const text="RAM = Random access memory\nPaging is a memory management technique.\nCache = [unclear] storage";
  const log=[{term:"Ram",ok:false,skip:true},{term:"ram",ok:true},{term:"PAGING",ok:false,skip:true}];
  const {concepts,summary}=lectureReview(text,log,"page");
  assert.deepEqual(concepts.map(c=>[c.term,c.retry,c.skipped]),[["Paging",true,true],["RAM",false,false]]);
  assert.ok(summary.length&&!summary.some(s=>s.includes("[unclear]")));
  assert.equal(concepts[0].prompt,"_____ is a memory management technique.");
});
test("page questions mask repeated terms and exclude ambiguous clues",()=>{
  const text="OS = An OS can run BIOS tools.\nCPU = Component\nGPU = component\nQueue = First in first out\nqueue = Duplicate";
  const {concepts}=lectureReview(text,[],"page");
  assert.deepEqual(concepts.map(c=>c.term),["OS","Queue"]);
  assert.equal(concepts[0].prompt,"An _____ can run BIOS tools.");
});
test("large pages preserve explicit definitions and cap prose practice",()=>{
  const text=Array.from({length:20},(_,i)=>'Term'+i+' = Definition '+i+'\nTopic'+i+' is example number '+i+'.').join('\n');
  assert.equal(lectureReview(text,[],"page").concepts.length,35);
  assert.equal(lectureReview(text).concepts.length,8);
});

test("PDF clip citations stay out of Notepad questions and recaps",()=>{
  const text="Paging = Memory management technique\n[Source · Memory = Lecture.pdf · p. 2]";
  for(const mode of ["lecture","page"]){
    const {summary,concepts}=lectureReview(text,[],mode);
    assert.deepEqual(concepts.map(c=>c.term),["Paging"]);
    assert.deepEqual(summary,["Paging = Memory management technique"]);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import {bookmarkPages,toggleBookmark,annotation,updateAnnotation,notebookEntries,revisionReport,NOTE_LIMIT} from "./notebook.mjs";
import {studyPlan} from "./planner.mjs";
import {studyActivity} from "./exam.mjs";
import {validate} from "./backup.mjs";
const doc={name:"OS",subject:"CSE",pages:["Process scheduling is a CPU task.","Paging is a memory management technique."],history:[],due:{},misses:{}};
test("bookmarks are bounded, sorted and toggled without modifying pages",()=>{
 const d=structuredClone(doc);
 assert.deepEqual(toggleBookmark(d,2),[2]);
 d.bookmarks=[2];assert.deepEqual(toggleBookmark(d,1),[1,2]);
 assert.deepEqual(toggleBookmark(d,2),[]);
 assert.throws(()=>toggleBookmark(d,3));
 assert.deepEqual(bookmarkPages({...d,bookmarks:[2,2,-1,3,1]}),[1,2]);
 assert.deepEqual(d.pages,doc.pages);
});
test("annotations are independent of sources and empty text clears entries",()=>{
 const d=structuredClone(doc);
 d.annotations=updateAnnotation(d,2,"Memory reminders");
 assert.equal(annotation(d,2),"Memory reminders");
 assert.deepEqual(d.pages,doc.pages);
 assert.deepEqual(updateAnnotation(d,2,"   "),{});
 assert.throws(()=>updateAnnotation(d,1,"x".repeat(NOTE_LIMIT+1)));
 d.bookmarks=[1,2];
 assert.deepEqual(notebookEntries([d]).map(x=>[x.page,x.bookmarked,!!x.note]),[[1,true,false],[2,true,true]]);
});
test("backup preserves annotations and bookmarks, rejects invalid page references",()=>{
 const data={name:"Test",format:1,docs:[{...doc,annotations:{2:"Private note"},bookmarks:[1,2]}]};
 assert.deepEqual(validate(JSON.parse(JSON.stringify(data))),data);
 for(const bad of [{annotations:{3:"bad"}},{annotations:{0:"bad"}},{annotations:{1:5}},{bookmarks:[3]},{bookmarks:[1,1]}])assert.throws(()=>validate({...data,docs:[{...doc,...bad}]}));
});
test("report uses real metrics and excludes source and annotation contents",()=>{
 const now=new Date(2026,11,24,12);
 const docs=[{...doc,annotations:{1:"Secret note"},history:[{date:now.toLocaleDateString(),score:1,total:2,answered:2,mode:"exam"}]}];
 const report=revisionReport(studyPlan(docs,+now),studyActivity(docs,now),now);
 assert.match(report,/Overall practice accuracy: 50%/);
 assert.match(report,/Questions answered: 2/);
 assert.match(report,/OS \| CSE/);
 assert.doesNotMatch(report,/Secret note|Process scheduling is/);
 assert.match(revisionReport(studyPlan([doc],+now),studyActivity([doc],now),now),/Not yet measured/);
});

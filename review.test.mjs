import test from "node:test";
import assert from "node:assert/strict";
import {scheduleReview,reviewQueue,reviewStats,recordReviewDay} from "./review.mjs";
const NOW = 1690000000000, DAY = 86400000;
const cards=[{question:"A",term:"Alpha",page:1},{question:"B",term:"Beta",page:2},{question:"C",term:"Gamma",page:3}];
test("four ratings use bounded adaptive intervals and preserve counters",()=>{
  assert.deepEqual(scheduleReview({}, "Again", NOW),{days:0,next:NOW+600000,reviews:1,lapses:1,lastRating:"Again",reviewedAt:NOW});
  assert.equal(scheduleReview({}, "Hard", NOW).next,NOW+DAY);
  assert.equal(scheduleReview({days:5,reviews:3,lapses:1}, "Good", NOW).days,10);
  assert.equal(scheduleReview({days:80}, "Easy", NOW).days,90);
  assert.throws(()=>scheduleReview({},"unknown",NOW));
});
test("due queue prioritises weak terms, weak mode may revisit scheduled cards",()=>{
 const doc={due:{C:{days:4,next:NOW+DAY,lapses:3}},misses:{Beta:2}};
 assert.deepEqual(reviewQueue(cards,doc,"due",10,NOW).map(c=>c.question),["B","A"]);
 assert.deepEqual(reviewQueue(cards,doc,"weak",10,NOW).map(c=>c.question),["B","C"]);
 assert.deepEqual(reviewQueue(cards,doc,"all",1,NOW).map(c=>c.question),["B"]);
});
test("analytics distinguish legacy reviews and newly rated cards",()=>{
 const doc={due:{A:{days:1,next:NOW+DAY},B:scheduleReview({},"Again",NOW)},misses:{Gamma:1}};
 const stats=reviewStats(cards,doc,NOW);
 assert.deepEqual([stats.total,stats.due,stats.scheduled,stats.reviewed,stats.weak,stats.ratings,stats.again],[3,1,2,2,2,1,1]);
 assert.deepEqual(stats.lastRatings,{Again:1,Hard:0,Good:0,Easy:0});
 assert.equal(reviewStats(cards,doc,NOW+600000).due,2);
});

test("recommended queues never mix returning cards with new ones or review future cards",()=>{
  const doc={due:{A:{next:NOW-1,days:1},B:scheduleReview({},"Again",NOW)},misses:{Gamma:2}};
  assert.deepEqual(reviewQueue(cards,doc,"returning",10,NOW).map(c=>c.question),["A"]);
  assert.deepEqual(reviewQueue(cards,doc,"new",10,NOW).map(c=>c.question),["C"]);
  const stats=reviewStats(cards,doc,NOW);
  assert.equal(stats.newDue,1);
  assert.equal(stats.returningDue,1);
  assert.equal(stats.nextReview,NOW+600000);
  assert.equal(stats.weakReturningDue,0);
});

test("daily review counts are immutable, locale-independent and bucketed by rating",()=>{
  const day=new Date(2026,11,24,23,59);
  const initial=recordReviewDay(undefined,"Good",+day);
  const same=recordReviewDay(initial,"Again",+day);
  const next=recordReviewDay(same,"Easy",+day+120000);
  assert.deepEqual(initial,{"2026-12-24":[0,0,1,0]});
  assert.deepEqual(next,{"2026-12-24":[1,0,1,0],"2026-12-25":[0,0,0,1]});
  assert.throws(()=>recordReviewDay(next,"unknown",+day));
});
test("retains at most 366 recorded days without inventing missed days",()=>{
  let log={};
  const start=new Date(2025,0,1,12);
  for(let i=0;i<370;i++){const day=new Date(start);day.setDate(day.getDate()+i);log=recordReviewDay(log,"Hard",+day);}
  assert.equal(Object.keys(log).length,366);
  assert.equal(log["2025-01-01"],undefined);
  assert.deepEqual(log["2025-01-05"],[0,1,0,0]);
});

test("current difficulty recovers without losing lifetime lapse counts or quiz misses",()=>{
  const doc={due:{A:scheduleReview({},"Again",NOW),B:scheduleReview({},"Hard",NOW)}};
  assert.equal(reviewStats(cards,doc,NOW).weak,2);
  doc.due.A=scheduleReview(doc.due.A,"Good",NOW+DAY);
  doc.due.B=scheduleReview(doc.due.B,"Easy",NOW+DAY);
  const stats=reviewStats(cards,doc,NOW+DAY);
  assert.equal(stats.weak,0);
  assert.equal(stats.again,1);
  doc.misses={Alpha:1};
  assert.deepEqual(reviewQueue(cards,doc,"weak",10,NOW+DAY),[cards[0]]);
});
test("due reviews come before unseen cards even with a short session",()=>{
  const doc={due:{C:scheduleReview({},"Good",NOW)},misses:{Alpha:2}};
  assert.deepEqual(reviewQueue(cards,doc,"due",1,NOW+2*DAY),[cards[2]]);
  assert.deepEqual(reviewQueue(cards,doc,"weak",1,NOW+2*DAY),[cards[0]]);
});

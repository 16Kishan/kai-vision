import {examWeek} from "./focus.mjs";
import { deck, index, quizCard, quizQuestions, lectureReview } from "./engine.mjs";
import {activeTopics,topicNeed} from "./integrity.mjs";
import { reviewStats, reviewQueue, cardPriority } from "./review.mjs";
import {reviewDayKey} from "./backup.mjs";

// The planner reads existing study history, without creating synthetic scores
// or changing the backup format. Calendar boundaries follow the device's time zone.
export function studyPlan(docs, now = Date.now()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const days = Array.from({length: 7}, (_, offset) => {
    const date = new Date(start);
    date.setDate(date.getDate() + offset);
    return {date, count: 0};
  });
  const nextWeek = new Date(start);
  nextWeek.setDate(nextWeek.getDate() + days.length);
  let due = 0, scheduled = 0, cards = 0, attempts = 0, correct = 0, answered = 0, later = 0;
  const weak = new Map();
  const targets = [];
  let reviewedCards = 0, recallRatings = 0, recallLapses = 0, newDue = 0, returningDue = 0;
  const lastRatings = {Again:0,Hard:0,Good:0,Easy:0};
  const documents = docs.map((doc, id) => {
    const terms = deck(index(doc.pages));
    const review = reviewStats(terms,doc,now);
    reviewedCards += review.reviewed; recallRatings += review.ratings; recallLapses += review.again;
    newDue += review.newDue; returningDue += review.returningDue;
    for (const rating of Object.keys(lastRatings)) lastRatings[rating] += review.lastRatings[rating];
    let ready = 0, reviewed = 0, docCorrect = 0, docAnswered = 0;
    for (const card of terms) {
      const review = doc.due?.[card.question];
      const next = review?.next;
      const misses = topicNeed(doc,card.term);
      const rating = review?.lastRating;
      const difficulty = rating==="Again" ? 2 : rating==="Hard" ? 1 : 0;
      if (difficulty || misses) {
        const due = !(next > now);
        const priority = Math.min(5,misses) + difficulty - (rating==="Good" || rating==="Easy" ? 1 : 0);
        targets.push({id,card,misses,rating,due,priority});
      }
      if (review && review.days > 0) reviewed++;
      if (!(next > now)) {
        ready++;
        days[0].count++;
      } else {
        const day = days.findIndex((d, i) => next >= +d.date &&
          next < +(days[i + 1]?.date ?? nextWeek));
        if (day >= 0) days[day].count++;
        else later++;
      }
    }
    for (const h of doc.history ?? []) {
      attempts++;
      docCorrect += h.score;
      docAnswered += h.total;
    }
    const misses = Object.entries(activeTopics(doc)).filter(([, count]) => count > 0);
    for (const [term, count] of misses) {
      const key = term.toLocaleLowerCase();
      const old = weak.get(key);
      weak.set(key, {term: old?.term ?? term, count: (old?.count ?? 0) + count});
    }
    due += ready;
    scheduled += terms.length - ready;
    cards += terms.length;
    correct += docCorrect;
    answered += docAnswered;
    return {id, name: doc.name, subject: doc.subject, ready, total: terms.length,
      reviewed, weak:review.weak, newDue:review.newDue, returningDue:review.returningDue,
      weakReturningDue:review.weakReturningDue, nextReview:review.nextReview, accuracy: docAnswered ? Math.round(docCorrect / docAnswered * 100) : null,
      misses: misses.reduce((sum, [, count]) => sum + count, 0)};
  }).sort((a,b) => b.ready - a.ready || b.misses - a.misses || a.id - b.id);
  // Prioritize already-learned cards that have reached their review time.
  // New cards are next; never suggest an early scheduled review automatically.
  const returning = documents.filter(x=>x.returningDue).sort((a,b)=>
    b.weakReturningDue-a.weakReturningDue || b.returningDue-a.returningDue || a.id-b.id)[0];
  const fresh = documents.filter(x=>x.newDue).sort((a,b)=>b.newDue-a.newDue || a.id-b.id)[0];
  const upcoming = documents.filter(x=>x.nextReview!==null).sort((a,b)=>a.nextReview-b.nextReview || a.id-b.id)[0];
  const recommendation = returning ? {mode:"returning",id:returning.id,count:Math.min(10,returning.returningDue)} :
    fresh ? {mode:"new",id:fresh.id,count:Math.min(10,fresh.newDue)} :
    upcoming ? {mode:"wait",id:upcoming.id,next:upcoming.nextReview} : {mode:"empty"};
  const ratedCards=Object.values(lastRatings).reduce((sum,n)=>sum+n,0);
  targets.sort((a,b)=>Number(b.due)-Number(a.due) || b.priority-a.priority || b.misses-a.misses);
  return { targets:targets.slice(0,5), days, documents, newDue, returningDue, lastRatings, ratedCards, recommendation, due, scheduled, cards, attempts, correct, answered, later, reviewedCards, recallRatings, recallLapses,
    accuracy: answered ? Math.round(correct / answered * 100) : null,
    weak: [...weak.values()].sort((a,b) => b.count - a.count || a.term.localeCompare(b.term)).slice(0,5) };
}

// Derive separate quiz/exam and recorded daily flashcard activity.
export function performanceDashboard(docs, plan, now = new Date()) {
  const days = Array.from({length:30}, (_, i) => {
    const date = new Date(now);
    date.setHours(0,0,0,0);
    date.setDate(date.getDate() - (29-i));
    return {date, label:date.toLocaleDateString(), answered:0, attempts:0, reviews:0, reviewRatings:[0,0,0,0]};
  });
  const byDate = new Map(days.map(day=>[day.label,day]));
  const groups = new Map();
  const byId = new Map(plan.documents.map(item=>[item.id,item]));
  for (const [id,doc] of docs.entries()) {
    const name = doc.subject.trim() || "Uncategorised";
    const key = name.normalize("NFKC").toLocaleLowerCase();
    const group = groups.get(key) ?? {name,documents:0,attempts:0,correct:0,total:0,answered:0,due:0,activeDays:0,days:new Set()};
    groups.set(key,group);
    group.documents++;
    group.due += byId.get(id)?.ready ?? 0;
    for (const day of days) {
      const counts=doc.reviewDaily?.[reviewDayKey(day.date)];
      if(!counts)continue;
      counts.forEach((n,i)=>{day.reviewRatings[i]+=n;day.reviews+=n;});
    }
    for (const h of doc.history ?? []) {
      const answered = Number.isSafeInteger(h.answered) && h.answered >= 0 && h.answered <= h.total ? h.answered : h.total;
      group.attempts++;
      group.correct += h.score;
      group.total += h.total;
      group.answered += answered;
      if (!answered || (Number.isFinite(h.timestamp) && h.timestamp > +now)) continue;
      const date = Number.isFinite(h.timestamp) ? new Date(h.timestamp).toLocaleDateString() : h.date;
      const day = byDate.get(date);
      if (!day) continue;
      day.answered += answered;
      day.attempts++;
      group.days.add(date);
    }
  }
  const subjects = [...groups.values()].map(({days,...group})=>({...group,activeDays:days.size,
    accuracy:group.total ? Math.round(group.correct/group.total*100) : null}))
    .sort((a,b)=>b.due-a.due || a.name.localeCompare(b.name));
  function summarize(isActive) {
    let run=0,longest=0;
    for(const day of days) {
      run=isActive(day)?run+1:0;
      longest=Math.max(longest,run);
    }
    let last=days.length-1,streak=0;
    if(!isActive(days[last]))last--;
    while(last>=0&&isActive(days[last])){streak++;last--;}
    return {activeDays:days.filter(isActive).length,streak,longest};
  }
  const answered=days.reduce((sum,day)=>sum+day.answered,0);
  const reviews=days.reduce((sum,day)=>sum+day.reviews,0);
  const reviewRatings=days.reduce((sum,day)=>sum.map((n,i)=>n+day.reviewRatings[i]),[0,0,0,0]);
  return {days,subjects,answered,...summarize(day=>day.answered>0),
    flashcards:{reviews,reviewRatings,...summarize(day=>day.reviews>0)},
    combined:{answered,reviews,...summarize(day=>day.answered>0||day.reviews>0)}};
}

export function studentDashboard(docs, pages, sessions, exams, now=new Date()) {
  const report=performanceDashboard(docs,studyPlan(docs,+now),now);
  const days=report.days.slice(-7).map(day=>({...day,seconds:0}));
  const calendar=new Map(days.map(day=>[reviewDayKey(day.date),day]));
  const today=reviewDayKey(now);
  for(const session of sessions){
    const day=calendar.get(reviewDayKey(session.at));
    if(day && session.at<=+now) day.seconds+=session.seconds;
  }
  const key=name=>name.normalize("NFKC").toLocaleLowerCase();
  const groups=new Map(report.subjects.map(s=>[key(s.name),s]));
  const weak=[];
  let recoveredToday=0;
  docs.forEach((doc,id)=>{
    for(const [term,count] of Object.entries(activeTopics(doc))){
      if(count>0) weak.push({term,count,id,source:doc.name,pad:false,skip:doc.topicProgress?.[term]?.skipped===true});
    }
  });
  pages.forEach((page,id)=>{
    if(!page.log.length)return;
    const name=page.folder?.[1].trim()||"Uncategorised";
    const group=groups.get(key(name))??{name,answered:0,total:0,correct:0};
    groups.set(key(name),group);
    const latest=new Map();
    for(const entry of page.log){
      group.total++;
      group.correct+=Number(entry.ok);
      if(!entry.skip){
        group.answered++;
        const day=calendar.get(reviewDayKey(entry.time));
        if(day && entry.time<=+now)day.answered++;
      }
      const term=entry.term.trim().toLowerCase();
      const previous=latest.get(term);
      const count=entry.ok?0:(previous?.count??0)+1;
      // A second correct answer is not another recovery. A new miss reopens it.
      const recovered=entry.ok&&(previous?.recovered||
        (previous?.count>0&&entry.time<=+now&&reviewDayKey(entry.time)===today));
      latest.set(term,{count,skip:entry.skip,recovered});

    }
    for(const state of latest.values())if(state.recovered)recoveredToday++;
    // Only schedule questions that still exist in the edited page.
    if(!Array.from(latest.values()).some(item=>item.count))return;
    for(const {term,retry} of lectureReview(page.text||"",page.log,"page").concepts){
      if(!retry)continue;
      const {skip,count}=latest.get(term.toLowerCase());
      weak.push({term,skip,count,id,source:page.title||"Untitled",pad:true});
    }
  });
  const subjects=Array.from(groups.values(),({name,answered,total,correct})=>
    ({name,answered,total,correct,skipped:total-answered}));
  const upcoming=exams.map((exam,id)=>({...exam,id})).filter(e=>e.date>=today)
    .sort((a,b)=>a.date.localeCompare(b.date));
  return {days,subjects,upcoming,recoveredToday,weak:weak.sort((a,b)=>b.count-a.count)};
}

// A time-boxed suggestion. Only the underlying study tools record completion.
export function dailyRevision(docs,{weak,upcoming},budget=30,now=new Date()){
  const today=reviewDayKey(now);
  const candidates=[];
  for(const exam of upcoming){
    if(exam.done?.includes(today))continue;
    const week=examWeek(exam,today,1);
    const session=week.days[0];
    if(!session)continue;
    candidates.push({type:"exam",id:exam.id,title:exam.name,minutes:exam.minutes,
      rank:week.left<=2?0:week.left<=7?2:4,
      detail:(week.left===1?"Exam tomorrow":week.left+" days left")+" · "+session.items.join(", ")});
  }
  const byPage=new Map();
  for(const item of weak){
    if(!item.pad)continue;
    if(!byPage.has(item.id))byPage.set(item.id,{type:"pad",id:item.id,title:item.source||"Notepad",rank:1,minutes:5,terms:[]});
    const terms=byPage.get(item.id).terms;
    if(terms.length<5)terms.push(item.term);
  }
  for(const page of byPage.values()){
    page.minutes=page.terms.length;
    candidates.push(page);
  }
  docs.forEach((doc,id)=>{
    const cards=deck(index(doc.pages));
    const needs=activeTopics(doc);
    const drill=Object.keys(needs).length?quizQuestions(cards,needs,"weak",5).filter(q=>topicNeed(doc,q.term)>0):[];
    if(drill.length){
      candidates.push({type:"quiz",id,title:doc.name,queue:drill,minutes:drill.length,rank:1,
        detail:"Retry · "+drill.slice(0,3).map(q=>q.label??q.term).join(", ")});
    }
    const retryTerms=new Set(drill.map(q=>q.term));
    const queue=reviewQueue(cards.filter(c=>!retryTerms.has(c.term)),doc,"due",10,+now);
    if(!queue.length)return;
    const first=cardPriority(queue[0],doc,+now);
    candidates.push({type:"cards",id,title:doc.name,queue,minutes:queue.length,
      rank:first.weak?1:first.state?3:5,
      detail:(first.weak?"Weak topic":first.state?"Due for review":"New cards")+" · "+quizCard(queue[0]).label});
  });
  const tasks=[];
  let left=budget;
  for(const item of candidates.sort((a,b)=>a.rank-b.rank)){
    if(left<=0)break;
    if(item.type==="exam"&&left<5)continue;
    const minutes=Math.min(left,item.minutes,item.type==="exam"?Math.max(10,Math.floor(budget/2)):10);
    if(item.type==="pad"){
      item.terms=item.terms.slice(0,minutes);
      item.detail="Retry · "+item.terms.slice(0,3).join(", ")+(item.terms.length>3?" +"+(item.terms.length-3):"");
    }
    if(item.queue)item.queue=item.queue.slice(0,minutes);
    if(item.type==="quiz")item.detail="Retry · "+item.queue.slice(0,3).map(q=>q.label??q.term).join(", ");
    tasks.push({...item,minutes,partial:item.type==="exam"&&minutes<item.minutes});
    left-=minutes;
  }
  return tasks;
}
